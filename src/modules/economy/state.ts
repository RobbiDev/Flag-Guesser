// the economy's slice: per-state jobs and production, prices, and the federal budget

import type { InitContext } from "../../core";
import { z } from "zod";
import { BASE_SPENDING, GOODS, GOOD_INFO, type Good } from "./data/goods";

export type Difficulty = "easy" | "normal" | "hard";
export type GoodMap = Record<Good, number>;

export interface StateEconomy {
  laborForce: number;
  unemployment: number; // 0 to 1
  capacity: GoodMap; // units per year at full employment
  production: GoodMap;
  shortage: GoodMap; // 0 to 1, share of local demand nobody could supply
  output: number; // millions of dollars per year
}

// a temporary push on a number, from an event, a disaster, a strike...
export interface TempModifier {
  target: "unemployment" | "growth" | "slump" | "capacity" | "food_price";
  stateId?: string;
  good?: Good;
  value: number;
  source: string;
  label: string;
  untilDay: number;
}

export interface BudgetSnapshot {
  revenue: Record<string, number>; // yearly rates
  spending: Record<string, number>;
  totalRevenue: number;
  totalSpending: number;
}

export interface EconomyState {
  difficulty: Difficulty;
  corporateTaxRate: number;
  treasury: number; // cash on hand, millions
  debt: number; // millions
  slump: number; // how deep the depression still is (added to unemployment)
  productivity: number; // millions of dollars per worker per year
  gdp: number; // millions per year
  states: Record<string, StateEconomy>;
  prices: GoodMap;
  imports: GoodMap;
  perCapitaDemand: GoodMap;
  extraDemand: GoodMap; // e.g. arms the military wants
  importAvailability: number; // 0 to 1, lowered by embargoes and war at sea
  importValuePerUnit: number;
  baseSpending: Record<string, number>;
  externalSpending: Record<string, { value: number; label: string }>;
  budget: BudgetSnapshot;
  tempModifiers: TempModifier[];
  history: Array<{ day: number; unemployment: number; treasury: number; debt: number; gdp: number; deficit: number }>;
  bondIssues: number;
}

export const economyScenarioSchema = z.object({
  treasury: z.number(),
  debt: z.number(),
  gdp: z.number(),
  slump: z.number(),
  unemployment: z.number(),
  corporateTaxRate: z.number(),
  importValue: z.number(),
});

export function emptyGoods(value = 0): GoodMap {
  return Object.fromEntries(GOODS.map((g) => [g, value])) as GoodMap;
}

// set up from the territory module's states. if territory is off we make one
// pretend "nation" state so the economy still runs.
export function initEconomyState(
  { scenario }: InitContext,
  states: Array<{ id: string; population: number; urban: number; specialties: Record<string, number> }>,
): EconomyState {
  const data = economyScenarioSchema.parse(scenario.data.economy ?? {
    treasury: 2000, debt: 34000, gdp: 83000, slump: 0.19, unemployment: 0.169, corporateTaxRate: 0.15, importValue: 2400,
  });
  const list = states.length ? states : [{ id: "US", population: 128e6, urban: 0.56, specialties: { food: 1 } }];
  const result: Record<string, StateEconomy> = {};
  const totalPopulation = list.reduce((sum, s) => sum + s.population, 0);
  const avgUrban = list.reduce((sum, s) => sum + s.urban * s.population, 0) / totalPopulation;

  for (const s of list) {
    const laborForce = Math.round(s.population * 0.42);
    const capacity = emptyGoods();
    for (const good of GOODS) {
      let weight = s.specialties[good] ?? 0;
      // everyone farms a little and makes a few consumer goods
      if (good === "food") weight += (1 - s.urban) * 1.2;
      if (good === "consumer_goods") weight += s.urban * 0.5;
      capacity[good] = round((weight * laborForce) / 1e6);
    }
    // industrial states start a bit worse off, farm states a bit better (they got hit in 1930 to 1933 instead)
    const unemployment = data.unemployment + (s.urban - avgUrban) * 0.12;
    result[s.id] = {
      laborForce,
      unemployment: round(unemployment),
      capacity,
      production: { ...capacity },
      shortage: emptyGoods(),
      output: 0,
    };
  }

  // demand is set so the country makes about "selfSufficiency" of what it needs
  const perCapitaDemand = emptyGoods();
  for (const good of GOODS) {
    const total = Object.values(result).reduce((sum, e) => sum + e.capacity[good] * (1 - data.unemployment), 0);
    perCapitaDemand[good] = total / GOOD_INFO[good].selfSufficiency / totalPopulation;
  }

  const employed = Object.values(result).reduce((sum, e) => sum + e.laborForce * (1 - e.unemployment), 0);
  const productivity = data.gdp / employed;
  for (const e of Object.values(result)) e.output = Math.round(e.laborForce * (1 - e.unemployment) * productivity);
  return {
    difficulty: "normal",
    corporateTaxRate: data.corporateTaxRate,
    treasury: data.treasury,
    debt: data.debt,
    slump: data.slump,
    productivity,
    gdp: data.gdp,
    states: result,
    prices: emptyGoods(1),
    imports: emptyGoods(),
    perCapitaDemand,
    extraDemand: emptyGoods(),
    importAvailability: 1,
    importValuePerUnit: 0, // worked out on the first weekly trade pass
    baseSpending: { ...BASE_SPENDING },
    externalSpending: {},
    budget: { revenue: {}, spending: {}, totalRevenue: 0, totalSpending: 0 },
    tempModifiers: [],
    history: [],
    bondIssues: 0,
  };
}

function round(value: number) {
  return Math.round(value * 10000) / 10000;
}
