// each department's secretary, morale, corruption and chosen priorities

import { z } from "zod";
import type { InitContext } from "../../core";
import type { Character } from "../characters";
import { DEPARTMENTS } from "./data/departments";

export interface Department {
  id: string;
  secretary: Character;
  morale: number; // 0 to 1
  corruption: number; // 0 to 1
  priorities: string[]; // 2 or 3
  baseBudget: number; // the 1936 budget, to compare against
  vacant: boolean;
  candidates: Character[];
  pendingConfirmation: string | null; // candidate id waiting on the senate
}

export interface DepartmentsState {
  departments: Record<string, Department>;
  order: string[];
  nextId: number;
  briefings: Array<{ day: number; deptId: string; text: string }>;
}

const secretarySchema = z.object({
  name: z.string(),
  age: z.number(),
  skill: z.number(),
  loyalty: z.number(),
  ambition: z.number(),
  ideology: z.number(),
  traits: z.array(z.string()).default([]),
});
const scenarioSchema = z.object({
  secretaries: z.record(secretarySchema),
  priorities: z.record(z.array(z.string())),
  baseBudgets: z.record(z.number()),
});

export function initDepartmentsState({ scenario }: InitContext): DepartmentsState {
  const data = scenarioSchema.parse(scenario.data.departments);
  const departments: Record<string, Department> = {};
  for (const info of DEPARTMENTS) {
    const seed = data.secretaries[info.id];
    departments[info.id] = {
      id: info.id,
      secretary: { id: `sec_${info.id}`, real: true, health: 0.8, ...seed },
      morale: 0.65,
      corruption: info.id === "post_office" ? 0.2 : 0.08,
      priorities: data.priorities[info.id] ?? info.priorities.slice(0, 2).map((p) => p.id),
      baseBudget: data.baseBudgets[info.budgetLine] ?? 100,
      vacant: false,
      candidates: [],
      pendingConfirmation: null,
    };
  }
  return { departments, order: DEPARTMENTS.map((d) => d.id), nextId: 1, briefings: [] };
}
