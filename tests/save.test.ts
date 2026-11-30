import { describe, expect, it } from "vitest";
import { deserializeGame, runDays, serializeGame } from "../src/core";
import { scriptedOrders, startGame } from "./helpers";

describe("save and load", () => {
  it("round trips exactly and keeps playing the same way", () => {
    const { game, registry } = startGame(99);
    const mid = runDays(game, registry, 100, scriptedOrders);
    const loaded = deserializeGame(serializeGame(mid, "test")).game;
    // compare as saved text (json can't tell -0 from 0, and doesn't need to)
    expect(JSON.stringify(loaded)).toBe(JSON.stringify(mid));
    expect(JSON.stringify(runDays(loaded, registry, 30, scriptedOrders))).toBe(JSON.stringify(runDays(mid, registry, 30, scriptedOrders)));
  });

  it("rejects junk", () => {
    expect(() => deserializeGame("{}")).toThrow();
    expect(() => deserializeGame("not json")).toThrow();
  });
});
