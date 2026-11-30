// the shared shapes every module and the engine agree on. no game logic lives here.

import type { Rng } from "./rng";

// an order is something the player (or later, another player) asks for.
// the prefix before the slash picks the module: "economy/set_tax" goes to economy.
export interface Order {
  type: string;
  [key: string]: unknown;
}

// one link in a "why did this happen?" chain
export interface Cause {
  label: string;
  detail?: string;
}

// something that happened, broadcast to every module at the end of the day
export interface BusEvent {
  type: string;
  source: string;
  payload?: Record<string, unknown>;
  causes?: Cause[];
}

export interface GameMeta {
  seed: number;
  day: number; // days since the scenario started
  scenarioId: string;
  version: number;
}

// the whole game. plain json, nothing else.
export interface GameState {
  meta: GameMeta;
  rng: Record<string, number>;
  modules: Record<string, unknown>;
  pendingEvents: BusEvent[];
}

// what a scenario hands to modules when a new game starts
export interface Scenario {
  id: string;
  name: string;
  startDate: { year: number; month: number; day: number };
  data: Record<string, unknown>;
}

export interface ModuleContext {
  // the whole game, read only. read other modules through their api, never directly
  game: GameState;
  rng: Rng;
  moduleId: string;
  emit: (event: Omit<BusEvent, "source">) => void;
}

export interface InitContext {
  scenario: Scenario;
  rng: Rng;
  // slices of modules that were already set up (sorted by dependsOn)
  game: GameState;
}

// handlers get a private copy of the slice, so they may change it in place,
// but they must return the slice they want to keep.
export interface GameModule<S = unknown> {
  id: string;
  dependsOn: string[];
  initState: (ctx: InitContext) => S;
  handleOrder?: (state: S, order: Order, ctx: ModuleContext) => S;
  tick?: (state: S, ctx: ModuleContext) => S;
  onEvent?: (state: S, event: BusEvent, ctx: ModuleContext) => S;
}

// lets the registry hold modules with different slice types
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyModule = GameModule<any>;
