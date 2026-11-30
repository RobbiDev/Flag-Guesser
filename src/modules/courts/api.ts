import { readSlice, type GameState } from "../../core";
import { forecast, strikeChance } from "./model";
import type { Case, CourtsState } from "./state";

function slice(game: GameState) {
  return readSlice<CourtsState>(game, "courts");
}

export const courtsApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getJustices: (game: GameState) => slice(game)?.justices ?? [],
  getDocket: (game: GameState) => slice(game)?.docket ?? [],
  getDecided: (game: GameState) => slice(game)?.decided ?? [],
  getVacancies: (game: GameState) => slice(game)?.vacancies ?? 0,
  getNominees: (game: GameState) => slice(game)?.nominees ?? [],
  getPendingNominee: (game: GameState) => slice(game)?.pendingNominee ?? null,
  getSeats: (game: GameState) => slice(game)?.seats ?? 9,
  forecast(game: GameState, c: Case) {
    const courts = slice(game);
    return courts ? forecast(game, courts, c) : { strikeVotes: 0, seats: 9 };
  },
  strikeChance(game: GameState, justiceId: string, c: Case) {
    const courts = slice(game);
    const j = courts?.justices.find((x) => x.id === justiceId);
    return courts && j ? strikeChance(game, courts, j, c) : 0.5;
  },
};
