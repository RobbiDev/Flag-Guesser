import { describe, expect, it } from "vitest";
import { createRegistry, newGame, runDays } from "../../core";
import { buildScenario } from "../../scenarios";
import { economyModule } from "../economy";
import { policyModule } from "../policy";
import { territoryModule } from "../territory";
import { populationApi, populationModule } from "./index";

const registry = createRegistry([territoryModule, policyModule, economyModule, populationModule]);
const start = () => newGame(registry, buildScenario("1936"), 3);

describe("population", () => {
  it("fdr starts popular but not untouchable", () => {
    const approval = populationApi.getApproval(start());
    expect(approval).toBeGreaterThan(48);
    expect(approval).toBeLessThan(66);
  });

  it("business owners like fdr less than industrial workers", () => {
    const game = start();
    expect(populationApi.getGroupNational(game, "business_owners").approval).toBeLessThan(
      populationApi.getGroupNational(game, "industrial_workers").approval,
    );
  });

  it("a very high income tax angers business owners within weeks, and the why names the law", () => {
    const base = runDays(start(), registry, 45);
    const taxed = runDays(start(), registry, 45, (d) => (d === 0 ? [{ type: "policy/set_law", lawId: "income_tax", level: "very_high" }] : []));
    const before = populationApi.getGroupNational(base, "business_owners").approval;
    const after = populationApi.getGroupNational(taxed, "business_owners").approval;
    expect(after).toBeLessThan(before - 8);
    const why = populationApi.explainApproval(taxed, "NY", "business_owners").modifiers.map((m) => m.source);
    expect(why).toContain("law:income_tax");
  });

  it("killing relief radicalizes the unemployed", () => {
    const base = runDays(start(), registry, 120);
    const cut = runDays(start(), registry, 120, (d) => (d === 0 ? [{ type: "policy/set_law", lawId: "public_works", level: "none" }] : []));
    expect(populationApi.getGroupNational(cut, "unemployed").radicalism).toBeGreaterThan(populationApi.getGroupNational(base, "unemployed").radicalism);
  });
});
