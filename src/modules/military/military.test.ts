import { describe, expect, it } from "vitest";
import { newGame, runDays, step, type GameState } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { diplomacyApi } from "../diplomacy";
import { eventsApi } from "../events";
import { militaryApi } from "./index";
import { theaterApi } from "../theater";
import { tilesApi } from "../tiles";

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

  it("invades hands off, then writes a one sided peace", () => {
    let game = start();
    game = step(game, registry, [
      { type: "diplomacy/declare_war", target: "MEX" },
      { type: "military/dev_add_units", unitType: "armor", count: 8 },
      { type: "military/dev_add_units", unitType: "infantry", count: 8 },
    ]);
    game = answerAll(game);
    const war = diplomacyApi.getWarsOf(game, "USA")[0];
    expect(theaterApi.isActive(game)).toBe(true);
    game = step(game, registry, [{ type: "theater/invade", enemy: "MEX" }]);
    const ours = theaterApi.getDivisions(game).filter((d) => d.owner === "USA");
    expect(ours.every((d) => d.front === "MEX" && d.stance === "advance")).toBe(true);
    // the generals run it: ground changes hands with no more orders
    for (let week = 0; week < 30 && !Object.values(theaterApi.getControlOverrides(game)).includes("USA"); week++) game = answerAll(runDays(game, registry, 7));
    expect(Object.values(theaterApi.getControlOverrides(game))).toContain("USA");
    // a stance change by hand: fortify digs in and stays put
    const one = theaterApi.getDivisions(game).find((d) => d.owner === "USA")!;
    game = step(game, registry, [{ type: "theater/stance", divisionIds: [one.id], stance: "fortify" }]);
    expect(theaterApi.getDivisions(game).find((d) => d.id === one.id)?.stance).toBe("fortify");
    // keep fighting hands off until they're beaten, then keep the land and march through whenever we like
    for (let week = 0; week < 60 && militaryApi.ourScore(game, war.id) < 40; week++) game = answerAll(runDays(game, registry, 7));
    const score = militaryApi.ourScore(game, war.id);
    expect(score).toBeGreaterThanOrEqual(40);
    game = step(game, registry, [{ type: "military/peace", warId: war.id, demands: ["keep_land", "access"] }]);
    game = step(game, registry);
    expect(diplomacyApi.getWarsOf(game, "USA")).toHaveLength(0);
    expect(Object.values(theaterApi.getCeded(game))).toContain("USA");
    expect(diplomacyApi.hasTreaty(game, "USA", "MEX", "military_access")).toBe(true);
    expect(theaterApi.getDivisions(game).filter((d) => d.owner === "USA").some((d) => d.stance === "advance")).toBe(false);
  });

  it("a beaten enemy surrenders and waits for our terms instead of the war ending by itself", () => {
    let game = start();
    game = step(game, registry, [{ type: "diplomacy/declare_war", target: "MEX" }]);
    game = answerAll(game);
    const id = diplomacyApi.getWarsOf(game, "USA")[0].id;
    // they're beaten: the score maxes out
    game = structuredClone(game);
    (game.modules.diplomacy as { wars: Array<{ id: string; score: number }> }).wars.find((w) => w.id === id)!.score = 100;
    game = answerAll(runDays(game, registry, 14));
    const war = diplomacyApi.getWarsOf(game, "USA").find((w) => w.id === id);
    expect(war?.capitulated).toBe(true);
    expect(theaterApi.getDivisions(game).some((d) => d.owner === "MEX")).toBe(false);
    game = answerAll(runDays(game, registry, 30));
    expect(diplomacyApi.getWarsOf(game, "USA").some((w) => w.id === id)).toBe(true);
    game = step(game, registry, [{ type: "military/peace", warId: id, demands: ["puppet"] }]);
    game = step(game, registry);
    expect(diplomacyApi.getWarsOf(game, "USA")).toHaveLength(0);
    expect(diplomacyApi.hasTreaty(game, "USA", "MEX", "puppet")).toBe(true);
  });

  it("draws the peace on the map: some provinces ours, one a military zone, the rest a puppet", () => {
    let game = start();
    game = step(game, registry, [{ type: "diplomacy/declare_war", target: "MEX" }]);
    game = answerAll(game);
    const id = diplomacyApi.getWarsOf(game, "USA")[0].id;
    game = structuredClone(game);
    (game.modules.diplomacy as { wars: Array<{ id: string; score: number }> }).wars.find((w) => w.id === id)!.score = 100;
    const mex = [...(theaterApi.graph(game)!.byOwner.get("MEX") ?? [])].sort((a, b) => theaterApi.provinceCost(game, a) - theaterApi.provinceCost(game, b));
    const take = mex.slice(0, 2), zones = [mex[2]];
    // too much: everything piece by piece costs more than the score
    expect(theaterApi.peaceDeal(game, { warId: id, take: mex })!.cost).toBeGreaterThan(100);
    const deal = theaterApi.peaceDeal(game, { warId: id, take, zones, demands: ["puppet"] })!;
    expect(deal.cost).toBeLessThanOrEqual(100);
    game = step(game, registry, [{ type: "theater/peace", warId: id, take, zones, demands: ["puppet"] }]);
    game = step(game, registry);
    expect(diplomacyApi.getWarsOf(game, "USA")).toHaveLength(0);
    expect(Object.keys(theaterApi.getCeded(game)).map(Number).sort()).toEqual([...take].sort());
    expect(Object.keys(theaterApi.getZones(game)).map(Number)).toEqual(zones);
    expect(diplomacyApi.hasTreaty(game, "USA", "MEX", "puppet")).toBe(true);
    // and it can be built on: anything on land we took, only military in a zone or on the puppet's land
    const rest = mex.find((p) => !take.includes(p) && !zones.includes(p))!;
    expect(tilesApi.ground(game, take[0])).toBe("ours");
    expect(tilesApi.ground(game, zones[0])).toBe("zone");
    expect(tilesApi.ground(game, rest)).toBe("puppet");
    expect(tilesApi.whyNot(game, zones[0], "military")).toBe("");
    expect(tilesApi.whyNot(game, zones[0], "suburb")).toMatch(/Only military/);
    expect(tilesApi.whyNot(game, rest, "hospital")).toMatch(/Only military/);
    game = step(game, registry, [{ type: "tiles/build", county: zones[0], kind: "military" }]);
    expect(tilesApi.getTile(game, zones[0])?.items.map((b) => b.kind)).toEqual(["military"]);
  });
});
