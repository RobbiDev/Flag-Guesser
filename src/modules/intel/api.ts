import { readSlice, type GameState } from "../../core";
import { COVERT } from "./actions";
import { counterintel, foreignCapability, knowledge } from "./model";
import type { IntelState } from "./state";

function slice(game: GameState) {
  return readSlice<IntelState>(game, "intel");
}

export const intelApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getAgencies: (game: GameState) => (slice(game) ? Object.values(slice(game)!.agencies) : []),
  getNetwork: (game: GameState, country: string) => slice(game)?.networks[country],
  getNetworks: (game: GameState) => Object.values(slice(game)?.networks ?? {}),
  getKnowledge: (game: GameState, country: string) => {
    const s = slice(game);
    return s ? knowledge(s, country) : 0;
  },
  getMolesFound: (game: GameState) => (slice(game)?.moles ?? []).filter((m) => m.found),
  getPlots: (game: GameState) => slice(game)?.plots ?? [],
  getSurveillance: (game: GameState) => slice(game)?.surveillance ?? false,
  getLog: (game: GameState) => slice(game)?.log ?? [],
  getCounterintel: (game: GameState) => {
    const s = slice(game);
    return s ? counterintel(game, s) : 0;
  },
  getForeignCapability: (game: GameState) => {
    const s = slice(game);
    return s ? foreignCapability(s) : 0;
  },
  covert: COVERT,
};
