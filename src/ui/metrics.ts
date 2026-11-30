// the headline numbers for the top bar, read from module apis.
// anything that's turned off just shows "--".

import { formatDate, type GameState } from "../core";
import { clockApi } from "../modules/clock";
import { economyApi } from "../modules/economy";
import { populationApi } from "../modules/population";
import { executiveApi } from "../modules/executive";
import { congressApi } from "../modules/congress";
import { diplomacyApi } from "../modules/diplomacy";
import { money, pct } from "./format";

export interface TopStat {
  id: string;
  label: string;
  value: string;
  tone?: "good" | "bad" | "warn" | "";
  panel?: string; // clicking opens this panel
}

type StatSource = (game: GameState) => TopStat | null;

// modules plug their headline number in here as they come online
export const topStatSources: StatSource[] = [
  (game) => (executiveApi.isActive(game) ? { id: "capital", label: "Capital", value: executiveApi.getCapital(game).toFixed(0), panel: "cabinet" } : null),
  (game) => {
    if (!congressApi.isActive(game)) return null;
    const desk = congressApi.getBillsOnDesk(game).length;
    return desk ? { id: "desk", label: "On your desk", value: `${desk} bill${desk > 1 ? "s" : ""}`, tone: "warn", panel: "congress" } : null;
  },
  (game) =>
    economyApi.isActive(game)
      ? { id: "money", label: "Treasury", value: money(economyApi.getTreasury(game)), tone: economyApi.getDeficit(game) > 0 ? "warn" : "good", panel: "economy" }
      : null,
  (game) => {
    if (!populationApi.isActive(game)) return null;
    const approval = populationApi.getApproval(game);
    return { id: "approval", label: "Approval", value: `${approval.toFixed(1)}%`, tone: approval < 45 ? "bad" : approval > 55 ? "good" : "", panel: "people" };
  },
  (game) => {
    if (!populationApi.isActive(game)) return null;
    const stability = populationApi.getStability(game);
    return { id: "stability", label: "Stability", value: stability.toFixed(0), tone: stability < 40 ? "bad" : stability > 65 ? "good" : "", panel: "people" };
  },
  (game) => {
    if (!economyApi.isActive(game)) return null;
    const u = economyApi.getNationalUnemployment(game);
    return { id: "unemployment", label: "Unemployment", value: pct(u), tone: u > 0.15 ? "bad" : u < 0.07 ? "good" : "", panel: "economy" };
  },
  (game) => {
    if (!diplomacyApi.isActive(game)) return null;
    const t = diplomacyApi.getTension(game);
    return { id: "tension", label: "World tension", value: t.toFixed(0), tone: t > 70 ? "bad" : t > 45 ? "warn" : "", panel: "world" };
  },
  (game) => (diplomacyApi.isActive(game) ? { id: "influence", label: "Influence", value: diplomacyApi.getInfluence(game).toFixed(0), panel: "world" } : null),
];

export function topBarStats(game: GameState): TopStat[] {
  const out: TopStat[] = [];
  for (const source of topStatSources) {
    const stat = source(game);
    if (stat) out.push(stat);
  }
  return out;
}

export function describeGame(game: GameState): string {
  const leader = executiveApi.isActive(game) ? `${executiveApi.getLeaderName(game)}, ` : "";
  return `${leader}${formatDate(clockApi.getDate(game))}`;
}
