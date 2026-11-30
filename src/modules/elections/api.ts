import { readSlice, type GameState } from "../../core";
import { incumbentShare, electionDay } from "./model";
import type { ElectionsState } from "./state";
import { CAMPAIGN_COST } from "./orders";

function slice(game: GameState) {
  return readSlice<ElectionsState>(game, "elections");
}

export const electionsApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getNextElection(game: GameState) {
    const s = slice(game);
    if (!s) return null;
    return { year: s.nextYear, date: electionDay(s.nextYear), presidential: s.nextYear % 4 === 0 };
  },
  getChallenger: (game: GameState) => slice(game)?.challenger,
  getResults: (game: GameState) => slice(game)?.results ?? [],
  getLastResult: (game: GameState) => {
    const results = slice(game)?.results ?? [];
    return results[results.length - 1];
  },
  getCampaignStops: (game: GameState) => slice(game)?.campaignStops ?? {},
  forecast: (game: GameState, stateId: string) => incumbentShare(game, stateId, (slice(game)?.nextYear ?? 1936) % 4 !== 0),
  getPendingInauguration: (game: GameState) => slice(game)?.pendingInauguration ?? null,
  campaignCost: CAMPAIGN_COST,
};
