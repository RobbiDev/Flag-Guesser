// reading a module's slice by id. only module api.ts files should call this,
// everyone else goes through those apis.

import type { GameState } from "./types";

export function readSlice<T>(game: GameState, moduleId: string): T | undefined {
  return game.modules[moduleId] as T | undefined;
}

export function isActive(game: GameState, moduleId: string): boolean {
  return moduleId in game.modules;
}
