// read-only economy numbers, with explanations where it matters

import { readSlice, type GameState, type Modifier } from "../../core";
import { GOODS, GOOD_INFO, type Good } from "./data/goods";
import { foodPrice, growthRate, incomeTaxRate, lineLabel, tariffRate, unemploymentTarget } from "./model";
import type { BudgetSnapshot, EconomyState, StateEconomy } from "./state";
import { nationalProduction } from "./supply";
import { nationalUnemployment } from "./tick";

function slice(game: GameState) {
  return readSlice<EconomyState>(game, "economy");
}

const EMPTY_BUDGET: BudgetSnapshot = { revenue: {}, spending: {}, totalRevenue: 0, totalSpending: 0 };

export const economyApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getNationalUnemployment(game: GameState): number {
    const econ = slice(game);
    return econ ? nationalUnemployment(econ) : 0.15;
  },
  getStateUnemployment(game: GameState, stateId: string): number {
    return slice(game)?.states[stateId]?.unemployment ?? economyApi.getNationalUnemployment(game);
  },
  getStateEconomy(game: GameState, stateId: string): StateEconomy | undefined {
    return slice(game)?.states[stateId];
  },
  explainUnemployment(game: GameState, stateId: string): { value: number; modifiers: Modifier[] } {
    const econ = slice(game);
    return econ ? unemploymentTarget(game, econ, stateId) : { value: 0, modifiers: [] };
  },
  explainGrowth(game: GameState) {
    const econ = slice(game);
    return econ ? growthRate(game, econ) : { value: 0, modifiers: [] };
  },
  getTreasury: (game: GameState) => slice(game)?.treasury ?? 0,
  getDebt: (game: GameState) => slice(game)?.debt ?? 0,
  getGdp: (game: GameState) => slice(game)?.gdp ?? 83000,
  getSlump: (game: GameState) => slice(game)?.slump ?? 0,
  getBudget: (game: GameState) => slice(game)?.budget ?? EMPTY_BUDGET,
  getDeficit(game: GameState): number {
    const budget = economyApi.getBudget(game);
    return budget.totalSpending - budget.totalRevenue;
  },
  getBaseSpending: (game: GameState) => slice(game)?.baseSpending ?? {},
  getCorporateTaxRate: (game: GameState) => slice(game)?.corporateTaxRate ?? 0.15,
  getIncomeTaxRate: (game: GameState) => incomeTaxRate(game),
  getTariffRate: (game: GameState) => tariffRate(game),
  getDifficulty: (game: GameState) => slice(game)?.difficulty ?? "normal",
  getPrices: (game: GameState) => slice(game)?.prices,
  getPrice: (game: GameState, good: Good) => slice(game)?.prices[good] ?? 1,
  getFoodPrice(game: GameState): number {
    const econ = slice(game);
    return econ ? foodPrice(game, econ).value : 1;
  },
  explainFoodPrice(game: GameState) {
    const econ = slice(game);
    return econ ? foodPrice(game, econ) : { value: 1, modifiers: [] };
  },
  getImports: (game: GameState) => slice(game)?.imports,
  getNationalProduction(game: GameState) {
    const econ = slice(game);
    return econ ? nationalProduction(econ) : undefined;
  },
  // how short a state is on goods overall, 0 to 1
  getShortage(game: GameState, stateId: string): number {
    const local = slice(game)?.states[stateId];
    if (!local) return 0;
    return GOODS.reduce((sum, g) => sum + local.shortage[g], 0) / GOODS.length;
  },
  getHistory: (game: GameState) => slice(game)?.history ?? [],
  getTempModifiers: (game: GameState) => slice(game)?.tempModifiers ?? [],
  lineLabel: (game: GameState, line: string) => lineLabel(line, slice(game)),
  goods: GOODS,
  goodLabel: (good: Good) => GOOD_INFO[good].label,
};
