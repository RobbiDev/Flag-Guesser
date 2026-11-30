// how a state votes: the president's party gets the approval of the people who turn out

import type { GameState } from "../../core";
import { GROUPS, populationApi } from "../population";
import { territoryApi } from "../territory";

export function incumbentShare(game: GameState, stateId: string, midterm: boolean): number {
  const people = populationApi.getStatePeople(game, stateId);
  let votes = 0;
  let approval = 0;
  for (const info of GROUPS) {
    const g = people?.groups[info.id];
    const weight = (g?.share ?? 0.125) * info.votes;
    votes += weight;
    approval += weight * (g?.approval ?? 50);
  }
  const mood = votes ? approval / votes : 50;
  const lean = territoryApi.getState(game, stateId)?.lean ?? 0;
  // approval does most of the work, party habits do the rest
  let share = 0.5 + (mood - 50) / 100 * 0.9 + lean * 0.04;
  if (midterm) share -= 0.03;
  return Math.max(0.05, Math.min(0.95, share));
}

// first tuesday after the first monday in november
export function electionDay(year: number): { year: number; month: number; day: number } {
  // 1936-11-01 was a sunday. day of week via zeller-ish arithmetic
  const weekdayOfNov1 = (() => {
    const y = year - 0; // november, no january shift
    const k = y % 100;
    const j = Math.floor(y / 100);
    const h = (1 + Math.floor((13 * (11 + 1)) / 5) + k + Math.floor(k / 4) + Math.floor(j / 4) + 5 * j) % 7;
    return (h + 6) % 7; // 0 = sunday
  })();
  const firstMonday = 1 + ((8 - weekdayOfNov1) % 7);
  return { year, month: 11, day: firstMonday + 1 };
}
