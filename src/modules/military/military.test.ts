import { describe, expect, it } from "vitest";
import { newGame, runDays, step, type GameState } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { diplomacyApi } from "../diplomacy";
import { eventsApi } from "../events";
import { militaryApi } from "./index";

const start = () => newGame(registry, buildScenario("1936"), 41);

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

describe("military", () => {
  it("starts with the 1936 forces at real bases", () => {
    const game = start();
    expect(militaryApi.getUnits(game).filter((u) => u.type === "battleships")).toHaveLength(15);
    expect(militaryApi.getBases(game).some((b) => b.name === "Pearl Harbor")).toBe(true);
  });

  it("builds a unit from the production queue", () => {
    let game = step(start(), registry, [{ type: "military/queue_unit", unitType: "infantry" }]);
    const before = militaryApi.getUnits(game).filter((u) => u.type === "infantry").length;
    game = runDays(game, registry, 100);
    expect(militaryApi.getUnits(game).filter((u) => u.type === "infantry").length).toBe(before + 1);
  });

  it("closing a base angers that state's senators", () => {
    const game = start();
    const after = step(game, registry, [{ type: "military/close_base", baseId: "fort_bragg" }]);
    const loyalty = (g: GameState) => (g.modules.congress as { members: Record<string, { stateId: string; chamber: string; loyalty: number }> });
    const senators = (g: GameState) => Object.values(loyalty(g).members).filter((m) => m.stateId === "NC" && m.chamber === "senate").map((m) => m.loyalty);
    const settled = step(after, registry);
    expect(senators(settled).reduce((a, b) => a + b, 0)).toBeLessThan(senators(game).reduce((a, b) => a + b, 0));
  });

  it("fights a small war with mexico from mobilizing to a peace deal", () => {
    let game = start();
    game = step(game, registry, [
      { type: "diplomacy/declare_war", target: "MEX" },
      { type: "military/dev_add_units", unitType: "infantry", count: 6 },
      { type: "military/dev_add_units", unitType: "armor", count: 2 },
      { type: "military/create_army", name: "Southern Army" },
    ]);
    game = answerAll(game);
    const war = diplomacyApi.getWarsOf(game, "USA")[0];
    expect(war).toBeDefined();
    const army = militaryApi.getArmies(game)[0];
    const land = militaryApi.getUnits(game).filter((u) => ["infantry", "armor", "artillery"].includes(u.type)).slice(0, 12);
    const fighters = militaryApi.getUnits(game).filter((u) => u.type === "fighters").slice(0, 2);
    game = step(game, registry, [
      ...[...land, ...fighters].map((u) => ({ type: "military/assign_unit", unitId: u.id, armyId: army.id })),
      { type: "military/set_general", armyId: army.id, generalId: militaryApi.getGenerals(game)[1].id },
      { type: "military/open_front", armyId: army.id, warId: war.id, enemy: "MEX", stance: "push" },
    ]);
    expect(militaryApi.getFronts(game)).toHaveLength(1);
    for (let week = 0; week < 60 && militaryApi.ourScore(game, war.id) < 40; week++) game = answerAll(runDays(game, registry, 7));
    expect(militaryApi.ourScore(game, war.id)).toBeGreaterThanOrEqual(40);
    expect(militaryApi.getCasualties(game)).toBeGreaterThan(0);
    game = step(game, registry, [{ type: "military/peace", warId: war.id, term: "reparations" }]);
    game = step(game, registry);
    expect(diplomacyApi.getWarsOf(game, "USA")).toHaveLength(0);
    expect(militaryApi.getFronts(game)).toHaveLength(0);
  });
});
