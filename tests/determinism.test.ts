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
    // and the saved text is identical too
    expect(JSON.stringify(endA)).toBe(JSON.stringify(endB));
  });

  it("a different seed gives a different game", () => {
    const a = startGame(1);
    const b = startGame(2);
    expect(a.game.rng).not.toEqual(b.game.rng);
  });
});

describe("plain json state", () => {
  it("has no undefined values, functions or class instances anywhere", () => {
    const { game, registry } = startGame(77);
    const end = runDays(game, registry, 200, scriptedOrders);
    const bad: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (value === undefined) bad.push(path);
      else if (typeof value === "function") bad.push(path);
      else if (typeof value === "number" && !Number.isFinite(value)) bad.push(path);
      else if (value && typeof value === "object") {
        const proto = Object.getPrototypeOf(value);
        if (proto !== Object.prototype && proto !== Array.prototype) bad.push(path);
        for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`);
      }
    };
    walk(end, "game");
    expect(bad.slice(0, 10)).toEqual([]);
  });
});
