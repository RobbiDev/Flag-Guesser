// how well a department works

import { clamp, type GameState, type Modifier } from "../../core";
import { economyApi } from "../economy";
import { DEPARTMENTS_BY_ID } from "./data/departments";
import type { Department } from "./state";

export function efficiency(game: GameState, dept: Department): { value: number; modifiers: Modifier[] } {
  const info = DEPARTMENTS_BY_ID[dept.id];
  const modifiers: Modifier[] = [{ value: 0.3, source: "base:department", label: "Civil servants" }];
  if (dept.vacant) {
    modifiers.push({ value: -0.2, source: "department:vacant", label: "No secretary" });
  } else {
    modifiers.push({ value: dept.secretary.skill / 25, source: "department:secretary", label: `${dept.secretary.name}'s skill` });
  }
  const budget = economyApi.isActive(game) ? (economyApi.getBaseSpending(game)[info.budgetLine] ?? dept.baseBudget) : dept.baseBudget;
  const ratio = budget / Math.max(1, dept.baseBudget);
  modifiers.push({ value: (Math.min(ratio, 1.6) - 1) * 0.25, source: "department:budget", label: "Budget vs 1936" });
  modifiers.push({ value: (dept.morale - 0.5) * 0.3, source: "department:morale", label: "Morale" });
  modifiers.push({ value: -dept.corruption * 0.4, source: "department:corruption", label: "Corruption" });
  return { value: clamp(modifiers.reduce((sum, m) => sum + m.value, 0), 0.05, 1), modifiers };
}
