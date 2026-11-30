// shared setup for whole-game tests

import { createRegistry, newGame, type AnyModule, type GameState, type Order } from "../src/core";
import { allModules, registry } from "../src/modules/registry";
import { buildScenario } from "../src/scenarios";

export function startGame(seed = 1936, modules: AnyModule[] = allModules) {
  const reg = modules === allModules ? registry : createRegistry(modules);
  return { registry: reg, game: newGame(reg, buildScenario("1936"), seed) };
}

// a fixed script of player orders so tests exercise more than idle days
export function scriptedOrders(day: number): Order[] {
  const orders: Order[] = [];
  if (day === 3) orders.push({ type: "economy/set_tax", tax: "income", rate: 0.2 });
  if (day === 10) orders.push({ type: "policy/set_law", lawId: "minimum_wage", level: 2 });
  if (day === 20) orders.push({ type: "congress/draft_bill", lawId: "public_works", level: 3 });
  if (day === 40) orders.push({ type: "diplomacy/action", action: "improve_relations", target: "GBR" });
  if (day === 60) orders.push({ type: "military/queue_unit", unitType: "infantry" });
  if (day === 90) orders.push({ type: "cities/zone", cityId: "new_york", districtIndex: 0, district: "industrial" });
  return orders;
}

export type { GameState };
