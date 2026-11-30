import { describe, expect, it } from "vitest";
import { createRegistry, newGame, runDays, step, type Scenario } from "../../core";
import { clockApi, clockModule } from "./index";

const scenario: Scenario = { id: "test", name: "test", startDate: { year: 1936, month: 1, day: 1 }, data: {} };

describe("clock", () => {
  const registry = createRegistry([clockModule]);

  it("starts on the scenario date", () => {
    const game = newGame(registry, scenario, 1);
    expect(clockApi.getDate(game)).toEqual({ year: 1936, month: 1, day: 1 });
  });

  it("handles leap years (1936 is one)", () => {
    const game = runDays(newGame(registry, scenario, 1), registry, 59);
    expect(clockApi.getDate(game)).toEqual({ year: 1936, month: 2, day: 29 });
    const later = runDays(game, registry, 307);
    expect(clockApi.getDate(later)).toEqual({ year: 1937, month: 1, day: 1 });
  });

  it("announces new months", () => {
    // a tiny listener module that writes down every event it hears
    const heard: string[] = [];
    const listener = {
      id: "listener",
      dependsOn: [],
      initState: () => ({}),
      onEvent: (state: object, event: { type: string }) => {
        heard.push(event.type);
        return state;
      },
    };
    const withListener = createRegistry([clockModule, listener]);
    runDays(newGame(withListener, scenario, 1), withListener, 31);
    expect(heard).toContain("clock/new_month");
    expect(heard.filter((type) => type === "clock/new_month")).toHaveLength(1);
  });

  it("switches mode with an order", () => {
    const game = step(newGame(registry, scenario, 1), registry, [{ type: "clock/set_mode", mode: "dynamic" }]);
    expect(clockApi.getMode(game)).toBe("dynamic");
  });

  it("falls back when turned off", () => {
    const game = newGame(createRegistry([]), scenario, 1);
    expect(clockApi.getMode(game)).toBe("historical");
  });
});
