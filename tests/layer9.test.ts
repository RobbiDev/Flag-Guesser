import { describe, expect, it } from "vitest";
import { newGame, runDays, step, type GameState } from "../src/core";
import { registry } from "../src/modules/registry";
import { buildScenario } from "../src/scenarios";
import { congressApi } from "../src/modules/congress";
import { policyApi, PRESETS } from "../src/modules/policy";
import { populationApi } from "../src/modules/population";
import { regimeApi } from "../src/modules/regime";
import { territoryApi } from "../src/modules/territory";
import { unrestApi } from "../src/modules/unrest";
import { economyApi } from "../src/modules/economy";

const start = () => newGame(registry, buildScenario("1936"), 71);

describe("layer 9: police, policy and control", () => {
  it("a no pets law goes through congress and has fallout", () => {
    const noPets = PRESETS.find((p) => p.id === "no_pets")!;
    let game = step(start(), registry, [{ type: "policy/propose_custom", input: noPets.input }]);
    game = step(game, registry);
    const bill = congressApi.getBills(game).find((b) => b.title === "The No Pets Act")!;
    expect(bill).toBeDefined();
    const before = populationApi.getGroupNational(game, "retirees").approval;
    game = step(game, registry, [{ type: "congress/dev_pass", billId: bill.id }]);
    game = runDays(game, registry, 60);
    expect(policyApi.getCustomPolicies(game).some((p) => p.name === "The No Pets Act" && p.active)).toBe(true);
    expect(populationApi.getGroupNational(game, "retirees").approval).toBeLessThan(before - 3);
    const why = populationApi.explainApproval(game, "NY", "retirees").modifiers.map((m) => m.label);
    expect(why).toContain("The No Pets Act");
  });

  it("merges two states, and the seats follow", () => {
    let game = start();
    const ri = territoryApi.getState(game, "RI")!;
    const ct = territoryApi.getState(game, "CT")!;
    game = step(game, registry, [{ type: "territory/redraw", request: { kind: "merge", stateId: "CT", other: "RI", name: "Connecticut and Rhode Island" } }]);
    game = step(game, registry);
    const merged = territoryApi.getState(game, "CT")!;
    expect(territoryApi.getState(game, "RI")).toBeUndefined();
    expect(merged.houseSeats).toBe(ri.houseSeats + ct.houseSeats);
    expect(merged.population).toBeGreaterThan(ct.population + ri.population - 10000);
    expect(congressApi.getMembers(game, "senate")).toHaveLength(94);
    expect(congressApi.getMembers(game, "house").filter((m) => m.stateId === "RI")).toHaveLength(0);
    expect(economyApi.getStateEconomy(game, "RI")).toBeUndefined();
    // the game keeps running
    expect(runDays(game, registry, 30).meta.day).toBe(32);
  });

  it("takes emergency powers and rules by decree", () => {
    let game = step(start(), registry, [{ type: "executive/dev_add_capital", amount: 100 }]);
    game = step(game, registry, [{ type: "regime/take_step", step: "emergency_powers" }]);
    expect(regimeApi.getType(game)).toBe("emergency rule");
    expect(regimeApi.canDecree(game)).toBe(true);
    game = step(game, registry, [{ type: "regime/decree_law", lawId: "minimum_wage", level: "high" }]);
    game = step(game, registry);
    expect(policyApi.getLevelId(game, "minimum_wage")).toBe("high");
  });

  it("puts a perimeter around a revolting city until it ends", () => {
    let game = step(start(), registry, [{ type: "unrest/dev_spark", stateId: "MI" }]);
    const revolt = unrestApi.getActive(game)[0];
    expect(revolt.place).toBe("Detroit");
    game = step(game, registry, [
      { type: "unrest/perimeter", revoltId: revolt.id, on: true },
      { type: "unrest/squeeze", revoltId: revolt.id, what: "food", on: true },
      { type: "unrest/squeeze", revoltId: revolt.id, what: "comms", on: true },
    ]);
    let current: GameState = game;
    for (let i = 0; i < 40 && unrestApi.getActive(current).length; i++) current = runDays(current, registry, 5);
    const done = unrestApi.getRevolts(current).find((r) => r.id === revolt.id)!;
    expect(done.ended).toBeDefined();
    expect(done.log.length).toBeGreaterThan(5);
  });
});
