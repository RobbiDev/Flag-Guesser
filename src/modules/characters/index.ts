// characters: the shared shape of a person, and a name generator.
// it keeps no state of its own. every module that has people stores its own,
// and uses this to make new ones. turned off, the helpers still work.

import type { GameModule, Rng } from "../../core";
import { FIRST_NAMES_FEMALE, FIRST_NAMES_MALE, LAST_NAMES } from "./data/names";

export interface Character {
  id: string;
  name: string;
  age: number;
  skill: number; // 1 to 10
  loyalty: number; // 0 to 1, to you
  ambition: number; // 0 to 1
  ideology: number; // -1 left to +1 right
  traits: string[];
  real?: boolean; // a real historical person (only on day one)
  health?: number; // 0 to 1
}

export const charactersApi = {
  name(rng: Rng, womenShare = 0.04): string {
    const first = rng.chance(womenShare) ? rng.pick(FIRST_NAMES_FEMALE) : rng.pick(FIRST_NAMES_MALE);
    const middle = rng.chance(0.35) ? ` ${String.fromCharCode(65 + rng.int(0, 25))}.` : "";
    return `${first}${middle} ${rng.pick(LAST_NAMES)}`;
  },
  generate(rng: Rng, id: string, options: { ageMin?: number; ageMax?: number; ideology?: number; traits?: string[] } = {}): Character {
    return {
      id,
      name: charactersApi.name(rng),
      age: rng.int(options.ageMin ?? 38, options.ageMax ?? 68),
      skill: rng.int(3, 8),
      loyalty: Math.round((0.35 + rng.next() * 0.5) * 100) / 100,
      ambition: Math.round(rng.next() * 100) / 100,
      ideology: Math.round(Math.max(-1, Math.min(1, options.ideology ?? rng.normal(0, 0.45))) * 100) / 100,
      traits: options.traits ?? [],
      health: Math.round((0.6 + rng.next() * 0.4) * 100) / 100,
    };
  },
  // rough yearly chance of dying, by age, scaled by health
  yearlyDeathChance(age: number, health = 0.8): number {
    const base = age < 50 ? 0.004 : age < 60 ? 0.012 : age < 70 ? 0.03 : age < 80 ? 0.07 : 0.15;
    return base * (1.6 - health);
  },
};

export const charactersModule: GameModule<Record<string, never>> = {
  id: "characters",
  dependsOn: [],
  initState: () => ({}),
};
