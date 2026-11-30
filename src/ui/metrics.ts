// the headline numbers for the top bar, read from module apis.
// anything that's turned off just shows "--".

import { formatDate, type GameState } from "../core";
import { clockApi } from "../modules/clock";

export interface TopStat {
  id: string;
  label: string;
  value: string;
  tone?: "good" | "bad" | "warn" | "";
  panel?: string; // clicking opens this panel
}

type StatSource = (game: GameState) => TopStat | null;

// modules plug their headline number in here as they come online
export const topStatSources: StatSource[] = [];

export function topBarStats(game: GameState): TopStat[] {
  const out: TopStat[] = [];
  for (const source of topStatSources) {
    const stat = source(game);
    if (stat) out.push(stat);
  }
  return out;
}

export function describeGame(game: GameState): string {
  return `${formatDate(clockApi.getDate(game))}`;
}
