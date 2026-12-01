// what each group's approval, radicalism and crime are heading toward, and why

import { clamp, type GameState, type Modifier } from "../../core";
import { economyApi } from "../economy";
import { policyApi, type GroupId } from "../policy";
import { territoryApi } from "../territory";
import { GROUPS_BY_ID } from "./data/groups";
import type { PopulationState } from "./state";

// numbers that are the same for every state and group on a given day. computed
// once per game snapshot (the engine makes a fresh object every day), so this
// is a pure cache and can't change results.
interface DayCache {
  food: number;
  incomeTax: number;
  corporate: number;
  effects: Map<string, Modifier[]>;
}
const caches = new WeakMap<GameState, DayCache>();

function dayCache(game: GameState): DayCache {
  let cache = caches.get(game);
  if (!cache) {
    cache = {
      food: economyApi.getFoodPrice(game),
      incomeTax: economyApi.getIncomeTaxRate(game),
      corporate: economyApi.getCorporateTaxRate(game),
      effects: new Map(),
    };
    caches.set(game, cache);
  }
  return cache;
}

function lawEffects(game: GameState, target: "approval" | "radicalism" | "crime", group?: GroupId, region?: string, stateId?: string): Modifier[] {
  const cache = dayCache(game);
  const key = `${target}:${group ?? ""}:${region ?? ""}:${stateId ?? ""}`;
  let found = cache.effects.get(key);
  if (!found) {
    found = policyApi.getEffects(game, target, { group, region, stateId });
    cache.effects.set(key, found);
  }
  return found;
}

// sources indexed by target, state and group, built once per day (and again after they change:
// the population module calls forgetSources whenever it adds or drops one)
const sourceIndexes = new WeakMap<GameState, { index: Map<string, Array<[string, PopulationState["sources"][string]]>> }>();
export function forgetSources(game: GameState) {
  sourceIndexes.delete(game);
}

function indexSources(game: GameState, pop: PopulationState) {
  let cached = sourceIndexes.get(game);
  if (cached) return cached.index;
  const keys = Object.keys(pop.sources);
  const index = new Map<string, Array<[string, PopulationState["sources"][string]]>>();
  for (const key of keys.sort()) {
    const s = pop.sources[key];
    const bucket = `${s.target}|${s.stateId ?? "*"}|${s.group ?? "*"}`;
    let list = index.get(bucket);
    if (!list) index.set(bucket, (list = []));
    list.push([key, s]);
  }
  cached = { index };
  sourceIndexes.set(game, cached);
  return index;
}

function sourceModifiers(pop: PopulationState, day: number, target: string, stateId: string, group: GroupId | undefined, game: GameState): Modifier[] {
  const index = indexSources(game, pop);
  const buckets = [`${target}|*|*`, `${target}|${stateId}|*`];
  if (group) buckets.push(`${target}|*|${group}`, `${target}|${stateId}|${group}`);
  const found: Array<[string, PopulationState["sources"][string]]> = [];
  for (const b of buckets) for (const entry of index.get(b) ?? []) found.push(entry);
  found.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  const out: Modifier[] = [];
  for (const [key, s] of found) {
    if (s.untilDay !== undefined && s.untilDay < day) continue;
    out.push({ value: s.value, source: key, label: s.label });
  }
  return out;
}

export function approvalTarget(game: GameState, pop: PopulationState, stateId: string, group: GroupId) {
  const info = GROUPS_BY_ID[group];
  const usState = territoryApi.getState(game, stateId);
  const people = pop.states[stateId];
  const democrat = pop.presidentParty === "D";
  const modifiers: Modifier[] = [{ value: 50 + info.base * (democrat ? 1 : -0.6), source: `group:${group}`, label: `${info.label} in general` }];

  if (usState) modifiers.push({ value: usState.lean * 10 * (democrat ? 1 : -1), source: "state:lean", label: `How ${usState.name} usually votes` });

  const unemployment = economyApi.getStateUnemployment(game, stateId);
  modifiers.push({ value: -(unemployment - 0.12) * 100 * info.unemployment, source: "economy:unemployment", label: "Unemployment" });

  const food = dayCache(game).food;
  if (Math.abs(food - 1) > 0.005) modifiers.push({ value: -(food - 1) * 100 * info.foodPrice, source: "economy:food_price", label: "Food prices" });

  const incomeTax = dayCache(game).incomeTax;
  if (info.incomeTax && Math.abs(incomeTax - 0.08) > 0.001) modifiers.push({ value: -(incomeTax - 0.08) * 100 * info.incomeTax, source: "tax:income", label: "Income tax" });

  const corporate = dayCache(game).corporate;
  if (info.corporateTax && Math.abs(corporate - 0.15) > 0.001) modifiers.push({ value: -(corporate - 0.15) * 100 * info.corporateTax, source: "tax:corporate", label: "Corporate tax" });

  if (people) modifiers.push({ value: -(people.crime - 0.25) * 100 * info.crime, source: "population:crime", label: "Crime" });

  const shortage = economyApi.getShortage(game, stateId);
  if (shortage > 0.005) modifiers.push({ value: -shortage * 100 * info.shortage, source: "economy:shortage", label: "Shortages" });

  modifiers.push(...lawEffects(game, "approval", group, usState?.region, stateId));
  modifiers.push(...sourceModifiers(pop, game.meta.day, "approval", stateId, group, game));

  return { value: clamp(modifiers.reduce((sum, m) => sum + m.value, 0), 0, 100), modifiers };
}

export function radicalismTarget(game: GameState, pop: PopulationState, stateId: string, group: GroupId, approval: number) {
  const modifiers: Modifier[] = [{ value: 0.05, source: "base:radicalism", label: "A few hotheads" }];
  if (approval < 45) modifiers.push({ value: ((45 - approval) / 100) * 1.3, source: "population:approval", label: "Anger at the government" });
  if (group === "industrial_workers" || group === "unemployed" || group === "farmers") {
    const unemployment = economyApi.getStateUnemployment(game, stateId);
    if (unemployment > 0.08) modifiers.push({ value: (unemployment - 0.08) * 0.8, source: "economy:unemployment", label: "No work" });
  }
  modifiers.push(...lawEffects(game, "radicalism", group, undefined, stateId));
  modifiers.push(...sourceModifiers(pop, game.meta.day, "radicalism", stateId, group, game));
  return { value: clamp(modifiers.reduce((sum, m) => sum + m.value, 0), 0, 1), modifiers };
}

export function crimeTarget(game: GameState, pop: PopulationState, stateId: string) {
  const usState = territoryApi.getState(game, stateId);
  const unemployment = economyApi.getStateUnemployment(game, stateId);
  const modifiers: Modifier[] = [
    { value: 0.12 + (usState?.urban ?? 0.5) * 0.15, source: "base:crime", label: "Big cities, old habits" },
    { value: unemployment * 0.6, source: "economy:unemployment", label: "Unemployment" },
  ];
  modifiers.push(...lawEffects(game, "crime", undefined, undefined, stateId));
  modifiers.push(...sourceModifiers(pop, game.meta.day, "crime", stateId, undefined, game));
  const policing = 1 + policyApi.sum(game, "police_strength");
  const raw = modifiers.reduce((sum, m) => sum + m.value, 0);
  const value = clamp(raw / Math.max(0.3, policing), 0, 1);
  if (policing !== 1) modifiers.push({ value: value - raw, source: "law:policing", label: "Police strength" });
  return { value, modifiers };
}
