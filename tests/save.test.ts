import { describe, expect, it } from "vitest";
import { deserializeGame, runDays, serializeGame, step } from "../src/core";
import { scriptedOrders, startGame } from "./helpers";

describe("save and load", () => {
  it("round trips exactly and keeps playing the same way", () => {
    const { game, registry } = startGame(99);
    const mid = runDays(game, registry, 100, scriptedOrders);
    const loaded = deserializeGame(serializeGame(mid, "test")).game;
    expect(loaded).toEqual(mid);
    expect(step(loaded, registry)).toEqual(step(mid, registry));
  });

  it("rejects junk", () => {
    expect(() => deserializeGame("{}")).toThrow();
    expect(() => deserializeGame("not json")).toThrow();
  });
});
