// the daily economy: unemployment drifts toward its target, money moves in and
// out of the treasury, and once a week goods flow and gdp is worked out.

import type { ModuleContext } from "../../core";
import { policyApi } from "../policy";
import { territoryApi } from "../territory";
import { GOODS } from "./data/goods";
import { ECONOMY_EVENTS } from "./events";
import { computeBudget, growthRate, unemploymentTarget } from "./model";
import type { EconomyState } from "./state";
import { runSupply } from "./supply";

export function tickEconomy(econ: EconomyState, ctx: ModuleContext): EconomyState {
  const game = ctx.game;
  const day = game.meta.day;
  const weekly = day % 7 === 1;

  // jobs move about 2% of the way to their target each day
  for (const id of Object.keys(econ.states)) {
    const local = econ.states[id];
    const target = unemploymentTarget(game, econ, id).value;
    local.unemployment = round(local.unemployment + (target - local.unemployment) * 0.02);
  }

  // the depression slowly lifts on its own
  econ.slump = round(Math.max(0, econ.slump - 0.024 / 365));
  econ.productivity *= 1 + growthRate(game, econ).value / 365;

  if (weekly) weeklyUpdate(econ, ctx);

  // money in, money out
  const net = (econ.budget.totalRevenue - econ.budget.totalSpending) / 365;
  econ.treasury = Math.round((econ.treasury + net) * 100) / 100;
  if (econ.treasury < 300) {
    // sell bonds to keep the lights on
    econ.treasury += 1000;
    econ.debt += 1000;
    econ.bondIssues += 1;
    ctx.emit({ type: ECONOMY_EVENTS.bondsIssued, payload: { amount: 1000 } });
  }

  econ.tempModifiers = econ.tempModifiers.filter((m) => m.untilDay >= day);
  return econ;
}

function weeklyUpdate(econ: EconomyState, ctx: ModuleContext) {
  const game = ctx.game;
  const conscription = policyApi.sum(game, "conscription");

  // labor force follows population, minus anyone the army drafted
  for (const id of Object.keys(econ.states)) {
    const population = territoryApi.isActive(game) ? territoryApi.getPopulation(game, id) : 128e6;
    econ.states[id].laborForce = Math.round(population * 0.42 * (1 - conscription * 0.5));
  }

  runSupply(game, econ);

  // gdp: workers times productivity, a bit better with good roads, worse with shortages
  let gdp = 0;
  for (const id of Object.keys(econ.states)) {
    const local = econ.states[id];
    const infra = territoryApi.getTransport(game, id);
    let shortage = 0;
    for (const good of GOODS) shortage += local.shortage[good];
    shortage /= GOODS.length;
    const employed = local.laborForce * (1 - local.unemployment);
    local.output = Math.round(employed * econ.productivity * ((0.8 + 0.2 * infra) / 0.91) * (1 - shortage * 0.3));
    gdp += local.output;
  }
  econ.gdp = gdp;

  // the first week sets the import value scale so 1936 imports are about $2.4B
  if (econ.importValuePerUnit === 0) {
    const units = GOODS.reduce((sum, g) => sum + econ.imports[g], 0);
    econ.importValuePerUnit = units > 0 ? 2400 / units : 1;
  }

  econ.budget = computeBudget(game, econ);

  const national = nationalUnemployment(econ);
  econ.history.push({
    day: game.meta.day,
    unemployment: round(national),
    treasury: Math.round(econ.treasury),
    debt: Math.round(econ.debt),
    gdp: Math.round(gdp),
    deficit: Math.round(econ.budget.totalSpending - econ.budget.totalRevenue),
  });
  if (econ.history.length > 520) econ.history.shift();
}

export function nationalUnemployment(econ: EconomyState): number {
  let labor = 0;
  let jobless = 0;
  for (const local of Object.values(econ.states)) {
    labor += local.laborForce;
    jobless += local.laborForce * local.unemployment;
  }
  return labor > 0 ? jobless / labor : 0;
}

function round(value: number) {
  return Math.round(value * 100000) / 100000;
}
