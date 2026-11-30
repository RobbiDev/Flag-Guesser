import { readSlice, type GameState } from "../../core";
import { EVENTS_BY_ID } from "./data/events";
import { SCENES_BY_ID } from "./data/scenes";
import type { EventsState } from "./state";

function slice(game: GameState) {
  return readSlice<EventsState>(game, "events");
}

export const eventsApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getPending: (game: GameState) => slice(game)?.pending ?? [],
  getHistory: (game: GameState) => slice(game)?.history ?? [],
  getDef: (eventId: string) => EVENTS_BY_ID[eventId],
  getScene: (eventId: string) => {
    const def = EVENTS_BY_ID[eventId];
    return def?.scene ? SCENES_BY_ID[def.scene] : undefined;
  },
  getQueued: (game: GameState) => slice(game)?.queued ?? [],
  allEvents: () => Object.values(EVENTS_BY_ID),
};
