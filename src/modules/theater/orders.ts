// what the player can tell divisions to do: march (attacking on the way), hold and dig in,
// man the front line against an enemy, or cross the sea and land on a hostile shore

import type { ModuleContext, Order } from "../../core";
import { militaryApi } from "../military";
import { diplomacyApi } from "../diplomacy";
import { distanceKm, graphOf, type Graph } from "./graph";
import { atWar, controllerOf, friendsOfUs, frontier, landPath } from "./model";
import { spread } from "./tick";
import type { Division, TheaterState } from "./state";

export type TheaterOrder =
  | { type: "theater/move"; divisionIds: string[]; to: number }
  | { type: "theater/hold"; divisionIds: string[] }
  | { type: "theater/front"; divisionIds: string[]; enemy: string }
  | { type: "theater/naval_invasion"; divisionIds: string[]; to: number };

// how many days a crossing takes, and whether the navy can cover it
export function seaCrossing(ctx: { game: ModuleContext["game"] }, g: Graph, from: number, to: number, enemy: string) {
  const days = Math.ceil(distanceKm(g, from, to) / 450) + 3;
  const sea = militaryApi.getNavalSuperiority(ctx.game, enemy);
  return { days, sea, allowed: sea >= 0.4 };
}

export function handleTheaterOrder(state: TheaterState, order: Order, ctx: ModuleContext): TheaterState {
  const o = order as TheaterOrder;
  const g = graphOf(ctx.game);
  if (!g || !o.type?.startsWith("theater/")) return state;
  const game = ctx.game;
  const ours = (ids: string[] | undefined) => state.divisions.filter((d) => (ids ?? []).includes(d.id) && d.owner === "USA" && !d.landing);
  switch (o.type) {
    case "theater/move": {
      const to = Number(o.to);
      if (!(to >= 0 && to < g.count)) break;
      for (const d of ours(o.divisionIds)) {
        const path = landPath(game, g, state, "USA", d.province, to);
        if (path) { d.path = path; d.progress = 0; continue; }
        // no way over land: if both ends are on the water, it's a landing
        invade(state, ctx, g, d, to);
      }
      break;
    }
    case "theater/naval_invasion": {
      const to = Number(o.to);
      if (!(to >= 0 && to < g.count)) break;
      for (const d of ours(o.divisionIds)) invade(state, ctx, g, d, to);
      break;
    }
    case "theater/hold":
      for (const d of ours(o.divisionIds)) { d.path = []; d.progress = 0; }
      break;
    case "theater/front": {
      const enemy = String(o.enemy);
      if (!atWar(game, "USA", enemy)) break;
      const friends = friendsOfUs(game);
      const line = frontier(game, g, state, (c) => friends.has(c), (c) => c === enemy);
      const list = ours(o.divisionIds);
      if (!line.length || !list.length) break;
      const slots = spread(g, line, list.length);
      list.forEach((d, i) => {
        const path = landPath(game, g, state, "USA", d.province, slots[i % slots.length]);
        if (path) { d.path = path; d.progress = 0; }
      });
      break;
    }
  }
  return state;
}

function invade(state: TheaterState, ctx: ModuleContext, g: Graph, d: Division, to: number) {
  const game = ctx.game;
  if (!g.coastal[d.province] || !g.coastal[to]) return;
  const holder = controllerOf(game, g, state, to);
  const enemy = atWar(game, "USA", holder) ? holder : null;
  const crossing = seaCrossing(ctx, g, d.province, to, enemy ?? "USA");
  if (enemy && !crossing.allowed) {
    state.log.push({ day: game.meta.day, text: `The navy can't cover a landing in ${g.name[to]}: ${diplomacyApi.getCountryName(game, enemy)} holds the sea` });
    return;
  }
  if (!enemy && !friendsOfUs(game).has(holder)) return; // no sailing into neutral ports
  d.landing = { from: d.province, to, departDay: game.meta.day, arriveDay: game.meta.day + crossing.days };
  d.path = [];
  d.progress = 0;
  d.entrench = 0;
}
