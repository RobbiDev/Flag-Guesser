// theater: the ground war on the province map. when the us goes to war, both armies take the
// field as divisions on real provinces (us counties, foreign states and provinces). they march,
// fight for ground, cross the sea to land on hostile shores, and every province taken moves the
// war score. the war department still builds the units and the diplomats still make the peace.

import { readSlice, type GameModule, type GameState } from "../../core";
import { graphOf, registerGraph, distanceKm } from "./graph";
import { DIVISION_STATS, TERRAIN_NAME, atWar, battleOdds, controllerOf, enemiesOfUs, friendsOfUs, frontier, landPath, provinceCost, strengthOf, zoneCost } from "./model";
import { handleTheaterOrder, peaceDeal, seaCrossing } from "./orders";
import type { Demand } from "../military";
import { initTheaterState, type Division, type TheaterState } from "./state";
import { placeOurUnits, tickTheater } from "./tick";

function slice(game: GameState) {
  return readSlice<TheaterState>(game, "theater");
}

export const theaterModule: GameModule<TheaterState> = {
  id: "theater",
  dependsOn: ["diplomacy", "military"],
  initState: ({ scenario, game }) => {
    const g = registerGraph(scenario);
    const state = initTheaterState();
    // the army is on the map from day one, at its bases
    if (g) placeOurUnits(state, game, g);
    return state;
  },
  handleOrder: handleTheaterOrder,
  tick: tickTheater,
  // the county builder's bunker lines and coastal batteries
  onEvent: (state, event, ctx) => {
    // a peace treaty keeps what we hold of theirs: the occupation becomes ours for good
    if (event.type === "theater/cede") {
      const g = graphOf(ctx.game), from = String(event.payload?.from ?? ""), to = String(event.payload?.to ?? "USA");
      if (g && from) for (const [k, c] of Object.entries(state.control)) {
        const p = Number(k);
        if (g.owner[p] !== from && ctx.game && controllerOf(ctx.game, g, { ...state, control: {} }, p) !== from) continue;
        if (c !== to) continue;
        state.ceded = { ...(state.ceded ?? {}), [k]: to };
        delete state.control[k];
      }
    }
    if (event.type === "theater/forts") {
      const forts = (event.payload?.forts ?? {}) as Record<string, { land: number; coast: number }>;
      if (Object.keys(forts).length) state.forts = forts;
      else delete state.forts;
    }
    return state;
  },
};

const EMPTY: Division[] = [];

export const theaterApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  graph: (game: GameState) => graphOf(game),
  getDivisions: (game: GameState) => slice(game)?.divisions ?? EMPTY,
  getBattles: (game: GameState) => slice(game)?.battles ?? [],
  getLog: (game: GameState) => slice(game)?.log ?? [],
  getControlOverrides: (game: GameState) => slice(game)?.control ?? {},
  // provinces a peace treaty handed over (to the us, so far)
  getCeded: (game: GameState) => slice(game)?.ceded ?? {},
  getZones: (game: GameState) => slice(game)?.zones ?? {},
  // the peace conference: what a province costs to take (or to make a military zone), and a deal's total
  provinceCost: (game: GameState, p: number) => { const g = graphOf(game); return g ? provinceCost(g, p) : 0; },
  zoneCost: (game: GameState, p: number) => { const g = graphOf(game); return g ? zoneCost(g, p) : 0; },
  peaceDeal(game: GameState, deal: { warId: string; take?: number[]; zones?: number[]; demands?: Demand[] }) {
    const g = graphOf(game), s = slice(game);
    return g && s ? peaceDeal(game, g, s, deal) : null;
  },
  controller(game: GameState, province: number): string {
    const g = graphOf(game), s = slice(game);
    if (!g || !s) return "";
    return controllerOf(game, g, s, province);
  },
  strength: (game: GameState, d: Division) => strengthOf(game, d),
  enemies: (game: GameState) => enemiesOfUs(game),
  friends: (game: GameState) => friendsOfUs(game),
  atWar,
  // the path a march order would take, for the arrow preview
  previewPath(game: GameState, divisionId: string, to: number): { path: number[]; landing: boolean; days: number; sea?: number; blocked?: boolean } | null {
    const g = graphOf(game), s = slice(game);
    const d = s?.divisions.find((x) => x.id === divisionId);
    if (!g || !s || !d) return null;
    const path = landPath(game, g, s, d.owner, d.province, to);
    if (path) return { path, landing: false, days: 0 };
    if (g.coastal[d.province] && g.coastal[to]) {
      const holder = controllerOf(game, g, s, to);
      const hostile = atWar(game, "USA", holder);
      const c = seaCrossing({ game }, g, d.province, to, hostile ? holder : "USA");
      return { path: [to], landing: true, days: c.days, sea: c.sea, blocked: hostile && !c.allowed };
    }
    return null;
  },
  // what an attack on a province would look like
  previewAttack(game: GameState, divisionIds: string[], province: number) {
    const g = graphOf(game), s = slice(game);
    if (!g || !s) return null;
    const attackers = s.divisions.filter((d) => divisionIds.includes(d.id));
    if (!attackers.length) return null;
    const defenders = s.divisions.filter((d) => d.province === province && !d.landing && atWar(game, attackers[0].owner, d.owner));
    return { ...battleOdds(game, g, attackers, defenders, province), defenders: defenders.length, terrain: TERRAIN_NAME[g.terrain[province]] };
  },
  // provinces on each side of the front line: ours (and allies) against everyone we fight
  front(game: GameState): { ours: number[]; theirs: number[] } {
    const g = graphOf(game), s = slice(game);
    if (!g || !s || !s.spawned.length) return { ours: [], theirs: [] };
    const friends = friendsOfUs(game), foes = new Set(enemiesOfUs(game));
    return { ours: frontier(game, g, s, (c) => friends.has(c), (c) => foes.has(c)), theirs: frontier(game, g, s, (c) => foes.has(c), (c) => friends.has(c)) };
  },
  // our side of the border with one country (any neighbor, at war or not): where a front against it runs
  border(game: GameState, enemy: string): number[] {
    const g = graphOf(game), s = slice(game);
    if (!g || !s) return [];
    const friends = friendsOfUs(game);
    return frontier(game, g, s, (c) => friends.has(c), (c) => c === enemy);
  },
  forts: (game: GameState, province: number) => slice(game)?.forts?.[province] ?? null,
  stats: DIVISION_STATS,
  terrainName: TERRAIN_NAME,
  distanceKm,
};

export type { Division, Battle, TheaterState, DivisionType } from "./state";
export type { TheaterOrder } from "./orders";
export type { Graph } from "./graph";
// the province graph for a scenario, for other modules setting up before a game exists
export { registerGraph as graphForScenario } from "./graph";
