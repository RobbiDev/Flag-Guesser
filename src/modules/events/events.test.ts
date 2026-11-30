import { describe, expect, it } from "vitest";
import { newGame, runDays, step, type GameState } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { EVENTS, SCENES, eventsApi } from "./index";

const start = () => newGame(registry, buildScenario("1936"), 21);

// play every pending event with its first option (scenes: first choice each beat)
function answerAll(game: GameState): GameState {
  let current = game;
  for (let guard = 0; guard < 20; guard++) {
    const pending = eventsApi.getPending(current)[0];
    if (!pending) break;
    const scene = eventsApi.getScene(pending.eventId);
    current = scene
      ? step(current, registry, [{ type: "events/scene_choice", instanceId: pending.id, choiceIndex: 0 }])
      : step(current, registry, [{ type: "events/choose", instanceId: pending.id, optionId: eventsApi.getDef(pending.eventId).options[0].id }]);
  }
  return current;
}

describe("events", () => {
  it("has about 30 events and 5 scenes, every scene used by an event", () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(30);
    expect(SCENES).toHaveLength(5);
    for (const scene of SCENES) expect(EVENTS.some((e) => e.scene === scene.id)).toBe(true);
  });

  it("the butler decision fires on jan 6 with a why chain", () => {
    const game = runDays(start(), registry, 7);
    const all = [...eventsApi.getPending(game), ...eventsApi.getHistory(game)];
    const struck = all.find((e) => e.eventId === "law_struck");
    expect(struck).toBeDefined();
    expect(struck!.causes.length).toBeGreaterThanOrEqual(2);
    expect(struck!.vars.lawName).toBe("Farm Subsidies");
  });

  it("a year of play fires plenty of events, all with causes", () => {
    let game = start();
    for (let i = 0; i < 52; i++) game = answerAll(runDays(game, registry, 7));
    const history = eventsApi.getHistory(game);
    expect(history.length).toBeGreaterThan(10);
    for (const e of history) expect(e.causes.length).toBeGreaterThan(0);
  });

  it("a scene plays start to finish and picks an outcome", () => {
    let game = step(start(), registry, [{ type: "events/dev_fire", eventId: "sit_down_strike", stateId: "MI" }]);
    game = step(game, registry);
    const scene = eventsApi.getPending(game).find((e) => e.eventId === "sit_down_strike")!;
    expect(scene).toBeDefined();
    for (let i = 0; i < 6 && eventsApi.getPending(game).some((e) => e.id === scene.id); i++) {
      game = step(game, registry, [{ type: "events/scene_choice", instanceId: scene.id, choiceIndex: 0 }]);
    }
    const done = eventsApi.getHistory(game).find((e) => e.id === scene.id)!;
    expect(done.outcome).toBeDefined();
    expect(done.transcript!.length).toBeGreaterThanOrEqual(6);
  });
});
