import { describe, expect, it } from "vitest";
import { runDays } from "../src/core";
import { allModules } from "../src/modules/registry";
import { scriptedOrders, startGame } from "./helpers";

describe("module isolation", () => {
  for (const removed of allModules) {
    it(`runs with ${removed.id} turned off`, () => {
      const modules = allModules.filter((m) => m.id !== removed.id);
      const { game, registry } = startGame(7, modules);
      const end = runDays(game, registry, 120, scriptedOrders);
      expect(end.meta.day).toBe(120);
      expect(end.modules[removed.id]).toBeUndefined();
    });
  }

  it("runs with nothing but the core", () => {
    const { game, registry } = startGame(7, []);
    expect(runDays(game, registry, 30).meta.day).toBe(30);
  });
});
