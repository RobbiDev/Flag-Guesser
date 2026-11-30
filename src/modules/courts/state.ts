// the supreme court: justices and the cases on its docket

import { z } from "zod";
import type { InitContext } from "../../core";
import type { Character } from "../characters";

export interface Justice extends Character {
  philosophy: number; // -1 living constitution to +1 strict limits on federal power
  chief?: boolean;
  appointedYear: number;
}

export interface Case {
  id: string;
  name: string; // "United States v. Butler"
  lawId?: string;
  customId?: string; // a custom policy from the builder
  level?: string; // the level being challenged
  revertTo?: string; // the level if struck down
  decisionDay: number;
  historical?: boolean;
  forceOutcome?: "strike" | "uphold";
  forceStrikeVotes?: number;
  result?: { strike: boolean; votes: number; against: number; majority: string };
}

export interface CourtsState {
  justices: Justice[];
  seats: number;
  docket: Case[];
  decided: Case[];
  vacancies: number;
  nominees: Character[]; // people you could nominate
  pendingNominee: string | null;
  nextId: number;
  // how scared the court is of a popular president (rises after landslides and packing threats)
  publicPressure: number;
}

const justiceSchema = z.object({
  name: z.string(),
  age: z.number(),
  philosophy: z.number(),
  health: z.number(),
  appointedYear: z.number(),
  chief: z.boolean().optional(),
});
const caseSchema = z.object({
  name: z.string(),
  lawId: z.string(),
  revertTo: z.string(),
  date: z.object({ year: z.number(), month: z.number(), day: z.number() }),
  outcome: z.enum(["strike", "uphold"]),
  strikeVotes: z.number().optional(), // the real split, when the bench is still the original nine
});
export const courtsScenarioSchema = z.object({ justices: z.array(justiceSchema), historicalCases: z.array(caseSchema) });

export function initCourtsState({ scenario }: InitContext): CourtsState {
  const data = courtsScenarioSchema.parse(scenario.data.courts);
  return {
    justices: data.justices.map((j, i) => ({
      id: `justice_${i + 1}`,
      name: j.name,
      age: j.age,
      skill: 8,
      loyalty: 0.3,
      ambition: 0.2,
      ideology: j.philosophy,
      philosophy: j.philosophy,
      traits: [],
      real: true,
      health: j.health,
      ...(j.chief ? { chief: true } : {}),
      appointedYear: j.appointedYear,
    })),
    seats: data.justices.length,
    docket: [],
    decided: [],
    vacancies: 0,
    nominees: [],
    pendingNominee: null,
    nextId: data.justices.length + 1,
    publicPressure: 0,
  };
}
