// justice: the death penalty, prisons, and (only in a dictatorship) political
// prisoners and executions. all abstract: a decision and its consequences.

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { CLOCK_EVENTS } from "../clock";
import { diplomacyApi } from "../diplomacy";
import type { GroupId } from "../policy";
import { populationApi } from "../population";
import { regimeApi } from "../regime";
import { territoryApi } from "../territory";

export const CAPITAL_CRIMES = ["murder", "treason", "espionage", "kidnapping"] as const;
export type CapitalCrime = (typeof CAPITAL_CRIMES)[number];

export interface JusticeState {
  deathPenalty: { enabled: boolean; crimes: CapitalCrime[]; states: string[] }; // empty states list = every state
  prisonCapacity: number; // thousands of beds
  conditions: number; // 0 harsh to 1 humane
  labor: boolean; // prison labor programs
  politicalPrisoners: number; // thousands
  executions: number; // political executions, all time
  martyrs: number; // 0 to 1, how much the dead and jailed inspire resistance
  log: Array<{ day: number; text: string }>;
}

export type JusticeOrder =
  | { type: "justice/set_death_penalty"; enabled: boolean; crimes?: CapitalCrime[]; states?: string[] }
  | { type: "justice/build_prison" }
  | { type: "justice/set_conditions"; value: number }
  | { type: "justice/set_labor"; on: boolean }
  | { type: "justice/arrest_dissidents"; group: GroupId }
  | { type: "justice/release_prisoners" }
  | { type: "justice/execute_prisoners" };

// inmates follow crime: about 145 thousand in 1936 // verify
export function inmates(game: GameState): number {
  let total = 0;
  for (const id of territoryApi.getStateIds(game)) total += populationApi.getCrime(game, id) * territoryApi.getPopulation(game, id) * 0.0035;
  return total / 1000;
}

function monthly(state: JusticeState, ctx: ModuleContext) {
  const game = ctx.game;
  const crowding = (inmates(game) + state.politicalPrisoners) / Math.max(1, state.prisonCapacity);
  const dp = state.deathPenalty;
  const deterrence = dp.enabled ? 0.004 * dp.crimes.length : 0;
  ctx.emit({ type: "population/set_source", payload: { key: "justice:deterrence", target: "crime", value: -deterrence, label: "The death penalty" } });
  ctx.emit({ type: "population/set_source", payload: { key: "justice:death_youth", target: "approval", group: "youth", value: dp.enabled ? -1.5 : 0, label: "Executions" } });
  ctx.emit({ type: "population/set_source", payload: { key: "justice:death_mc", target: "approval", group: "middle_class", value: dp.enabled ? 1.5 : 0, label: "Tough on crime" } });
  // overcrowded, brutal prisons breed crime and riots
  ctx.emit({ type: "population/set_source", payload: { key: "justice:crowding", target: "crime", value: Math.max(0, crowding - 1) * 0.05 + (state.labor ? -0.005 : 0), label: "Crowded prisons" } });
  if (crowding > 1.1 && state.conditions < 0.5 && ctx.rng.chance(0.06)) ctx.emit({ type: "justice/prison_riot", payload: { stateId: ctx.rng.pick(territoryApi.getStateIds(game)), crowding: Math.round(crowding * 100) } });
  // the jailed and the dead become symbols
  state.martyrs = Math.round(Math.max(0, Math.min(1, state.martyrs * 0.97 + state.politicalPrisoners * 0.0004)) * 1000) / 1000;
  ctx.emit({ type: "population/set_source", payload: { key: "justice:martyrs", target: "radicalism", value: Math.round(state.martyrs * 0.1 * 1000) / 1000, label: "Martyrs of the regime" } });
  ctx.emit({ type: "economy/set_external_line", payload: { line: "prisons", value: Math.round(state.prisonCapacity * 0.25 * (0.6 + state.conditions)), label: "Federal prisons" } });
}

function slice(game: GameState) {
  return readSlice<JusticeState>(game, "justice");
}

function handle(state: JusticeState, order: Order, ctx: ModuleContext): JusticeState {
  const o = order as JusticeOrder;
  const day = ctx.game.meta.day;
  const dictator = regimeApi.isDictatorship(ctx.game);
  switch (o.type) {
    case "justice/set_death_penalty":
      state.deathPenalty = {
        enabled: !!o.enabled,
        crimes: (o.crimes ?? state.deathPenalty.crimes).filter((c) => CAPITAL_CRIMES.includes(c)),
        states: (o.states ?? state.deathPenalty.states).filter((s) => territoryApi.getState(ctx.game, s)),
      };
      break;
    case "justice/build_prison":
      state.prisonCapacity += 25;
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -30, label: "New federal prison" } });
      break;
    case "justice/set_conditions":
      if (Number.isFinite(o.value)) state.conditions = Math.max(0, Math.min(1, o.value));
      break;
    case "justice/set_labor":
      state.labor = !!o.on;
      break;
    case "justice/arrest_dissidents": {
      if (!dictator) break;
      // fear now, martyrs later
      state.politicalPrisoners += 40;
      ctx.emit({ type: "population/adjust", payload: { target: "radicalism", group: o.group, value: -0.08 } });
      ctx.emit({ type: "population/adjust", payload: { target: "approval", group: o.group, value: -8 } });
      for (const c of diplomacyApi.getCountries(ctx.game).filter((x) => x.government === "democracy" && x.id !== "USA")) ctx.emit({ type: "diplomacy/adjust_opinion", payload: { country: c.id, value: -6, label: "Mass arrests in America" } });
      state.log.push({ day, text: `Mass arrests of ${o.group.replace(/_/g, " ")}` });
      ctx.emit({ type: "justice/mass_arrests", payload: { group: o.group } });
      break;
    }
    case "justice/release_prisoners":
      if (state.politicalPrisoners > 0) {
        state.politicalPrisoners = 0;
        ctx.emit({ type: "population/set_source", payload: { key: "justice:amnesty", target: "approval", value: 4, label: "Amnesty for political prisoners", days: 365 } });
        state.log.push({ day, text: "Political prisoners released" });
      }
      break;
    case "justice/execute_prisoners":
      if (!dictator || state.politicalPrisoners <= 0) break;
      state.executions += 1;
      state.martyrs = Math.min(1, state.martyrs + 0.35);
      ctx.emit({ type: "population/adjust", payload: { target: "radicalism", value: -0.05 } });
      ctx.emit({ type: "population/set_source", payload: { key: `justice:executions:${day}`, target: "approval", value: -10, label: "Political executions", days: 720 } });
      for (const c of diplomacyApi.getCountries(ctx.game).filter((x) => x.id !== "USA")) ctx.emit({ type: "diplomacy/adjust_opinion", payload: { country: c.id, value: c.government === "democracy" ? -25 : -8, label: "Political executions in America" } });
      ctx.emit({ type: "diplomacy/adjust_tension", payload: { value: 5, label: "Executions in America" } });
      ctx.emit({ type: "economy/set_import_availability", payload: { value: 0.7 } });
      state.log.push({ day, text: "Political executions" });
      ctx.emit({ type: "justice/executions", payload: {} });
      break;
  }
  return state;
}

export const justiceModule: GameModule<JusticeState> = {
  id: "justice",
  dependsOn: ["population", "territory", "regime", "diplomacy", "clock"],
  // in 1936 most states had the death penalty for murder; it's a state matter, modeled here as on // verify
  initState: () => ({ deathPenalty: { enabled: true, crimes: ["murder", "kidnapping"], states: [] }, prisonCapacity: 160, conditions: 0.4, labor: true, politicalPrisoners: 0, executions: 0, martyrs: 0, log: [] }),
  handleOrder: handle,
  onEvent: (state, event: BusEvent, ctx) => {
    if (event.type === CLOCK_EVENTS.newMonth) monthly(state, ctx);
    return state;
  },
};

export const justiceApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getState: (game: GameState) => slice(game),
  inmates: (game: GameState) => inmates(game),
  crimes: CAPITAL_CRIMES,
};
