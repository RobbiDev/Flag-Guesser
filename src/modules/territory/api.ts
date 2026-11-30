// read-only access to the map of the us

import { readSlice, type GameState } from "../../core";
import type { TerritoryState, UsState } from "./state";

function slice(game: GameState) {
  return readSlice<TerritoryState>(game, "territory");
}

export const territoryApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getStateIds(game: GameState): string[] {
    return slice(game)?.order ?? [];
  },
  getState(game: GameState, id: string): UsState | undefined {
    return slice(game)?.states[id];
  },
  getStates(game: GameState): UsState[] {
    const state = slice(game);
    return state ? state.order.map((id) => state.states[id]) : [];
  },
  getPopulation(game: GameState, id?: string): number {
    const state = slice(game);
    if (!state) return 128_000_000;
    if (id) return state.states[id]?.population ?? 0;
    let total = 0;
    for (const s of state.order) total += state.states[s].population;
    return total;
  },
  getStateName(game: GameState, id: string): string {
    const state = slice(game);
    return state?.states[id]?.name ?? state?.states[state.merged[id] ?? ""]?.name ?? id;
  },
  // the state a map shape belongs to now (a merged-away state points at its new owner)
  resolve(game: GameState, id: string): string {
    return slice(game)?.merged[id] ?? id;
  },
  getNeighbors(game: GameState, id: string): string[] {
    return slice(game)?.states[id]?.neighbors ?? [];
  },
  // average of roads and rail, what goods move along
  getTransport(game: GameState, id: string): number {
    const infra = slice(game)?.states[id]?.infrastructure;
    return infra ? (infra.roads + infra.rail) / 2 : 0.5;
  },
  getSenateSeats(game: GameState): Record<string, number> {
    const state = slice(game);
    const out: Record<string, number> = {};
    if (state) for (const id of state.order) out[id] = state.states[id].senateSeats;
    return out;
  },
  // electoral votes: house seats + senators (territories don't vote)
  getElectoralVotes(game: GameState, id: string): number {
    const s = slice(game)?.states[id];
    if (!s || s.kind === "territory") return 0;
    return s.houseSeats + s.senateSeats;
  },
};
