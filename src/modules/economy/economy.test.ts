import { describe, expect, it } from "vitest";
import { createRegistry, newGame, runDays } from "../../core";
import { buildScenario } from "../../scenarios";
import { policyModule } from "../policy";
import { territoryModule } from "../territory";
import { economyApi, economyModule } from "./index";

const registry = createRegistry([territoryModule, policyModule, economyModule]);
const start = () => newGame(registry, buildScenario("1936"), 5);

describe("economy", () => {
  it("starts near 1936 numbers", () => {
    const game = runDays(start(), registry, 7);
    const u = economyApi.getNationalUnemployment(game);
    expect(u).toBeGreaterThan(0.14);
    expect(u).toBeLessThan(0.2);
    const budget = economyApi.getBudget(game);
    expect(budget.totalRevenue).toBeGreaterThan(3000);
    expect(budget.totalRevenue).toBeLessThan(5500);
    expect(budget.totalSpending).toBeGreaterThan(budget.totalRevenue);
    expect(economyApi.getGdp(game)).toBeGreaterThan(70000);
  });

  it("slowly recovers over a year with no changes", () => {
    const early = economyApi.getNationalUnemployment(runDays(start(), registry, 14));
    const late = economyApi.getNationalUnemployment(runDays(start(), registry, 365));
    expect(late).toBeLessThan(early);
  });

  it("killing the wpa raises unemployment within weeks", () => {
    const base = runDays(start(), registry, 60);
    const cut = runDays(start(), registry, 60, (day) => (day === 0 ? [{ type: "policy/set_law", lawId: "public_works", level: "none" }] : []));
    expect(economyApi.getNationalUnemployment(cut)).toBeGreaterThan(economyApi.getNationalUnemployment(base) + 0.02);
    const why = economyApi.explainUnemployment(cut, "PA").modifiers.map((m) => m.source);
    expect(why).toContain("economy:slump");
  });

  it("the deficit adds to the debt", () => {
    const game = start();
    const later = runDays(game, registry, 365);
    expect(economyApi.getDebt(later)).toBeGreaterThan(economyApi.getDebt(game));
  });

  it("rubber is mostly imported", () => {
    const game = runDays(start(), registry, 8);
    expect(economyApi.getImports(game)!.rubber).toBeGreaterThan(economyApi.getNationalProduction(game)!.rubber);
  });
});
