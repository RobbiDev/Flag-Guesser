// the presidential visit from a state's field card: costs capital, lifts approval there, has a cooldown

import { describe, expect, it } from "vitest";
import { runDays, step } from "../src/core";
import { executiveApi } from "../src/modules/executive";
import { populationApi } from "../src/modules/population";
import { startGame } from "./helpers";

describe("presidential visit", () => {
  it("spends capital, raises approval in the state, and can't be repeated right away", () => {
    const { game, registry } = startGame(11);
    const before = executiveApi.getCapital(game);
    const visited = runDays(step(game, registry, [{ type: "executive/visit", stateId: "OH" }]), registry, 30);
    const control = runDays(step(game, registry, []), registry, 30);
    expect(executiveApi.lastVisit(visited, "OH")).toBe(0);
    expect(executiveApi.getCapital(step(game, registry, [{ type: "executive/visit", stateId: "OH" }]))).toBeLessThan(before);
    expect(populationApi.getStateMood(visited, "OH")).toBeGreaterThan(populationApi.getStateMood(control, "OH"));
    const again = step(visited, registry, [{ type: "executive/visit", stateId: "OH" }]);
    expect(executiveApi.lastVisit(again, "OH")).toBe(0);
  });
});
