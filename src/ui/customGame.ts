// the basic custom game options from the main menu, turned into orders.
// everything goes through orders so a custom start is still deterministic.

import { applyOrders, type GameState, type Order } from "../core";
import { registry } from "../modules/registry";

export type Difficulty = "easy" | "normal" | "hard";

export interface CustomGameOptions {
  leaderName: string;
  difficulty: Difficulty;
  mode: "historical" | "dynamic";
}

export function setupCustomGame(game: GameState, options: CustomGameOptions): GameState {
  const orders: Order[] = [
    { type: "clock/set_mode", mode: options.mode },
    { type: "executive/set_leader_name", name: options.leaderName.trim() || "The President" },
    { type: "economy/set_difficulty", difficulty: options.difficulty },
  ];
  return applyOrders(game, registry, orders);
}
