// the economic formulas. all pure: same inputs, same answer. the tick uses
// them to move numbers, the api uses them to explain those numbers.

import type { GameState, Modifier } from "../../core";
import { policyApi } from "../policy";
import { territoryApi } from "../territory";
import { GOODS, REVENUE_LABELS, SPENDING_LABELS } from "./data/goods";
import type { BudgetSnapshot, EconomyState } from "./state";

const DIFFICULTY_SLUMP = { easy: -0.025, normal: 0, hard: 0.025 };

function activeTemp(econ: EconomyState, day: number, target: string, stateId?: string) {
  return econ.tempModifiers.filter(
    (m) => m.target === target && m.untilDay >= day && (m.stateId === undefined || m.stateId === stateId),
  );
}

// where a state's unemployment is heading, and every reason why
export function unemploymentTarget(game: GameState, econ: EconomyState, stateId: string): { value: number; modifiers: Modifier[] } {
  const usState = territoryApi.getState(game, stateId);
  const urban = usState?.urban ?? 0.56;
  const modifiers: Modifier[] = [];

  modifiers.push({ value: 0.035 + urban * 0.02, source: "base:structural", label: "Normal job churn" });

  // the depression hits factory towns harder than farm counties
  const exposure = 0.55 + urban * 0.8;
  const slump = (econ.slump + DIFFICULTY_SLUMP[econ.difficulty]) * exposure;
  modifiers.push({ value: slump, source: "economy:slump", label: "The Depression" });

  // deficit spending puts money in pockets
  const deficit = econ.budget.totalSpending - econ.budget.totalRevenue;
  if (econ.gdp > 0 && deficit !== 0) {
    modifiers.push({ value: -(deficit / econ.gdp) * 0.6, source: "economy:fiscal", label: deficit > 0 ? "Federal deficit spending" : "Federal surplus" });
  }

  // corporate taxes above 15% cool hiring a little
  const corporate = (econ.corporateTaxRate - 0.15) * 0.08;
  if (corporate !== 0) modifiers.push({ value: corporate, source: "tax:corporate", label: "Corporate tax rate" });

  modifiers.push(...policyApi.getEffects(game, "unemployment", { region: usState?.region, stateId }));

  // missing goods idle factories
  const local = econ.states[stateId];
  if (local) {
    let shortage = 0;
    for (const good of GOODS) shortage += local.shortage[good];
    if (shortage > 0.01) modifiers.push({ value: (shortage / GOODS.length) * 0.15, source: "economy:shortage", label: "Shortages of goods" });
  }

  for (const temp of activeTemp(econ, game.meta.day, "unemployment", stateId)) {
    modifiers.push({ value: temp.value, source: temp.source, label: temp.label });
  }

  const value = Math.max(0.015, Math.min(0.6, modifiers.reduce((sum, m) => sum + m.value, 0)));
  return { value, modifiers };
}

// yearly productivity growth
export function growthRate(game: GameState, econ: EconomyState): { value: number; modifiers: Modifier[] } {
  const modifiers: Modifier[] = [{ value: 0.015, source: "base:growth", label: "Steady progress" }];
  modifiers.push(...policyApi.getEffects(game, "growth"));
  for (const temp of activeTemp(econ, game.meta.day, "growth")) modifiers.push({ value: temp.value, source: temp.source, label: temp.label });
  return { value: modifiers.reduce((sum, m) => sum + m.value, 0), modifiers };
}

export function foodPrice(game: GameState, econ: EconomyState): { value: number; modifiers: Modifier[] } {
  const modifiers: Modifier[] = [{ value: econ.prices.food, source: "market:food", label: "Food supply and demand" }];
  modifiers.push(...policyApi.getEffects(game, "food_price"));
  for (const temp of activeTemp(econ, game.meta.day, "food_price")) modifiers.push({ value: temp.value, source: temp.source, label: temp.label });
  return { value: Math.max(0.4, modifiers.reduce((sum, m) => sum + m.value, 0)), modifiers };
}

export function incomeTaxRate(game: GameState): number {
  // the law sets an effective rate; if policy is off, use 1936's
  return policyApi.isActive(game) ? policyApi.sum(game, "income_tax_rate") : 0.08;
}

export function tariffRate(game: GameState): number {
  return policyApi.isActive(game) ? policyApi.sum(game, "tariff_rate") : 0.16;
}

// yearly revenue and spending, line by line
export function computeBudget(game: GameState, econ: EconomyState): BudgetSnapshot {
  const revenue: Record<string, number> = {};
  const spending: Record<string, number> = {};
  const importValue = GOODS.reduce((sum, g) => sum + econ.imports[g], 0) * econ.importValuePerUnit;

  revenue.income_tax = econ.gdp * incomeTaxRate(game) * 0.1;
  revenue.corporate_tax = econ.gdp * 0.06 * econ.corporateTaxRate;
  revenue.tariffs = importValue * tariffRate(game);
  revenue.excise = 1150 * (econ.gdp / 83000);
  for (const [line, mods] of Object.entries(policyApi.getBudgetLines(game, "revenue"))) {
    revenue[line] = (revenue[line] ?? 0) + mods.reduce((sum, m) => sum + m.value, 0) * (econ.gdp / 83000);
  }

  for (const [line, value] of Object.entries(econ.baseSpending)) spending[line] = value;
  for (const [line, mods] of Object.entries(policyApi.getBudgetLines(game, "spending"))) {
    spending[line] = (spending[line] ?? 0) + mods.reduce((sum, m) => sum + m.value, 0);
  }
  for (const [line, item] of Object.entries(econ.externalSpending)) spending[line] = (spending[line] ?? 0) + item.value;
  spending.debt_interest = econ.debt * 0.025;

  for (const map of [revenue, spending]) for (const key of Object.keys(map)) map[key] = Math.max(0, Math.round(map[key] * 10) / 10);
  const totalRevenue = Object.values(revenue).reduce((a, b) => a + b, 0);
  const totalSpending = Object.values(spending).reduce((a, b) => a + b, 0);
  return { revenue, spending, totalRevenue, totalSpending };
}

export function lineLabel(line: string, econ?: EconomyState): string {
  return SPENDING_LABELS[line] ?? REVENUE_LABELS[line] ?? econ?.externalSpending[line]?.label ?? line.replace(/_/g, " ");
}
