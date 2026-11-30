import { describe, expect, it } from "vitest";
import { newGame, runDays } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { clockApi } from "../clock";
import { electionsApi } from "./index";
import { electionDay } from "./model";

describe("elections", () => {
  it("knows election day", () => {
    expect(electionDay(1936)).toEqual({ year: 1936, month: 11, day: 3 });
    expect(electionDay(1940)).toEqual({ year: 1940, month: 11, day: 5 });
    expect(electionDay(1938)).toEqual({ year: 1938, month: 11, day: 8 });
  });

  it("holds the 1936 election on nov 3 with 531 electoral votes", () => {
    const game = runDays(newGame(registry, buildScenario("1936"), 4), registry, 309);
    expect(clockApi.getDate(game)).toEqual({ year: 1936, month: 11, day: 5 });
    const result = electionsApi.getLastResult(game);
    expect(result?.year).toBe(1936);
    expect(result!.incumbentEV + result!.challengerEV).toBe(531);
    expect(result?.houseAfter).toBeDefined();
    expect(electionsApi.getNextElection(game)?.year).toBe(1938);
  });
});
