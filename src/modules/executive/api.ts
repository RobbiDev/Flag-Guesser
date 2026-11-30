import { readSlice, type GameState } from "../../core";
import { monthlyCapital } from "./model";
import type { ExecutiveState, Party } from "./state";

function slice(game: GameState) {
  return readSlice<ExecutiveState>(game, "executive");
}

export const executiveApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getCapital: (game: GameState) => slice(game)?.capital ?? 100,
  canAfford: (game: GameState, amount: number) => (slice(game)?.capital ?? 100) >= amount,
  getPresident: (game: GameState) => slice(game)?.president,
  getVicePresident: (game: GameState) => slice(game)?.vicePresident,
  getParty: (game: GameState): Party => slice(game)?.president.party ?? "D",
  getPardonRequests: (game: GameState) => slice(game)?.pardonRequests ?? [],
  getCapitalLog: (game: GameState) => slice(game)?.capitalLog ?? [],
  explainCapital: (game: GameState) => monthlyCapital(game),
  lastVisit: (game: GameState, stateId: string) => slice(game)?.visits?.[stateId],
  getLeaderName: (game: GameState) => slice(game)?.president.name ?? "The President",
};
