import { describe, expect, it } from "vitest";
import { createRegistry, newGame, runDays, step } from "../../core";
import { buildScenario } from "../../scenarios";
import { territoryApi, territoryModule } from "./index";

describe("territory", () => {
  const registry = createRegistry([territoryModule]);
  const game = newGame(registry, buildScenario("1936"), 1);

  it("has 48 states and 2 territories with 435 house seats and 96 senators", () => {
    const states = territoryApi.getStates(game);
    expect(states.filter((s) => s.kind === "state")).toHaveLength(48);
    expect(states.filter((s) => s.kind === "territory")).toHaveLength(2);
    expect(states.reduce((sum, s) => sum + s.houseSeats, 0)).toBe(435);
    expect(states.reduce((sum, s) => sum + s.senateSeats, 0)).toBe(96);
  });

  it("starts near 128 million people and grows", () => {
    const start = territoryApi.getPopulation(game);
    expect(start).toBeGreaterThan(124e6);
    expect(start).toBeLessThan(132e6);
    expect(territoryApi.getPopulation(runDays(game, registry, 365))).toBeGreaterThan(start);
  });

  it("knows its neighbors", () => {
    expect(territoryApi.getNeighbors(game, "PA")).toContain("OH");
  });

  it("can rename a state", () => {
    const next = step(game, registry, [{ type: "territory/redraw", request: { kind: "rename", stateId: "PA", name: "Keystone" } }]);
    expect(territoryApi.getStateName(next, "PA")).toBe("Keystone");
  });
});
