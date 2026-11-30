// economy: jobs, goods, prices and the federal budget

import type { GameModule } from "../../core";
import { territoryApi } from "../territory";
import { economyApi } from "./api";
import { ECONOMY_EVENTS } from "./events";
import { computeBudget } from "./model";
import { handleEconomyOrder, onEconomyEvent } from "./orders";
import { initEconomyState, type EconomyState } from "./state";
import { tickEconomy } from "./tick";

export const economyModule: GameModule<EconomyState> = {
  id: "economy",
  dependsOn: ["territory", "policy"],
  initState: (ctx) => {
    const econ = initEconomyState(ctx, territoryApi.getStates(ctx.game));
    econ.budget = computeBudget(ctx.game, econ);
    return econ;
  },
  handleOrder: handleEconomyOrder,
  tick: tickEconomy,
  onEvent: onEconomyEvent,
};

export { economyApi, ECONOMY_EVENTS };
export { GOODS, GOOD_INFO, SPENDING_LABELS, BASE_SPENDING } from "./data/goods";
export type { Good } from "./data/goods";
export type { EconomyState, StateEconomy, TempModifier, Difficulty } from "./state";
