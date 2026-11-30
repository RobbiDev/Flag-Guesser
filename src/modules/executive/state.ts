// you: the president, the vice president and your political capital

import { z } from "zod";
import type { InitContext } from "../../core";
import type { Character } from "../characters";

export type Party = "D" | "R";

export interface PardonRequest {
  id: string;
  templateId: string;
  text: string;
  stateId: string;
  expiresDay: number;
}

export interface CapitalEntry {
  day: number;
  value: number;
  label: string;
}

export interface ExecutiveState {
  president: Character & { party: Party; firstTermYear: number };
  vicePresident: Character & { party: Party };
  capital: number;
  capitalLog: CapitalEntry[];
  executiveOrders: number;
  pardonRequests: PardonRequest[];
  pardonsGiven: number;
  nextId: number;
  playerLeaderName: string | null;
  visits?: Record<string, number>; // state id, day of the last presidential visit
}

const personSchema = z.object({ name: z.string(), age: z.number(), skill: z.number(), ideology: z.number() });
const scenarioSchema = z.object({
  president: personSchema,
  vicePresident: personSchema,
  party: z.enum(["D", "R"]),
  capital: z.number(),
  firstTermYear: z.number(),
});

export function initExecutiveState({ scenario }: InitContext): ExecutiveState {
  const data = scenarioSchema.parse(scenario.data.executive);
  const base = { loyalty: 1, ambition: 0.5, traits: [], real: true, health: 0.75 };
  return {
    president: { ...base, ...data.president, id: "president", party: data.party, firstTermYear: data.firstTermYear },
    vicePresident: { ...base, ...data.vicePresident, id: "vice_president", loyalty: 0.6, party: data.party },
    capital: data.capital,
    capitalLog: [],
    executiveOrders: 0,
    pardonRequests: [],
    pardonsGiven: 0,
    nextId: 1,
    playerLeaderName: null,
  };
}
