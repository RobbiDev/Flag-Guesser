import { readSlice, type GameState } from "../../core";
import { DEPARTMENTS, DEPARTMENTS_BY_ID } from "./data/departments";
import { efficiency } from "./model";
import type { DepartmentsState } from "./state";

function slice(game: GameState) {
  return readSlice<DepartmentsState>(game, "departments");
}

export const departmentsApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  info: DEPARTMENTS,
  infoById: DEPARTMENTS_BY_ID,
  getDepartment: (game: GameState, id: string) => slice(game)?.departments[id],
  getDepartments: (game: GameState) => {
    const s = slice(game);
    return s ? s.order.map((id) => s.departments[id]) : [];
  },
  getEfficiency(game: GameState, id: string): number {
    const dept = slice(game)?.departments[id];
    return dept ? efficiency(game, dept).value : 0.5;
  },
  explainEfficiency(game: GameState, id: string) {
    const dept = slice(game)?.departments[id];
    return dept ? efficiency(game, dept) : { value: 0.5, modifiers: [] };
  },
  getSecretary: (game: GameState, id: string) => {
    const dept = slice(game)?.departments[id];
    return dept && !dept.vacant ? dept.secretary : undefined;
  },
  // "bonus" priority effects other modules read, scaled by efficiency (0 if not chosen)
  getBonus(game: GameState, key: string): number {
    const s = slice(game);
    if (!s) return 0;
    let total = 0;
    for (const id of s.order) {
      const dept = s.departments[id];
      for (const priority of DEPARTMENTS_BY_ID[id].priorities) {
        if (!dept.priorities.includes(priority.id)) continue;
        for (const effect of priority.effects) {
          if (effect.kind === "bonus" && effect.key === key) total += effect.value * efficiency(game, dept).value * 1.6;
        }
      }
    }
    return total;
  },
  getBriefings: (game: GameState) => slice(game)?.briefings ?? [],
};
