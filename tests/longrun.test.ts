// a long game, playing every event with its first option, checking that
// nothing breaks: no crashes, no NaN, the world keeps moving

import { describe, expect, it } from "vitest";
import { runDays, step, type GameState } from "../src/core";
import { economyApi } from "../src/modules/economy";
import { eventsApi } from "../src/modules/events";
import { populationApi } from "../src/modules/population";
import { clockApi } from "../src/modules/clock";
import { startGame } from "./helpers";

function answerAll(game: GameState, registry: ReturnType<typeof startGame>["registry"]): GameState {
  let current = game;
  for (let guard = 0; guard < 20; guard++) {
    const pending = eventsApi.getPending(current)[0];
    if (!pending) break;
    const scene = eventsApi.getScene(pending.eventId);
    current = scene
      ? step(current, registry, [{ type: "events/auto_resolve", instanceId: pending.id }])
      : step(current, registry, [{ type: "events/choose", instanceId: pending.id, optionId: eventsApi.getDef(pending.eventId).options[0].id }]);
  }
  return current;
}

describe("long run", () => {
  it("plays six years without breaking", () => {
    const { game, registry } = startGame(2026);
    let current = game;
    for (let week = 0; week < 52 * 6; week++) current = answerAll(runDays(current, registry, 7), registry);
    expect(clockApi.getDate(current).year).toBeGreaterThanOrEqual(1941);
    for (const value of [economyApi.getNationalUnemployment(current), economyApi.getGdp(current), economyApi.getDebt(current), populationApi.getApproval(current), populationApi.getStability(current)]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(JSON.stringify(current)).not.toContain("null,null,null");
    expect(eventsApi.getHistory(current).length).toBeGreaterThan(30);
  }, 300000);
});
