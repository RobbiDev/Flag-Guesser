// where political capital comes from each month

import type { GameState, Modifier } from "../../core";
import { policyApi } from "../policy";
import { populationApi } from "../population";
import { techApi } from "../tech";

export function monthlyCapital(game: GameState): { value: number; modifiers: Modifier[] } {
  const modifiers: Modifier[] = [{ value: 6, source: "base:office", label: "The bully pulpit" }];
  if (populationApi.isActive(game)) {
    const approval = populationApi.getApproval(game);
    modifiers.push({ value: (approval - 50) / 2.5, source: "population:approval", label: "Approval" });
    const stability = populationApi.getStability(game);
    modifiers.push({ value: (stability - 60) / 10, source: "population:stability", label: "Stability" });
  }
  modifiers.push(...policyApi.getEffects(game, "political_capital"));
  const tech = techApi.getBonus(game, "capital");
  if (tech) modifiers.push({ value: tech, source: "tech:capital", label: "Radio and newsreels" });
  const value = Math.max(1, Math.round(modifiers.reduce((sum, m) => sum + m.value, 0) * 10) / 10);
  return { value, modifiers };
}
