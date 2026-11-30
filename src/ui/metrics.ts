// a one-line description of a game, for save slots

import { formatDate, type GameState } from "../core";
import { clockApi } from "../modules/clock";
import { executiveApi } from "../modules/executive";

export function describeGame(game: GameState): string {
  const leader = executiveApi.isActive(game) ? `${executiveApi.getLeaderName(game)}, ` : "";
  return `${leader}${formatDate(clockApi.getDate(game))}`;
}
