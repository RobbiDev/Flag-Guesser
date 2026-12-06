// the rules of the ground war: who's fighting whom, who holds what, how far a division can go,
// and how hard it hits

import { readSlice, type GameState } from "../../core";
import { diplomacyApi } from "../diplomacy";
import { militaryApi } from "../military";
import { distanceKm, type Graph } from "./graph";
import type { Division, DivisionType, TheaterState } from "./state";

// attack and defense per division type, at full strength
export const DIVISION_STATS: Record<DivisionType, { attack: number; defense: number; days: number; label: string }> = {
  infantry: { attack: 1, defense: 1.3, days: 3, label: "Infantry" },
  armor: { attack: 2.4, defense: 1.2, days: 1.6, label: "Armor" },
  artillery: { attack: 1.5, defense: 1.6, days: 3.5, label: "Artillery" },
};
export const TERRAIN_DEFENSE = [1, 1.35, 1.8];
export const TERRAIN_SLOW = [1, 1.5, 2.3];
export const TERRAIN_NAME = ["Plains", "Hills", "Mountains"];

// who a country is fighting the us war with: the war and the side
export function warBetween(game: GameState, a: string, b: string) {
  return diplomacyApi.getWars(game).find((w) => (w.attackers.includes(a) && w.defenders.includes(b)) || (w.defenders.includes(a) && w.attackers.includes(b)));
}
export const atWar = (game: GameState, a: string, b: string) => a !== b && !!warBetween(game, a, b);
// they surrendered to us and wait for terms: no more fighting
export const surrendered = (game: GameState, enemy: string) => !!warBetween(game, enemy, "USA")?.capitulated;

// countries in the war with the us, on the other side
export function enemiesOfUs(game: GameState): string[] {
  const out = new Set<string>();
  for (const w of diplomacyApi.getWarsOf(game, "USA")) for (const id of w.attackers.includes("USA") ? w.defenders : w.attackers) out.add(id);
  return [...out];
}
// the us and anyone fighting beside it
export function friendsOfUs(game: GameState): Set<string> {
  const out = new Set(["USA"]);
  for (const w of diplomacyApi.getWarsOf(game, "USA")) for (const id of w.attackers.includes("USA") ? w.attackers : w.defenders) out.add(id);
  return out;
}

export function controllerOf(game: GameState, g: Graph, state: TheaterState, p: number): string {
  return state.control[p] ?? state.ceded?.[p] ?? diplomacyApi.getController(game, g.owner[p]);
}

// the us may march through a country that gave it military access (a treaty, or a peace term)
export const hasAccess = (game: GameState, owner: string, c: string) => owner === "USA" && c !== "USA" && (diplomacyApi.hasTreaty(game, "USA", c, "military_access") || diplomacyApi.hasTreaty(game, "USA", c, "puppet"));

export function strengthOf(game: GameState, d: Division): number {
  if (!d.unitId) return d.strength;
  return militaryApi.getUnits(game).find((u) => u.id === d.unitId)?.strength ?? 0;
}

export function power(game: GameState, d: Division, kind: "attack" | "defense"): number {
  const s = DIVISION_STATS[d.type];
  return s[kind] * strengthOf(game, d) * (0.25 + 0.75 * d.org);
}

// days to cross into a province
export function daysToEnter(g: Graph, d: Division, p: number): number {
  return DIVISION_STATS[d.type].days * TERRAIN_SLOW[g.terrain[p]] * Math.max(0.6, Math.min(2.5, distanceKm(g, d.province, p) / 110));
}

// the cheapest way over land, through provinces we hold or are fighting for. null if there isn't one
// safe = only through ground we (or friends) hold, for moving up to the front without a fight
export function landPath(game: GameState, g: Graph, state: TheaterState, owner: string, from: number, to: number, safe = false): number[] | null {
  if (from === to) return [];
  const friends = owner === "USA" ? friendsOfUs(game) : new Set([owner]);
  const passable = (p: number) => {
    const c = controllerOf(game, g, state, p);
    return friends.has(c) || hasAccess(game, owner, c) || (owner === "USA" && state.zones?.[p] === "USA") || (!safe && atWar(game, owner, c));
  };
  if (!passable(to)) return null;
  // dijkstra over terrain cost, with a small open list (fine for a few thousand nodes)
  const dist = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const open: number[] = [from];
  const done = new Set<number>();
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if ((dist.get(open[i]) ?? Infinity) < (dist.get(open[bi]) ?? Infinity)) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur === to) break;
    if (done.has(cur)) continue;
    done.add(cur);
    if (done.size > 5000) break;
    for (const n of g.nb[cur]) {
      if (done.has(n) || !passable(n)) continue;
      const cost = (dist.get(cur) ?? 0) + TERRAIN_SLOW[g.terrain[n]] * (0.5 + distanceKm(g, cur, n) / 110);
      if (cost < (dist.get(n) ?? Infinity)) { dist.set(n, cost); prev.set(n, cur); open.push(n); }
    }
  }
  if (!prev.has(to)) return null;
  const path: number[] = [];
  for (let p = to; p !== from; p = prev.get(p)!) path.unshift(p);
  return path;
}

// provinces of `side` that touch provinces of `other`: where the front line runs
export function frontier(game: GameState, g: Graph, state: TheaterState, side: (c: string) => boolean, other: (c: string) => boolean): number[] {
  const out: number[] = [];
  for (let p = 0; p < g.count; p++) {
    if (!side(controllerOf(game, g, state, p))) continue;
    if (g.nb[p].some((n) => other(controllerOf(game, g, state, n)))) out.push(p);
  }
  return out;
}

// how a fight would go: rough odds for the attacker, for the hover preview and the ai
export function battleOdds(game: GameState, g: Graph, attackers: Division[], defenders: Division[], province: number) {
  const atk = attackers.reduce((t, d) => t + power(game, d, "attack") * (d.landing || d.amphibious ? 0.5 : 1), 0);
  // forts: a bunker line makes defenders 30% harder to move per level, a coastal battery 50% against a landing
  const fort = readSlice<TheaterState>(game, "theater")?.forts?.[province];
  const landing = attackers.some((d) => d.landing || d.amphibious);
  const fortBonus = 1 + Math.min(3, fort?.land ?? 0) * 0.3 + (landing ? Math.min(3, fort?.coast ?? 0) * 0.5 : 0);
  const def = defenders.reduce((t, d) => t + power(game, d, "defense") * (1 + d.entrench), 0) * TERRAIN_DEFENSE[g.terrain[province]] * fortBonus;
  if (!defenders.length) return { attack: atk, defense: 0, odds: 1 };
  const ratio = atk / Math.max(0.01, def);
  return { attack: atk, defense: def, odds: Math.max(0.02, Math.min(0.98, ratio * ratio / (1 + ratio * ratio))) };
}

// what a province costs at the peace table, in war score: its share of its country (the whole
// country comes to about 100, so taking it all piece by piece costs more than annexing at 85).
// a military zone (they keep it, our troops run it) costs half
export function provinceCost(g: Graph, p: number): number {
  const total = (g.byOwner.get(g.owner[p]) ?? []).reduce((t, i) => t + g.value[i], 0) || 1;
  return Math.max(1, Math.round((g.value[p] / total) * 92 + (g.value[p] >= 10 ? 6 : 0)));
}
export const zoneCost = (g: Graph, p: number) => Math.max(1, Math.ceil(provinceCost(g, p) / 2));
