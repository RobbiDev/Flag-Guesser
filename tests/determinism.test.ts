import { describe, expect, it } from "vitest";
import { runDays } from "../src/core";
import { scriptedOrders, startGame } from "./helpers";

describe("determinism", () => {
  it("same seed + same orders for 365 days = identical state", () => {
    const a = startGame(1234);
    const b = startGame(1234);
    const endA = runDays(a.game, a.registry, 365, scriptedOrders);
    const endB = runDays(b.game, b.registry, 365, scriptedOrders);
    expect(endA.meta.day).toBe(365);
    expect(endA).toEqual(endB);
    // and a json round trip doesn't change anything (saves are exact)
    expect(JSON.parse(JSON.stringify(endA))).toEqual(endA);
  });

  it("a different seed gives a different game", () => {
    const a = startGame(1);
    const b = startGame(2);
    expect(a.game.rng).not.toEqual(b.game.rng);
  });
});
