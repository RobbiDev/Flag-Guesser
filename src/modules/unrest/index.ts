// unrest: when a city or state revolts. set up a perimeter, squeeze it, talk,
// or storm it. every siege runs day by day, and a long one can win the battle
// and lose the country.

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { charactersApi } from "../characters";
import { citiesApi } from "../cities";
import { CLOCK_EVENTS } from "../clock";
import { militaryApi } from "../military";
import { populationApi } from "../population";
import { regimeApi } from "../regime";
import { territoryApi } from "../territory";

export type Squeeze = "food" | "power" | "fuel" | "comms";
export type Ending = "surrendered" | "deal" | "stormed" | "broke_out" | "fizzled";

export interface Revolt {
  id: string;
  stateId: string;
  place: string; // city or state name
  leader: string;
  commander: string;
  cause: string;
  startDay: number;
  strength: number; // 0 to 1, how many are fighting
  morale: number; // 0 to 1
  supplies: number; // 0 to 1
  perimeter: { active: boolean; strength: number; since: number | null };
  squeeze: Record<Squeeze, boolean>;
  humanitarian: number; // 0 to 1, how bad it is inside
  sympathy: number; // 0 to 1, how much the rest of the country sides with them
  leaks: number; // stories that got out
  defections: number;
  ended?: { day: number; how: Ending };
  log: string[]; // day by day
}

export interface UnrestState {
  revolts: Revolt[];
  nextId: number;
  pauseRequestedDay?: number;
}

export type UnrestOrder =
  | { type: "unrest/perimeter"; revoltId: string; on: boolean }
  | { type: "unrest/squeeze"; revoltId: string; what: Squeeze; on: boolean }
  | { type: "unrest/negotiate"; revoltId: string; terms: "amnesty" | "concessions" }
  | { type: "unrest/storm"; revoltId: string }
  | { type: "unrest/dev_spark"; stateId: string };

const SQUEEZE: Record<Squeeze, { label: string; supplies: number; morale: number; humanitarian: number }> = {
  food: { label: "Cut the food", supplies: 0.025, morale: 0.004, humanitarian: 0.012 },
  power: { label: "Cut the power", supplies: 0.006, morale: 0.01, humanitarian: 0.006 },
  fuel: { label: "Cut the fuel", supplies: 0.012, morale: 0.004, humanitarian: 0.004 },
  comms: { label: "Cut the phones and radio", supplies: 0, morale: 0.006, humanitarian: 0.002 },
};

function say(revolt: Revolt, day: number, text: string) {
  revolt.log.push(`Day ${day - revolt.startDay + 1}: ${text}`);
  if (revolt.log.length > 40) revolt.log.shift();
}

function spark(state: UnrestState, stateId: string, cause: string, ctx: ModuleContext) {
  if (state.revolts.some((r) => !r.ended && r.stateId === stateId)) return;
  const city = citiesApi.getCitiesIn(ctx.game, stateId).sort((a, b) => b.population - a.population)[0];
  const place = city?.name ?? territoryApi.getStateName(ctx.game, stateId);
  const revolt: Revolt = {
    id: `revolt_${state.nextId++}`, stateId, place, leader: charactersApi.name(ctx.rng), commander: `General ${charactersApi.name(ctx.rng)}`, cause,
    startDay: ctx.game.meta.day, strength: 0.25 + ctx.rng.next() * 0.15, morale: 0.75, supplies: 0.8,
    perimeter: { active: false, strength: 0, since: null }, squeeze: { food: false, power: false, fuel: false, comms: false },
    humanitarian: 0, sympathy: 0.15, leaks: 0, defections: 0, log: [],
  };
  say(revolt, ctx.game.meta.day, `${place} rises. Barricades go up downtown and ${revolt.leader} reads a proclamation from the steps of city hall.`);
  state.revolts.push(revolt);
  state.pauseRequestedDay = ctx.game.meta.day;
  ctx.emit({ type: "unrest/revolt", payload: { revoltId: revolt.id, stateId, place, leader: revolt.leader, cause } });
}

function end(revolt: Revolt, how: Ending, ctx: ModuleContext, state: UnrestState) {
  revolt.ended = { day: ctx.game.meta.day, how };
  state.pauseRequestedDay = ctx.game.meta.day;
  const where = revolt.stateId;
  const headline: Record<Ending, string> = {
    surrendered: `${revolt.place.toUpperCase()} SURRENDERS AFTER ${ctx.game.meta.day - revolt.startDay} DAYS`,
    deal: `DEAL ENDS THE SIEGE OF ${revolt.place.toUpperCase()}`,
    stormed: `TROOPS STORM ${revolt.place.toUpperCase()}`,
    broke_out: `REBELS BREAK THE PERIMETER AT ${revolt.place.toUpperCase()}`,
    fizzled: `THE BARRICADES COME DOWN IN ${revolt.place.toUpperCase()}`,
  };
  say(revolt, ctx.game.meta.day, headline[how].toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) + ".");
  // the price of how it ended
  const effects: Record<Ending, Array<[string, number, string?]>> = {
    surrendered: [["approval", -2], ["radicalism", -0.04]],
    deal: [["approval", 3], ["radicalism", -0.08]],
    stormed: [["approval", -8, "nation"], ["radicalism", 0.06, "nation"]],
    broke_out: [["approval", -10, "nation"], ["radicalism", 0.1]],
    fizzled: [["radicalism", -0.03]],
  };
  for (const [target, value, scope] of effects[how]) {
    ctx.emit({ type: "population/set_source", payload: { key: `unrest:${revolt.id}:${target}`, target, value, stateId: scope === "nation" ? undefined : where, label: `The ${revolt.place} uprising`, days: 540 } });
  }
  if (revolt.humanitarian > 0.3) ctx.emit({ type: "diplomacy/adjust_tension", payload: { value: 2, label: `Suffering in ${revolt.place}` } });
  ctx.emit({ type: "unrest/siege_ended", payload: { revoltId: revolt.id, how, place: revolt.place, stateId: where, headline: headline[how] } });
}

function daily(state: UnrestState, revolt: Revolt, ctx: ModuleContext) {
  const day = ctx.game.meta.day;
  const elapsed = day - revolt.startDay;
  if (revolt.perimeter.active) {
    // the squeeze
    let supplies = 0.004;
    let morale = 0.002;
    let suffering = 0.001;
    for (const what of Object.keys(SQUEEZE) as Squeeze[]) {
      if (!revolt.squeeze[what]) continue;
      supplies += SQUEEZE[what].supplies;
      morale += SQUEEZE[what].morale;
      suffering += SQUEEZE[what].humanitarian;
    }
    revolt.supplies = Math.max(0, revolt.supplies - supplies * (0.7 + ctx.rng.next() * 0.6));
    revolt.morale = Math.max(0, revolt.morale - morale - (1 - revolt.supplies) * 0.006);
    revolt.humanitarian = Math.min(1, revolt.humanitarian + suffering);
    // the country watches
    revolt.sympathy = Math.min(1, revolt.sympathy + revolt.humanitarian * 0.004 - 0.001);
    // soldiers don't like starving their own people
    if (ctx.rng.chance(revolt.humanitarian * 0.03)) {
      revolt.defections += 1;
      revolt.perimeter.strength = Math.max(0.1, revolt.perimeter.strength - 0.05);
      say(revolt, day, "A company of guardsmen walked over to the rebels with their rifles.");
    }
    // reporters sneak stories out unless the phones are cut
    if (!revolt.squeeze.comms && ctx.rng.chance(0.04 + revolt.humanitarian * 0.08)) {
      revolt.leaks += 1;
      ctx.emit({ type: "population/set_source", payload: { key: `unrest:${revolt.id}:leak:${revolt.leaks}`, target: "approval", value: -1.5, label: `Stories from inside ${revolt.place}`, days: 120 } });
      say(revolt, day, "A reporter got film out through the sewers. It's on every front page.");
    }
    revolt.strength = Math.max(0, Math.min(1, revolt.strength + revolt.sympathy * 0.003 - revolt.perimeter.strength * 0.002));
  } else {
    // left alone, it grows on anger
    const anger = populationApi.getStateRadicalism(ctx.game, revolt.stateId);
    revolt.strength = Math.max(0, Math.min(1, revolt.strength + (anger - 0.3) * 0.01));
    revolt.supplies = Math.min(1, revolt.supplies + 0.005);
  }

  // sympathy uprisings elsewhere
  if (revolt.sympathy > 0.4 && ctx.rng.chance(revolt.sympathy * 0.004)) {
    const neighbor = ctx.rng.pick(territoryApi.getNeighbors(ctx.game, revolt.stateId).length ? territoryApi.getNeighbors(ctx.game, revolt.stateId) : [revolt.stateId]);
    if (populationApi.getStateRadicalism(ctx.game, neighbor) > 0.25) spark(state, neighbor, `sympathy with ${revolt.place}`, ctx);
  }

  // daily color from inside and outside
  if (elapsed % 5 === 0 && elapsed > 0) {
    if (revolt.perimeter.active) say(revolt, day, revolt.supplies < 0.3 ? `${revolt.leader} on the radio: "We are eating the horses. We will not surrender."` : `${revolt.commander} reports the perimeter is holding.`);
    else say(revolt, day, `${revolt.leader}'s people are building barricades further out every night.`);
  }

  // how it ends
  if (revolt.supplies <= 0.02 && revolt.morale < 0.25) end(revolt, "surrendered", ctx, state);
  else if (revolt.perimeter.active && revolt.strength > revolt.perimeter.strength + 0.3) end(revolt, "broke_out", ctx, state);
  else if (!revolt.perimeter.active && revolt.strength < 0.08) end(revolt, "fizzled", ctx, state);
}

function monthly(state: UnrestState, ctx: ModuleContext) {
  // the angriest states boil over
  for (const stateId of territoryApi.getStateIds(ctx.game)) {
    const anger = populationApi.getStateRadicalism(ctx.game, stateId);
    const threshold = regimeApi.getType(ctx.game) === "democracy" ? 0.4 : 0.32;
    if (anger > threshold && ctx.rng.chance((anger - threshold) * 1.2)) spark(state, stateId, regimeApi.getType(ctx.game) === "democracy" ? "hunger and anger" : "the end of the republic", ctx);
  }
  // ongoing revolts hurt their state
  for (const revolt of state.revolts.filter((r) => !r.ended)) {
    ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", stateId: revolt.stateId, value: 0.02 * revolt.strength + (revolt.perimeter.active ? 0.01 : 0), days: 35, source: `unrest:${revolt.id}`, label: `The ${revolt.place} uprising` } });
    ctx.emit({ type: "population/set_source", payload: { key: `unrest:${revolt.id}:ongoing`, target: "approval", value: -3, label: `The ${revolt.place} uprising`, days: 35 } });
  }
  state.revolts = state.revolts.filter((r) => !r.ended || ctx.game.meta.day - r.ended.day < 365);
}

function handle(state: UnrestState, order: Order, ctx: ModuleContext): UnrestState {
  const o = order as UnrestOrder;
  const day = ctx.game.meta.day;
  if (o.type === "unrest/dev_spark") {
    spark(state, o.stateId, "the developer menu", ctx);
    return state;
  }
  const revolt = state.revolts.find((r) => r.id === o.revoltId && !r.ended);
  if (!revolt) return state;
  switch (o.type) {
    case "unrest/perimeter": {
      revolt.perimeter.active = !!o.on;
      if (o.on) {
        // the guard and the army hold the line; readiness and numbers matter
        const troops = Math.min(1, 0.35 + militaryApi.getReadiness(ctx.game) * 0.4 + militaryApi.getUnits(ctx.game).filter((u) => u.type === "infantry").length * 0.01);
        revolt.perimeter.strength = Math.round(troops * 1000) / 1000;
        revolt.perimeter.since = day;
        say(revolt, day, `Checkpoints go up around ${revolt.place}. Nothing goes in or out without a pass.`);
        ctx.emit({ type: "executive/spend_capital", payload: { amount: 4, label: `Perimeter around ${revolt.place}` } });
      } else {
        revolt.squeeze = { food: false, power: false, fuel: false, comms: false };
        say(revolt, day, "The checkpoints come down.");
      }
      break;
    }
    case "unrest/squeeze":
      if (!revolt.perimeter.active || !SQUEEZE[o.what]) break;
      revolt.squeeze[o.what] = !!o.on;
      say(revolt, day, o.on ? `${SQUEEZE[o.what].label}: ordered.` : `${SQUEEZE[o.what].label}: lifted.`);
      if (o.on) ctx.emit({ type: "diplomacy/adjust_tension", payload: { value: 0.5, label: `Siege of ${revolt.place}` } });
      break;
    case "unrest/negotiate": {
      // they'll talk if they're losing or if you give them something real
      const willing = ctx.rng.chance(Math.min(0.95, 0.25 + (1 - revolt.morale) * 0.5 + (1 - revolt.supplies) * 0.3 + (o.terms === "concessions" ? 0.25 : 0)));
      if (willing) {
        ctx.emit({ type: "executive/spend_capital", payload: { amount: o.terms === "concessions" ? 12 : 6, label: `Deal with ${revolt.leader}` } });
        if (o.terms === "concessions") ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -50, label: `Relief for ${revolt.place}` } });
        say(revolt, day, `${revolt.leader} accepts ${o.terms === "amnesty" ? "an amnesty" : "relief money and an amnesty"}.`);
        end(revolt, "deal", ctx, state);
      } else {
        say(revolt, day, `${revolt.leader} sent your envoy back with a one-word answer.`);
        revolt.morale = Math.min(1, revolt.morale + 0.05);
      }
      break;
    }
    case "unrest/storm": {
      const chance = Math.max(0.1, Math.min(0.95, revolt.perimeter.strength * 0.7 - revolt.strength * 0.5 + (1 - revolt.supplies) * 0.3 + 0.25));
      ctx.emit({ type: "executive/spend_capital", payload: { amount: 8, label: `Storming ${revolt.place}` } });
      if (ctx.rng.chance(chance)) {
        say(revolt, day, `Troops went in at dawn. By nightfall it was over. Nobody will say how many died.`);
        end(revolt, "stormed", ctx, state);
      } else {
        revolt.perimeter.strength = Math.max(0.1, revolt.perimeter.strength - 0.15);
        revolt.morale = Math.min(1, revolt.morale + 0.1);
        revolt.sympathy = Math.min(1, revolt.sympathy + 0.1);
        say(revolt, day, `The assault was thrown back with heavy losses. The rebels are singing on the barricades.`);
      }
      break;
    }
  }
  return state;
}

function slice(game: GameState) {
  return readSlice<UnrestState>(game, "unrest");
}

export const unrestModule: GameModule<UnrestState> = {
  id: "unrest",
  dependsOn: ["population", "territory", "cities", "regime", "military", "clock"],
  initState: () => ({ revolts: [], nextId: 1 }),
  handleOrder: handle,
  tick: (state, ctx) => {
    for (const revolt of state.revolts) if (!revolt.ended) daily(state, revolt, ctx);
    return state;
  },
  onEvent: (state, event: BusEvent, ctx) => {
    if (event.type === CLOCK_EVENTS.newMonth) monthly(state, ctx);
    if (event.type === "unrest/perimeter_event") {
      const revolt = state.revolts.find((r) => r.id === event.payload?.revoltId && !r.ended);
      if (revolt) handle(state, { type: "unrest/perimeter", revoltId: revolt.id, on: true }, ctx);
    }
    if (event.type === "regime/defiance" && event.payload?.kind === "generals" && ctx.rng.chance(0.3)) spark(state, String(event.payload.stateId), "officers who refused your orders", ctx);
    return state;
  },
};

export const unrestApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getRevolts: (game: GameState) => slice(game)?.revolts ?? [],
  getActive: (game: GameState) => (slice(game)?.revolts ?? []).filter((r) => !r.ended),
  squeezes: SQUEEZE,
};
