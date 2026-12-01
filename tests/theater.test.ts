// the ground war on the province map

import { describe, expect, it } from "vitest";
import { runDays, step, type GameState } from "../src/core";
import { theaterApi } from "../src/modules/theater";
import { diplomacyApi } from "../src/modules/diplomacy";
import { militaryApi } from "../src/modules/military";
import { startGame } from "./helpers";

function province(game: GameState, name: string, owner: string) {
  const g = theaterApi.graph(game)!;
  return g.name.findIndex((n, i) => n === name && g.owner[i] === owner);
}

describe("theater", () => {
  it("has a province graph that joins the us to its neighbors", () => {
    const { game } = startGame(1);
    const g = theaterApi.graph(game)!;
    expect(g.count).toBeGreaterThan(5000);
    const chihuahua = province(game, "Chihuahua", "MEX");
    expect(g.nb[chihuahua].some((n) => g.state[n] === "TX")).toBe(true);
    const ontario = province(game, "Ontario", "CAN");
    expect(g.nb[ontario].some((n) => g.owner[n] === "USA")).toBe(true);
  });

  it("puts both armies on the map, takes ground in mexico, and moves the war score", () => {
    const start = startGame(5);
    const registry = start.registry;
    let game = start.game;
    game = step(game, registry, [{ type: "diplomacy/dev_war", attacker: "USA", defender: "MEX" }]);
    game = runDays(game, registry, 2);
    const theirs = theaterApi.getDivisions(game).filter((d) => d.owner === "MEX");
    expect(theirs.length).toBeGreaterThanOrEqual(2);
    // ours leave their bases and move up to the border by rail
    expect(theaterApi.getDivisions(game).filter((d) => d.owner === "USA" && d.path.length).length).toBeGreaterThan(5);
    for (let i = 0; i < 80 && theaterApi.getDivisions(game).some((d) => d.owner === "USA" && d.path.length); i++) game = runDays(game, registry, 1);
    const g = theaterApi.graph(game)!;
    const ours = theaterApi.getDivisions(game).filter((d) => d.owner === "USA");
    const onBorder = ours.filter((d) => g.nb[d.province].some((n) => g.owner[n] === "MEX"));
    expect(onBorder.length).toBeGreaterThanOrEqual(9);

    // send everyone at chihuahua
    const target = province(game, "Chihuahua", "MEX");
    const war = () => diplomacyApi.getWarsOf(game, "USA")[0];
    const scoreBefore = war().score;
    game = step(game, registry, [{ type: "theater/move", divisionIds: ours.map((d) => d.id), to: target }]);
    let fought = false;
    for (let i = 0; i < 60 && theaterApi.controller(game, target) !== "USA"; i++) {
      game = runDays(game, registry, 1);
      if (theaterApi.getBattles(game).length) fought = true;
    }
    expect(theaterApi.controller(game, target)).toBe("USA");
    expect(fought || theirs.every((d) => d.province !== target)).toBe(true);
    expect(war().score).toBeGreaterThan(scoreBefore);
    expect(militaryApi.getCasualties(game)).toBeGreaterThanOrEqual(0);
  });

  it("lands on japan only with the sea in hand, and gives it all back at peace", () => {
    const start = startGame(9);
    const registry = start.registry;
    let game = start.game;
    game = step(game, registry, [{ type: "diplomacy/dev_war", attacker: "USA", defender: "JPN" }]);
    for (let i = 0; i < 80 && (i < 2 || theaterApi.getDivisions(game).some((d) => d.owner === "USA" && d.path.length)); i++) game = runDays(game, registry, 1);
    const g = theaterApi.graph(game)!;
    const ours = theaterApi.getDivisions(game).filter((d) => d.owner === "USA");
    expect(ours.length).toBeGreaterThan(0);
    // no land border: they gather in the ports nearest japan
    for (const d of ours) expect(g.coastal[d.province]).toBe(1);
    const beach = province(game, "Kagoshima", "JPN");
    game = step(game, registry, [{ type: "theater/naval_invasion", divisionIds: ours.slice(0, 3).map((d) => d.id), to: beach }]);
    const sea = militaryApi.getNavalSuperiority(game, "JPN");
    const sailing = theaterApi.getDivisions(game).filter((d) => d.landing).length;
    expect(sailing > 0).toBe(sea >= 0.4);
    // peace: everyone goes home, the map is clean
    const war = diplomacyApi.getWarsOf(game, "USA")[0];
    game = step(game, registry, [{ type: "military/peace", warId: war.id, term: "white_peace" }]);
    game = runDays(game, registry, 3);
    if (!diplomacyApi.getWarsOf(game, "USA").length) {
      expect(theaterApi.getDivisions(game).every((d) => d.owner === "USA")).toBe(true);
      expect(Object.keys(theaterApi.getControlOverrides(game))).toHaveLength(0);
    }
  });

  it("has the army on the map from day one, and moves it in peacetime", () => {
    const start = startGame(7);
    const registry = start.registry;
    let game = start.game;
    const g = theaterApi.graph(game)!;
    const ours = theaterApi.getDivisions(game);
    expect(ours.length).toBe(12); // 9 infantry, 2 artillery, 1 armor in 1936
    expect(ours.every((d) => d.owner === "USA" && g.owner[d.province] === "USA")).toBe(true);
    // fort lewis to chicago by rail, at peace
    const mover = ours.find((d) => g.state[d.province] === "WA")!;
    const chicago = province(game, "Cook", "USA");
    game = step(game, registry, [{ type: "theater/move", divisionIds: [mover.id], to: chicago }]);
    expect(theaterApi.getDivisions(game).find((d) => d.id === mover.id)!.path.length).toBeGreaterThan(3);
    game = runDays(game, registry, 40);
    expect(theaterApi.getDivisions(game).find((d) => d.id === mover.id)!.province).toBe(chicago);
  });

  it("plays a war the same way twice", () => {
    const play = () => {
      const start = startGame(21);
      const registry = start.registry;
      let game = start.game;
      game = step(game, registry, [{ type: "diplomacy/dev_war", attacker: "USA", defender: "MEX" }]);
      game = runDays(game, registry, 3);
      const ids = theaterApi.getDivisions(game).filter((d) => d.owner === "USA").map((d) => d.id);
      game = step(game, registry, [{ type: "theater/move", divisionIds: ids, to: province(game, "Sonora", "MEX") }]);
      return JSON.stringify(runDays(game, registry, 40).modules.theater);
    };
    expect(play()).toBe(play());
  });
});
