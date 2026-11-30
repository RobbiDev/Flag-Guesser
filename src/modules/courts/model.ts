// how a justice votes on a new deal case

import type { GameState } from "../../core";
import { LAWS_BY_ID } from "../policy";
import { populationApi } from "../population";
import type { Case, CourtsState, Justice } from "./state";

// chance this justice votes to strike the law down
export function strikeChance(game: GameState, courts: CourtsState, justice: Justice, c: Case): number {
  const law = LAWS_BY_ID[c.lawId ?? ""];
  const federalReach = law?.newDeal ? 1 : 0.4;
  const approval = populationApi.isActive(game) ? populationApi.getApproval(game) : 50;
  // the court reads the election returns, a little
  const pressure = courts.publicPressure + Math.max(0, approval - 55) / 100;
  const p = 0.42 + justice.philosophy * 0.5 * federalReach - pressure * (1 - Math.abs(justice.philosophy));
  return Math.max(0.02, Math.min(0.98, p));
}

export function forecast(game: GameState, courts: CourtsState, c: Case) {
  let expected = 0;
  for (const j of courts.justices) expected += strikeChance(game, courts, j, c);
  return { strikeVotes: expected, seats: courts.justices.length };
}
