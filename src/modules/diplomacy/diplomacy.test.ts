import { describe, expect, it } from "vitest";
import { newGame, runDays, step, type GameState } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { eventsApi } from "../events";
import { diplomacyApi } from "./index";

const start = () => newGame(registry, buildScenario("1936"), 31);

function answerAll(game: GameState): GameState {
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

describe("diplomacy", () => {
  it("every country on the map exists, with a leader and an opinion of us", () => {
    const game = start();
    const countries = diplomacyApi.getCountries(game);
    expect(countries.length).toBeGreaterThanOrEqual(70);
    for (const c of countries) expect(c.leader.name.length).toBeGreaterThan(2);
    expect(diplomacyApi.getAssembly(game).name).toBe("League of Nations");
  });

  it("can make a trade deal with the uk", () => {
    let game = start();
    for (let i = 0; i < 6 && !diplomacyApi.hasTreaty(game, "USA", "GBR", "trade_agreement"); i++) {
      game = step(game, registry, [{ type: "diplomacy/dev_influence", amount: 20 }, { type: "diplomacy/action", action: "trade_agreement", target: "GBR" }]);
      game = runDays(game, registry, 181);
    }
    expect(diplomacyApi.hasTreaty(game, "USA", "GBR", "trade_agreement")).toBe(true);
  });

  it("sanctioning japan hurts its economy and its opinion of us", () => {
    const game = start();
    const before = diplomacyApi.getCountry(game, "JPN")!.gdp;
    const opinion = diplomacyApi.getOpinionOfUs(game, "JPN");
    const after = step(game, registry, [{ type: "diplomacy/action", action: "sanctions", target: "JPN" }]);
    expect(diplomacyApi.getCountry(after, "JPN")!.gdp).toBeLessThan(before);
    expect(diplomacyApi.getOpinionOfUs(after, "JPN")).toBeLessThan(opinion);
    expect(diplomacyApi.getRelation(after, "JPN")!.sanctions).toBe(1);
  });

  it("germany pushes europe toward war on its own", () => {
    let game = start();
    for (let i = 0; i < 52 * 4; i++) game = answerAll(runDays(game, registry, 7));
    expect(diplomacyApi.getController(game, "AUS")).toBe("GER");
    expect(diplomacyApi.getTension(game)).toBeGreaterThan(50);
    const germanWars = [...diplomacyApi.getWars(game), ...diplomacyApi.getPastWars(game)].filter((w) => w.attackers.includes("GER"));
    expect(germanWars.length).toBeGreaterThan(0);
  });
});
