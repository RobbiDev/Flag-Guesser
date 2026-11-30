// which level each law is at, plus a record of how it got there

import { z } from "zod";
import type { InitContext } from "../../core";
import { LAWS } from "./data/laws";
import { effectSchema, type Effect } from "./data/schema";

export interface LawChange {
  day: number;
  lawId: string;
  from: string;
  to: string;
  how: string; // "congress", "executive order", "court", "decree", "dev"
}

// a law made in the policy builder (layer 9). its effects are worked out once
// when it's written and stored here, so it behaves like any other law.
export interface CustomPolicy {
  id: string;
  name: string;
  summary: string;
  effects: Effect[];
  enactedDay: number;
  active: boolean;
}

export interface PolicyState {
  levels: Record<string, string>;
  history: LawChange[];
  custom: CustomPolicy[];
  nextCustomId: number;
}

const scenarioSchema = z.object({ levels: z.record(z.string()) });
export const customPolicySchema = z.object({
  id: z.string(),
  name: z.string(),
  summary: z.string(),
  effects: z.array(effectSchema),
});

export function initPolicyState({ scenario }: InitContext): PolicyState {
  const data = scenarioSchema.parse(scenario.data.policy ?? { levels: {} });
  const levels: Record<string, string> = {};
  for (const law of LAWS) {
    const wanted = data.levels[law.id];
    levels[law.id] = law.levels.some((l) => l.id === wanted) ? wanted : law.levels[0].id;
  }
  return { levels, history: [], custom: [], nextCustomId: 1 };
}
