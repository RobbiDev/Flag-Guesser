// moving goods around. every week each state makes what it can, sends its
// surplus to neighbors that need it (rail and roads limit how much), and
// whatever's still missing is imported if the world will sell it.

import type { GameState } from "../../core";
import { policyApi } from "../policy";
import { territoryApi } from "../territory";
import { GOODS, type Good } from "./data/goods";
import { emptyGoods, type EconomyState } from "./state";

export function capacityMultiplier(game: GameState, econ: EconomyState, good: Good, stateId: string): number {
  let multiplier = 1 + policyApi.sum(game, "capacity", { good });
  for (const temp of econ.tempModifiers) {
    if (temp.target !== "capacity" || temp.untilDay < game.meta.day) continue;
    if (temp.good && temp.good !== good) continue;
    if (temp.stateId && temp.stateId !== stateId) continue;
    multiplier += temp.value;
  }
  return Math.max(0, multiplier);
}

export function runSupply(game: GameState, econ: EconomyState): void {
  const ids = Object.keys(econ.states).sort();
  const totalPopulation = ids.reduce((sum, id) => sum + (territoryApi.getPopulation(game, id) || 0), 0) || 1;

  for (const good of GOODS) {
    const balance: Record<string, number> = {};
    const demand: Record<string, number> = {};
    for (const id of ids) {
      const local = econ.states[id];
      const employment = (1 - local.unemployment) / 0.83;
      const infra = territoryApi.getTransport(game, id);
      const made = local.capacity[good] * employment * (0.75 + 0.25 * infra) * capacityMultiplier(game, econ, good, id);
      local.production[good] = Math.round(made * 1000) / 1000;
      const population = territoryApi.isActive(game) ? territoryApi.getPopulation(game, id) : totalPopulation;
      const extra = (econ.extraDemand[good] * population) / totalPopulation;
      demand[id] = econ.perCapitaDemand[good] * population + extra;
      balance[id] = made - demand[id];
    }

    // three rounds of neighbors helping neighbors
    for (let round = 0; round < 3; round++) {
      for (const id of ids) {
        if (balance[id] <= 0) continue;
        const needy = territoryApi.getNeighbors(game, id).filter((n) => balance[n] !== undefined && balance[n] < 0);
        if (!needy.length) continue;
        const transport = Math.min(territoryApi.getTransport(game, id), 1);
        const totalNeed = needy.reduce((sum, n) => sum - balance[n], 0);
        const canSend = Math.min(balance[id] * transport, totalNeed);
        for (const n of needy) {
          const share = (canSend * -balance[n]) / totalNeed;
          balance[n] += share;
          balance[id] -= share;
        }
      }
    }

    // big surpluses still reach the national market (by sea and long-haul rail), less efficiently
    let surplus = 0;
    let deficit = 0;
    for (const id of ids) {
      if (balance[id] > 0) surplus += balance[id];
      else deficit -= balance[id];
    }
    const domestic = Math.min(surplus * 0.7, deficit);
    const imported = Math.max(0, deficit - domestic) * econ.importAvailability;
    const unmet = Math.max(0, deficit - domestic - imported);
    econ.imports[good] = Math.round(imported * 1000) / 1000;

    const totalDemand = ids.reduce((sum, id) => sum + demand[id], 0) || 1;
    // prices: tight markets cost more, gluts cost less. tariffs push imports up in price
    const tightness = (unmet + imported * policyTariff(game)) / totalDemand - (surplus - domestic) / totalDemand / 3;
    econ.prices[good] = Math.round(Math.max(0.5, Math.min(3, 1 + tightness * 1.5)) * 1000) / 1000;

    for (const id of ids) {
      const missing = balance[id] < 0 ? -balance[id] : 0;
      const coveredShare = deficit > 0 ? (domestic + imported) / deficit : 1;
      econ.states[id].shortage[good] = demand[id] > 0 ? Math.round(((missing * (1 - coveredShare)) / demand[id]) * 1000) / 1000 : 0;
    }
  }
}

function policyTariff(game: GameState) {
  return policyApi.isActive(game) ? policyApi.sum(game, "tariff_rate") : 0.16;
}

export function nationalProduction(econ: EconomyState) {
  const totals = emptyGoods();
  for (const local of Object.values(econ.states)) for (const good of GOODS) totals[good] += local.production[good];
  return totals;
}
