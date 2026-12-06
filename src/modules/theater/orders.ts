// what the player can tell divisions to do: march (attacking on the way), hold and dig in,
// man the front line against an enemy, or cross the sea and land on a hostile shore. a front order
// spreads them along a border and the front ai keeps them there (robby asked, like hoi4): hold the
// line, fortify it, or advance and take ground on their own. invade = every division, advancing

import type { ModuleContext, Order } from "../../core";
import { militaryApi, type Demand } from "../military";
import { diplomacyApi } from "../diplomacy";
import { distanceKm, graphOf, type Graph } from "./graph";
import { atWar, controllerOf, enemiesOfUs, friendsOfUs, frontier, landPath, provinceCost, zoneCost } from "./model";
import { spread } from "./tick";
import type { Division, Stance, TheaterState } from "./state";

export type TheaterOrder =
  | { type: "theater/move"; divisionIds: string[]; to: number }
  | { type: "theater/hold"; divisionIds: string[] }
  | { type: "theater/front"; divisionIds: string[]; enemy: string; stance?: Stance }
  | { type: "theater/stance"; divisionIds: string[]; stance: Stance }
  | { type: "theater/invade"; divisionIds?: string[]; enemy: string }
  | { type: "theater/naval_invasion"; divisionIds: string[]; to: number }
  // the peace conference on the map: provinces we take, provinces that become our military zones,
  // and the country's terms (puppet, reparations...). the score has to cover it all
  | { type: "theater/peace"; warId: string; take?: number[]; zones?: number[]; demands?: Demand[] };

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
        // a hand on the wheel: it leaves its front and does what it's told
        d.front = undefined;
        d.stance = undefined;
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
      for (const d of ours(o.divisionIds)) { d.path = []; d.progress = 0; if (d.stance) d.stance = "hold"; }
      break;
    case "theater/stance": {
      const stance = o.stance;
      if (stance !== "hold" && stance !== "fortify" && stance !== "advance") break;
      const enemies = enemiesOfUs(game);
      for (const d of ours(o.divisionIds)) {
        d.stance = stance;
        if (stance !== "advance") { d.path = []; d.progress = 0; }
        // advancing with no front picked: the nearest enemy
        if (stance === "advance" && (!d.front || !atWar(game, "USA", d.front))) d.front = nearestEnemy(game, g, state, d, enemies) ?? d.front;
        if (stance === "advance" && !d.front) d.stance = "hold";
      }
      break;
    }
    case "theater/front":
      manFront(state, ctx, g, ours(o.divisionIds), String(o.enemy), o.stance);
      break;
    case "theater/peace": {
      const deal = peaceDeal(game, g, state, o);
      if (!deal) break;
      if (deal.cost > deal.score) {
        state.log.push({ day: game.meta.day, text: `They won't sign: those terms cost ${deal.cost} war score, we have ${Math.round(deal.score)}` });
        break;
      }
      for (const p of deal.take) { state.ceded = { ...(state.ceded ?? {}), [p]: "USA" }; delete state.control[p]; }
      for (const p of deal.zones) { state.zones = { ...(state.zones ?? {}), [p]: "USA" }; delete state.control[p]; }
      // the occupation ends with the signature (not a day later): their land is theirs again, their
      // army is gone from the map
      for (const k of Object.keys(state.control)) if (g.owner[Number(k)] === deal.enemy) delete state.control[k];
      state.divisions = state.divisions.filter((d) => d.owner !== deal.enemy);
      state.battles = [];
      if (deal.take.length || deal.zones.length) state.log.push({ day: game.meta.day, text: `Peace with ${diplomacyApi.getCountryName(game, deal.enemy)}: ${deal.take.length} province${deal.take.length === 1 ? "" : "s"} ours${deal.zones.length ? `, ${deal.zones.length} military zone${deal.zones.length === 1 ? "" : "s"}` : ""}${deal.take.length ? ` (${deal.take.slice(0, 3).map((p) => g.name[p]).join(", ")}${deal.take.length > 3 ? "..." : ""})` : ""}` });
      ctx.emit({ type: "military/peace_terms", payload: { warId: deal.warId, demands: deal.demands, score: deal.score, provinces: deal.take.length + deal.zones.length } });
      break;
    }
    case "theater/invade": {
      const enemy = String(o.enemy);
      if (!atWar(game, "USA", enemy)) break;
      const list = o.divisionIds?.length ? ours(o.divisionIds) : state.divisions.filter((d) => d.owner === "USA" && !d.landing);
      manFront(state, ctx, g, list, enemy, "advance");
      state.log.push({ day: game.meta.day, text: `Invasion of ${diplomacyApi.getCountryName(game, enemy)}: ${list.length} divisions, the generals have it` });
      break;
    }
  }
  return state;
}

// spread divisions evenly along the border with a country (any neighbor: in peace it's a watch on the
// border, in war a front) and hand them to the front ai
function manFront(state: TheaterState, ctx: ModuleContext, g: Graph, list: Division[], enemy: string, stance?: Stance) {
  const game = ctx.game;
  if (!list.length || !enemy || enemy === "USA") return;
  const war = atWar(game, "USA", enemy);
  if (stance === "advance" && !war) stance = "hold";
  const friends = friendsOfUs(game);
  const line = frontier(game, g, state, (c) => friends.has(c), (c) => c === enemy);
  for (const d of list) { d.front = enemy; d.stance = stance ?? (d.stance === "fortify" ? "fortify" : d.stance === "advance" && war ? "advance" : "hold"); }
  if (!line.length) return; // no shared border: the front ai heads for the nearest way in
  const slots = spread(g, line, list.length);
  // nearest slot first, so they don't cross over each other
  const free = [...slots];
  for (const d of [...list].sort((a, b) => g.lon[a.province] - g.lon[b.province])) {
    if (!free.length) free.push(...slots);
    free.sort((a, b) => distanceKm(g, d.province, a) - distanceKm(g, d.province, b));
    const to = free.shift()!;
    const path = landPath(game, g, state, "USA", d.province, to, true) ?? landPath(game, g, state, "USA", d.province, to);
    if (path) { d.path = path; d.progress = 0; }
  }
}

export function nearestEnemy(game: ModuleContext["game"], g: Graph, state: TheaterState, d: Division, enemies: string[]): string | undefined {
  let best: string | undefined, bd = Infinity;
  for (let p = 0; p < g.count; p++) {
    const c = controllerOf(game, g, state, p);
    if (!enemies.includes(c)) continue;
    const km = distanceKm(g, d.province, p);
    if (km < bd) { bd = km; best = c; }
  }
  return best;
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

// what a peace drawn on the map would cost, cleaned up: only the enemy's own provinces (not already
// handed over), a province is taken or a zone (not both), and annexing takes the lot by itself
export function peaceDeal(game: ModuleContext["game"], g: Graph, state: TheaterState, o: { warId: string; take?: number[]; zones?: number[]; demands?: Demand[] }) {
  const war = diplomacyApi.getWarsOf(game, "USA").find((w) => w.id === o.warId);
  if (!war) return null;
  const enemy = war.attackers.includes("USA") ? war.target : war.attackers[0];
  const theirs = (p: number) => Number.isInteger(p) && p >= 0 && p < g.count && g.owner[p] === enemy && !state.ceded?.[p] && !state.zones?.[p];
  let demands = [...new Set(o.demands ?? [])].filter((d) => militaryApi.demands[d] && d !== "keep_land");
  const annex = demands.includes("annex");
  if (annex) demands = ["annex"];
  const take = annex ? [] : [...new Set(o.take ?? [])].filter(theirs);
  const zones = annex ? [] : [...new Set(o.zones ?? [])].filter((p) => theirs(p) && !take.includes(p));
  const cost = militaryApi.demandsCost(demands) + take.reduce((t, p) => t + provinceCost(g, p), 0) + zones.reduce((t, p) => t + zoneCost(g, p), 0);
  const score = militaryApi.ourScore(game, war.id);
  const nothing = !demands.length && !take.length && !zones.length;
  return { warId: war.id, enemy, demands, take, zones, cost: nothing ? -25 : cost, score };
}
