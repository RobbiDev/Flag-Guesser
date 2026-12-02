// the game loop: one call to step() is one day.
// the engine knows nothing about the game itself, only about modules.

import { createRng, streamSeed } from "./rng";
import type { Registry } from "./registry";
import type { AnyModule, BusEvent, GameState, ModuleContext, Order, Scenario } from "./types";

export const STATE_VERSION = 1;

// the game is plain json (saves compare as text), so a hand-written copy is enough, and it's a
// few times faster than structuredClone, which matters: the whole state is copied every day
function deepClone<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) out[i] = deepClone(value[i]);
    return out as T;
  }
  const out: Record<string, unknown> = {};
  for (const key in value) out[key] = deepClone((value as Record<string, unknown>)[key]);
  return out as T;
}

function cloneGame(game: GameState): GameState {
  return deepClone(game);
}

// build a context for one module call and write its rng back afterwards
function withContext<T>(
  game: GameState,
  module: AnyModule,
  queue: BusEvent[],
  run: (ctx: ModuleContext) => T,
): T {
  const rng = createRng(game.rng[module.id] ?? streamSeed(game.meta.seed, module.id));
  const ctx: ModuleContext = {
    game,
    rng,
    moduleId: module.id,
    emit: (event) => queue.push(cleanEvent({ ...event, source: module.id })),
  };
  const result = run(ctx);
  game.rng[module.id] = rng.state();
  return result;
}

// bus events end up in the save, so they must be plain json: drop undefined fields
function cleanEvent(event: BusEvent): BusEvent {
  if (event.payload) {
    const payload: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(event.payload)) if (value !== undefined) payload[key] = value;
    event.payload = payload;
  }
  if (event.causes === undefined) delete event.causes;
  return event;
}

export function newGame(registry: Registry, scenario: Scenario, seed: number): GameState {
  const game: GameState = {
    meta: { seed: seed >>> 0, day: 0, scenarioId: scenario.id, version: STATE_VERSION },
    rng: {},
    modules: {},
    pendingEvents: [],
  };
  for (const module of registry.modules) {
    const rng = createRng(streamSeed(game.meta.seed, module.id));
    game.modules[module.id] = module.initState({ scenario, rng, game });
    game.rng[module.id] = rng.state();
  }
  return game;
}

// "economy/set_tax" -> "economy"
export function orderModuleId(order: Order): string {
  const slash = order.type.indexOf("/");
  return slash === -1 ? order.type : order.type.slice(0, slash);
}

function applyOrdersInPlace(game: GameState, registry: Registry, orders: readonly Order[], queue: BusEvent[]) {
  for (const order of orders) {
    const module = registry.byId[orderModuleId(order)];
    if (!module?.handleOrder || !(module.id in game.modules)) continue;
    game.modules[module.id] = withContext(game, module, queue, (ctx) =>
      module.handleOrder!(game.modules[module.id], order, ctx),
    );
  }
}

// every module sees every event, in module order. events raised while
// handling events wait for tomorrow so nothing can loop forever.
function deliverEvents(game: GameState, registry: Registry, events: BusEvent[], nextQueue: BusEvent[]) {
  for (const event of events) {
    for (const module of registry.modules) {
      if (!module.onEvent || !(module.id in game.modules)) continue;
      game.modules[module.id] = withContext(game, module, nextQueue, (ctx) =>
        module.onEvent!(game.modules[module.id], event, ctx),
      );
    }
  }
}

// one day passes. returns a new game, the old one is left alone.
export function step(previous: GameState, registry: Registry, orders: readonly Order[] = []): GameState {
  const game = cloneGame(previous);
  const today: BusEvent[] = [...game.pendingEvents];
  game.pendingEvents = [];

  applyOrdersInPlace(game, registry, orders, today);
  game.meta.day += 1;

  for (const module of registry.modules) {
    if (!module.tick || !(module.id in game.modules)) continue;
    game.modules[module.id] = withContext(game, module, today, (ctx) => module.tick!(game.modules[module.id], ctx));
  }

  const tomorrow: BusEvent[] = [];
  deliverEvents(game, registry, today, tomorrow);
  game.pendingEvents = tomorrow;
  return game;
}

// while paused, orders apply right away without a day passing
export function applyOrders(previous: GameState, registry: Registry, orders: readonly Order[]): GameState {
  if (orders.length === 0) return previous;
  const game = cloneGame(previous);
  let now: BusEvent[] = [];
  applyOrdersInPlace(game, registry, orders, now);
  // what the order sets off plays out now too (a signed peace ends the war, its treaties take
  // effect), a few rounds deep; anything still going after that waits for the next day
  for (let round = 0; round < 4 && now.length; round++) {
    const later: BusEvent[] = [];
    deliverEvents(game, registry, now, later);
    now = later;
  }
  game.pendingEvents.push(...now);
  return game;
}

// handy for tests and the save screen
export function runDays(game: GameState, registry: Registry, days: number, ordersForDay?: (day: number) => Order[]) {
  let current = game;
  for (let i = 0; i < days; i++) current = step(current, registry, ordersForDay?.(current.meta.day) ?? []);
  return current;
}
