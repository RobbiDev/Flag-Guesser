// other modules ask the policy module "what pushes on X?" and get modifiers
// back with their source, so the why button can name the law.

import { readSlice, type GameState, type Modifier } from "../../core";
import { LAWS, LAWS_BY_ID } from "./data/laws";
import type { Effect, EffectTarget, GroupId, Law, LawLevel } from "./data/schema";
import type { CustomPolicy, PolicyState } from "./state";

function slice(game: GameState) {
  return readSlice<PolicyState>(game, "policy");
}

export interface EffectFilter {
  group?: GroupId;
  region?: string;
  stateId?: string;
  good?: string;
  line?: string;
}

function matches(effect: Effect, filter: EffectFilter): boolean {
  // group effects only count for that group; group-less effects count for everyone
  if (effect.group && effect.group !== filter.group) return false;
  if (effect.region && effect.region !== filter.region) return false;
  if (effect.stateId && effect.stateId !== filter.stateId) return false;
  if (effect.good && effect.good !== filter.good) return false;
  if (effect.line && filter.line && effect.line !== filter.line) return false;
  return true;
}

// every effect in force, by target: laws at their current level, then active custom policies.
// built once per policy state (a new one every day), since other modules ask hundreds of times a day
type Active = { effect: Effect; source: string; label: string };
const activeCache = new WeakMap<object, Map<string, Active[]>>();
// the policy module calls this after it changes anything, so a law passed mid-day counts at once
export function forgetEffects(state: object) {
  activeCache.delete(state);
}
function activeEffects(state: NonNullable<ReturnType<typeof slice>>): Map<string, Active[]> {
  let byTarget = activeCache.get(state);
  if (byTarget) return byTarget;
  byTarget = new Map();
  const add = (effect: Effect, source: string, label: string) => {
    let list = byTarget!.get(effect.target);
    if (!list) byTarget!.set(effect.target, (list = []));
    list.push({ effect, source, label });
  };
  for (const law of LAWS) {
    const level = law.levels.find((l) => l.id === state.levels[law.id]);
    if (level) for (const effect of level.effects) add(effect, `law:${law.id}`, `${law.name}: ${level.label}`);
  }
  for (const policy of state.custom) if (policy.active) for (const effect of policy.effects) add(effect, `policy:${policy.id}`, policy.name);
  activeCache.set(state, byTarget);
  return byTarget;
}

export const policyApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getLaws(): Law[] {
    return LAWS;
  },
  getLaw(lawId: string): Law | undefined {
    return LAWS_BY_ID[lawId];
  },
  getLevelId(game: GameState, lawId: string): string | undefined {
    return slice(game)?.levels[lawId];
  },
  getLevel(game: GameState, lawId: string): LawLevel | undefined {
    const law = LAWS_BY_ID[lawId];
    const id = slice(game)?.levels[lawId];
    return law?.levels.find((l) => l.id === id);
  },
  getLevelIndex(game: GameState, lawId: string): number {
    const law = LAWS_BY_ID[lawId];
    const id = slice(game)?.levels[lawId];
    return law ? law.levels.findIndex((l) => l.id === id) : -1;
  },
  getCustomPolicies(game: GameState): CustomPolicy[] {
    return slice(game)?.custom ?? [];
  },
  getHistory(game: GameState) {
    return slice(game)?.history ?? [];
  },

  // every modifier on a target, labeled with the law that causes it
  getEffects(game: GameState, target: EffectTarget, filter: EffectFilter = {}): Modifier[] {
    const state = slice(game);
    if (!state) return [];
    const out: Modifier[] = [];
    for (const { effect, source, label } of activeEffects(state).get(target) ?? []) {
      if (matches(effect, filter)) out.push({ value: effect.value, source, label });
    }
    return out;
  },

  // spending and revenue lines from laws, summed by line
  getBudgetLines(game: GameState, target: "spending" | "revenue"): Record<string, Modifier[]> {
    const lines: Record<string, Modifier[]> = {};
    const state = slice(game);
    if (!state) return lines;
    const add = (effect: Effect, modifier: Modifier) => {
      if (effect.target !== target || !effect.line) return;
      (lines[effect.line] ??= []).push(modifier);
    };
    for (const law of LAWS) {
      const level = law.levels.find((l) => l.id === state.levels[law.id]);
      for (const effect of level?.effects ?? []) {
        add(effect, { value: effect.value, source: `law:${law.id}`, label: `${law.name}: ${level!.label}` });
      }
    }
    for (const policy of state.custom) {
      if (!policy.active) continue;
      for (const effect of policy.effects) add(effect, { value: effect.value, source: `policy:${policy.id}`, label: policy.name });
    }
    return lines;
  },

  sum(game: GameState, target: EffectTarget, filter: EffectFilter = {}): number {
    return policyApi.getEffects(game, target, filter).reduce((total, m) => total + m.value, 0);
  },
};
