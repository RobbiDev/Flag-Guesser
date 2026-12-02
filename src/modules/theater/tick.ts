// a day of ground war: armies take the field when a war starts, divisions march, battles grind,
// provinces change hands, landings come ashore, the enemy plans, and peace sends everyone home

import type { GameState, ModuleContext } from "../../core";
import { diplomacyApi } from "../diplomacy";
import { militaryApi } from "../military";
import { distanceKm, graphOf, type Graph } from "./graph";
import { DIVISION_STATS, atWar, battleOdds, controllerOf, daysToEnter, enemiesOfUs, friendsOfUs, frontier, hasAccess, landPath, power, strengthOf, surrendered, warBetween } from "./model";
import type { Division, DivisionType, Stance, TheaterState } from "./state";

const MEN_PER_DIVISION = 15000;

export function tickTheater(state: TheaterState, ctx: ModuleContext): TheaterState {
  const game = ctx.game;
  const g = graphOf(game);
  if (!g) return state;
  const day = game.meta.day;
  const enemies = enemiesOfUs(game);

  // peace: every province goes back, enemy armies leave the map, ours stay where they are (or come home)
  for (const id of [...state.spawned]) if (!enemies.includes(id)) endWar(state, ctx, g, id);
  // our divisions are on the map in peace and war: new ones turn up at their base
  placeOurUnits(state, game, g);
  if (!state.divisions.length) return state;

  // a new war: their army takes the field and ours marches to the front
  for (const enemy of enemies) if (!state.spawned.includes(enemy)) startWar(state, ctx, g, enemy);

  // nothing left to hold: an enemy with every province of its own in our hands surrenders, whatever the score
  if (day % 7 === 2) for (const enemy of enemies) {
    if (surrendered(game, enemy)) continue;
    // (land a treaty already handed over doesn't count as theirs)
    const own = (g.byOwner.get(enemy) ?? []).filter((p) => !state.ceded?.[p]);
    const war = warBetween(game, enemy, "USA");
    const held = own.filter((p) => controllerOf(game, g, state, p) === enemy).length;
    if (war && own.length && held <= own.length * 0.1) ctx.emit({ type: "diplomacy/capitulate", payload: { warId: war.id, country: enemy } });
  }

  // a surrender: their army lays down its arms and ours stands where it is, holding
  for (const enemy of enemies) {
    if (!surrendered(game, enemy) || !state.divisions.some((d) => d.owner === enemy)) continue;
    state.divisions = state.divisions.filter((d) => d.owner !== enemy);
    state.battles = [];
    for (const d of state.divisions) if (d.owner === "USA" && (d.front === enemy || !d.front)) { d.path = []; d.landing = undefined; if (d.stance === "advance") d.stance = "hold"; }
    log(state, ctx, `${diplomacyApi.getCountryName(game, enemy)} surrenders. The peace conference waits on us`);
  }

  // landings at sea
  for (const d of state.divisions) if (d.landing && day >= d.landing.arriveDay) comeAshore(state, ctx, g, d);

  // marching and attacking
  const attacking = new Map<number, Division[]>();
  for (const d of state.divisions) {
    if (d.landing || !d.path.length) continue;
    const next = d.path[0];
    const holder = controllerOf(game, g, state, next);
    if (!g.nb[d.province].includes(next)) { d.path = []; continue; }
    const hostile = atWar(game, d.owner, holder);
    // enemy troops there are a fight even on our own ground (a raid behind the lines gets hunted down)
    let foes = state.divisions.filter((o) => o.province === next && !o.landing && atWar(game, d.owner, o.owner));
    // our line holds: an empty stretch of a manned front is still covered
    if (hostile && !foes.length) foes = coverOf(game, g, state, next, d.owner);
    const zone = d.owner === "USA" && state.zones?.[next] === "USA";
    if (!hostile && !zone && !sameSide(game, d.owner, holder)) { d.path = []; continue; } // a neutral border: stop
    if (foes.length) {
      // a fight: stay put and attack
      const list = attacking.get(next) ?? [];
      list.push(d);
      attacking.set(next, list);
      continue;
    }
    d.entrench = 0;
    // behind the lines the trains carry them: a lot faster than marching
    const rail = !hostile && sameSide(game, d.owner, controllerOf(game, g, state, d.province)) && !g.nb[next].some((n) => atWar(game, d.owner, controllerOf(game, g, state, n)));
    d.progress += rail ? Math.min(1, 6 / daysToEnter(g, d, next)) : 1 / daysToEnter(g, d, next);
    d.org = Math.max(0.3, d.org - 0.01);
    if (d.progress >= 1) {
      d.progress = 0;
      d.path.shift();
      d.province = next;
      if (hostile) capture(state, ctx, g, next, d.owner);
    }
  }

  // battles
  const battles = [];
  for (const [province, attackers] of attacking) {
    let defenders = state.divisions.filter((o) => o.province === province && !o.landing && atWar(game, attackers[0].owner, o.owner));
    if (!defenders.length) defenders = coverOf(game, g, state, province, attackers[0].owner);
    if (!defenders.length) continue;
    fight(state, ctx, g, province, attackers, defenders);
    const prior = state.battles.find((b) => b.province === province);
    battles.push({ province, attackers: attackers.map((d) => d.id), defenders: defenders.map((d) => d.id), startDay: prior?.startDay ?? day });
  }
  state.battles = battles;

  // rest: organization comes back, holding troops dig in
  const fighting = new Set(battles.flatMap((b) => [...b.attackers, ...b.defenders]));
  for (const d of state.divisions) {
    if (fighting.has(d.id)) continue;
    if (!d.path.length && !d.landing) {
      d.org = Math.min(1, d.org + 0.04);
      const dig = DIG[d.stance ?? "hold"];
      d.entrench = d.entrench > dig.max ? Math.max(dig.max, d.entrench - 0.02) : Math.min(dig.max, d.entrench + dig.rate);
      d.amphibious = false;
      if (!d.unitId && d.strength < 1) d.strength = Math.min(1, d.strength + 0.002);
    }
  }
  for (const d of state.divisions) { d.org = r4(d.org); d.entrench = r4(d.entrench); d.progress = r4(d.progress); d.strength = r4(d.strength); }

  // the enemy thinks every other day, our generals (the fronts the player handed them) on the other
  if (day % 2 === 0) for (const enemy of enemies) { if (!surrendered(game, enemy)) enemyPlans(state, ctx, g, enemy); }
  else frontPlans(state, ctx, g);

  // the military module stops counting abstract enemy pressure where we fight on the map
  if (day % 7 === 3) for (const enemy of enemies) ctx.emit({ type: "military/ground_war", payload: { enemy } });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
  return state;
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;

// how fast and how deep a holding division digs in, by stance: fortify digs deep, advance barely
const DIG: Record<Stance, { rate: number; max: number }> = {
  hold: { rate: 0.015, max: 0.5 },
  fortify: { rate: 0.03, max: 0.8 },
  advance: { rate: 0.01, max: 0.2 },
};

function sameSide(game: ModuleContext["game"], a: string, b: string) {
  if (a === b) return true;
  if (hasAccess(game, a, b)) return true;
  if (a === "USA" || b === "USA") return friendsOfUs(game).has(a === "USA" ? b : a);
  return false;
}

function log(state: TheaterState, ctx: ModuleContext, text: string) {
  state.log.push({ day: ctx.game.meta.day, text });
}

// ---------- the war starts ----------
function startWar(state: TheaterState, ctx: ModuleContext, g: Graph, enemy: string) {
  const game = ctx.game;
  state.spawned.push(enemy);
  const country = diplomacyApi.getCountry(game, enemy);
  if (!country) return;
  const own = (g.byOwner.get(enemy) ?? []).filter((p) => controllerOf(game, g, state, p) === enemy);
  if (!own.length) return;
  // their army: one division per 20,000 men, at least two, at most 40
  const count = Math.max(2, Math.min(40, Math.round(country.army / 20)));
  const facing = frontier(game, g, state, (c) => c === enemy, (c) => friendsOfUs(game).has(c));
  const coast = own.filter((p) => g.coastal[p]);
  const spots = spread(g, facing.length ? facing : coast.length ? coast : own, count);
  for (let i = 0; i < count; i++) {
    const type: DivisionType = i % 7 === 6 ? "armor" : i % 5 === 4 ? "artillery" : "infantry";
    state.divisions.push({
      id: `div_${state.nextId++}`, owner: enemy, name: `${country.name} ${ordinal(i + 1)} ${DIVISION_STATS[type].label}`, type,
      strength: 1, org: 0.9, entrench: 0.2, province: spots[i % spots.length], path: [], progress: 0,
    });
  }
  log(state, ctx, `${country.name} puts ${count} divisions in the field`);
  mobilize(state, ctx, g, enemy);
}

// the province a base sits in: the nearest province we hold
export function baseProvince(game: GameState, g: Graph, state: TheaterState, lon: number, lat: number): number {
  let best = -1, bestD = Infinity;
  const k = Math.cos((lat * Math.PI) / 180);
  for (const p of g.byOwner.get("USA") ?? []) {
    if (controllerOf(game, g, state, p) !== "USA") continue;
    const d = ((g.lon[p] - lon) * k) ** 2 + (g.lat[p] - lat) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// keep our map divisions in step with the war department's land units: lost ones leave, new ones
// turn up at their base (or the capital when they have none)
export function placeOurUnits(state: TheaterState, game: GameState, g: Graph) {
  const units = militaryApi.getUnits(game).filter((u) => militaryApi.units[u.type].domain === "land");
  const alive = new Set(units.map((u) => u.id));
  if (state.divisions.some((d) => d.unitId && !alive.has(d.unitId))) state.divisions = state.divisions.filter((d) => !d.unitId || alive.has(d.unitId));
  const placed = new Set(state.divisions.map((d) => d.unitId).filter(Boolean));
  const fresh = units.filter((u) => !placed.has(u.id));
  if (!fresh.length) return;
  const bases = new Map(militaryApi.getBases(game).map((b) => [b.id, b]));
  for (const u of fresh) {
    const base = u.baseId ? bases.get(u.baseId) : undefined;
    const province = baseProvince(game, g, state, base?.lon ?? -77.04, base?.lat ?? 38.9);
    if (province < 0) continue;
    const type = (u.type === "armor" || u.type === "artillery" ? u.type : "infantry") as DivisionType;
    state.divisions.push({ id: `div_${state.nextId++}`, owner: "USA", name: u.name, type, unitId: u.id, strength: 1, org: 0.85, entrench: 0.2, province, path: [], progress: 0 });
  }
}

// a war starts: divisions standing idle at home march to the front (by rail as far as it goes)
function mobilize(state: TheaterState, ctx: ModuleContext, g: Graph, enemy: string) {
  const game = ctx.game;
  const ours = (c: string) => friendsOfUs(game).has(c);
  const idle = state.divisions.filter((d) => d.owner === "USA" && !d.path.length && !d.landing);
  if (!idle.length) return;
  const facing = frontier(game, g, state, (c) => ours(c), (c) => c === enemy);
  let spots = facing;
  if (!spots.length) {
    // no land border: gather in the ports nearest the enemy
    const target = (g.byOwner.get(enemy) ?? [])[0];
    // ports in the lower 48: alaska and hawaii can't be reached over land
    const coast = (g.byOwner.get("USA") ?? []).filter((p) => g.coastal[p] && ours(controllerOf(game, g, state, p)) && p < g.counties && g.state[p] !== "AK" && g.state[p] !== "HI");
    spots = target === undefined ? coast : [...coast].sort((a, b) => distanceKm(g, a, target) - distanceKm(g, b, target)).slice(0, Math.max(4, idle.length));
  }
  if (!spots.length) return;
  const slots = spread(g, spots, idle.length);
  idle.forEach((d, i) => {
    // its own slot, or failing that (an island, alaska) the nearest spot it can reach over land
    const tries = [slots[i % slots.length], ...[...spots].sort((a, b) => distanceKm(g, d.province, a) - distanceKm(g, d.province, b))];
    for (const to of tries.slice(0, 12)) {
      const path = landPath(game, g, state, "USA", d.province, to, true);
      if (path) { d.path = path; d.progress = 0; break; }
    }
    // with a land border they man it as a front on hold, so the line covers itself from day one
    if (facing.length && !d.front) { d.front = enemy; d.stance = d.stance ?? "hold"; }
  });
  log(state, ctx, `Our divisions are moving up to face ${diplomacyApi.getCountryName(game, enemy)}`);
}

// pick n provinces spread evenly along a list (sorted west to east so a front fills out)
export function spread(g: Graph, list: number[], n: number): number[] {
  if (!list.length) return [];
  const sorted = [...list].sort((a, b) => g.lon[a] - g.lon[b] || g.lat[a] - g.lat[b]);
  if (sorted.length <= n) return sorted;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(sorted[Math.floor(((i + 0.5) * sorted.length) / n)]);
  return out;
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

// ---------- taking ground ----------
function capture(state: TheaterState, ctx: ModuleContext, g: Graph, p: number, by: string) {
  const game = ctx.game;
  const owner = diplomacyApi.getController(game, g.owner[p]);
  const before = controllerOf(game, g, state, p);
  // liberating your own land clears the override
  const side = by === "USA" || friendsOfUs(game).has(by) ? (owner === "USA" || friendsOfUs(game).has(owner) ? owner : "USA") : by;
  if (side === owner) delete state.control[p];
  else state.control[p] = side;
  const war = warBetween(game, by, before);
  if (!war) return;
  // war score: what the province is worth to whoever lost it
  const total = (g.byOwner.get(g.owner[p]) ?? []).reduce((t, i) => t + g.value[i], 0) || 1;
  // a province is worth its share of the country it was taken from (so a county is a sliver of the us)
  const share = (g.value[p] / total) * 90 + (g.value[p] >= 10 ? 15 : 0);
  const attackersGain = war.attackers.includes(by) ? 1 : -1;
  ctx.emit({ type: "diplomacy/war_score", payload: { warId: war.id, delta: Math.round(attackersGain * share * 100) / 100 } });
  if (g.value[p] >= 3) {
    const name = diplomacyApi.getCountryName(game, by);
    log(state, ctx, `${name} takes ${g.name[p]}`);
    ctx.emit({ type: "military/battle", payload: { headline: `${name.toUpperCase()} TAKES ${g.name[p].toUpperCase()}`, won: by === "USA" } });
  }
}

// ---------- battle ----------
function fight(state: TheaterState, ctx: ModuleContext, g: Graph, province: number, attackers: Division[], defenders: Division[]) {
  const game = ctx.game;
  const odds = battleOdds(game, g, attackers, defenders, province);
  const ratio = odds.attack / Math.max(0.05, odds.defense);
  const luck = () => 0.75 + ctx.rng.next() * 0.5;
  // organization breaks first, men die slower
  for (const d of defenders) {
    d.org = Math.max(0, d.org - 0.07 * Math.min(3, ratio) * luck());
    hurt(ctx, d, 0.006 * Math.min(3, ratio) * luck());
  }
  for (const d of attackers) {
    d.org = Math.max(0, d.org - (0.05 / Math.max(0.35, ratio)) * luck());
    hurt(ctx, d, (0.005 / Math.max(0.35, ratio)) * luck());
  }
  // the defense breaks: they fall back, or they're cut off and destroyed
  if (defenders.every((d) => d.org < 0.12)) {
    for (const d of defenders) {
      // a neighbor that came over to cover the line just falls back to its own ground
      if (d.province !== province) { d.entrench = 0; continue; }
      const back = g.nb[province].filter((n) => sameSide(game, d.owner, controllerOf(game, g, state, n)) && !state.divisions.some((o) => o.province === n && atWar(game, d.owner, o.owner)));
      if (back.length) {
        d.province = back[0];
        d.path = [];
        d.entrench = 0;
      } else {
        d.org = 0;
        if (d.unitId) ctx.emit({ type: "military/unit_damage", payload: { unitId: d.unitId, loss: 1, men: MEN_PER_DIVISION } });
        else d.strength = 0;
        log(state, ctx, `${d.name} is surrounded and destroyed`);
      }
    }
    state.divisions = state.divisions.filter((d) => d.unitId ? true : d.strength > 0.05);
    const lead = attackers[0];
    lead.path.shift();
    lead.province = province;
    lead.progress = 0;
    capture(state, ctx, g, province, lead.owner);
  } else if (attackers.every((d) => d.org < 0.12)) {
    // the attack runs out of steam
    for (const d of attackers) d.path = [];
  }
}

function hurt(ctx: ModuleContext, d: Division, loss: number) {
  const l = Math.round(loss * 10000) / 10000;
  if (d.unitId) ctx.emit({ type: "military/unit_damage", payload: { unitId: d.unitId, loss: l, men: Math.round(MEN_PER_DIVISION * l) } });
  else {
    d.strength = Math.max(0, d.strength - l);
    ctx.emit({ type: "diplomacy/army_change", payload: { country: d.owner, factor: -Math.min(0.01, l * 0.05) } });
  }
}

// ---------- the sea ----------
function comeAshore(state: TheaterState, ctx: ModuleContext, g: Graph, d: Division) {
  const game = ctx.game;
  const to = d.landing!.to;
  d.landing = undefined;
  d.amphibious = true;
  d.org = Math.max(0.5, d.org);
  const holder = controllerOf(game, g, state, to);
  const foes = state.divisions.filter((o) => o.province === to && !o.landing && atWar(game, d.owner, o.owner));
  if (!atWar(game, d.owner, holder) && !sameSide(game, d.owner, holder)) { log(state, ctx, `${d.name} turned back: no war there`); return; }
  if (foes.length) {
    // fight for the beach from the boats: the landing waits offshore in the province it attacks
    const beach = g.nb[to].find((n) => sameSide(game, d.owner, controllerOf(game, g, state, n)));
    d.province = beach ?? to;
    d.path = beach !== undefined ? [to] : [];
    if (beach === undefined) {
      // nowhere to stand: hit the beach head on
      fight(state, ctx, g, to, [d], foes);
      d.province = to;
    }
  } else {
    d.province = to;
    d.path = [];
    if (atWar(game, d.owner, holder)) capture(state, ctx, g, to, d.owner);
  }
  log(state, ctx, `${d.name} lands in ${g.name[to]}`);
}

// ---------- peace ----------
function endWar(state: TheaterState, ctx: ModuleContext, g: Graph, enemy: string) {
  const game = ctx.game;
  state.spawned = state.spawned.filter((e) => e !== enemy);
  // occupied ground goes back to its owner (an annexation already moved the owner)
  for (const [k, c] of Object.entries(state.control)) {
    const p = Number(k);
    if (c === enemy || diplomacyApi.getController(game, g.owner[p]) === enemy || g.owner[p] === enemy) delete state.control[k];
  }
  state.divisions = state.divisions.filter((d) => d.owner !== enemy);
  // a front against them stands down to holding the (new) border
  for (const d of state.divisions) if (d.front === enemy && d.stance === "advance") { d.stance = "hold"; d.path = []; }
  // our troops standing on what is no longer ours sail home
  const enemies = enemiesOfUs(game);
  if (!enemies.length) {
    state.control = {};
    state.battles = [];
  }
  for (const d of state.divisions) {
    if (d.owner !== "USA") continue;
    if (!friendsOfUs(game).has(controllerOf(game, g, state, d.province)) && state.zones?.[d.province] !== "USA") {
      const unit = militaryApi.getUnits(game).find((u) => u.id === d.unitId);
      const base = militaryApi.getBases(game).find((b) => b.id === unit?.baseId);
      d.province = baseProvince(game, g, state, base?.lon ?? -77.04, base?.lat ?? 38.9);
      d.path = [];
      d.landing = undefined;
    }
  }
}

// ---------- the line holds ----------
// a front on hold or fortify doesn't let anyone walk through (robby asked): an enemy stepping into one
// of our provinces fights the divisions standing there, or next door, or, on an empty stretch of the
// line itself, the nearest two manning it. the only way through is to beat them
export function coverOf(game: GameState, g: Graph, state: TheaterState, p: number, attacker: string): Division[] {
  if (attacker === "USA" || !friendsOfUs(game).has(controllerOf(game, g, state, p))) return [];
  const guards = state.divisions.filter((o) => o.owner === "USA" && o.front === attacker && (o.stance === "hold" || o.stance === "fortify") && !o.path.length && !o.landing && o.org > 0.12);
  if (!guards.length) return [];
  const near = guards.filter((o) => o.province === p || g.nb[p].includes(o.province));
  if (near.length) return near;
  if (!g.nb[p].some((n) => controllerOf(game, g, state, n) === attacker)) return [];
  return guards.filter((o) => distanceKm(g, o.province, p) < 450).sort((a, b) => distanceKm(g, a.province, p) - distanceKm(g, b.province, p)).slice(0, 2);
}

// ---------- our generals ----------
// divisions the player put on a front run themselves: they stay spread along the border as it moves,
// and on advance they pick fights they can win (or walk into empty ground) and push on. any order by
// hand (a move) takes a division off its front
function frontPlans(state: TheaterState, ctx: ModuleContext, g: Graph) {
  const game = ctx.game;
  const onFront = state.divisions.filter((d) => d.owner === "USA" && d.front && !d.landing);
  if (!onFront.length) return;
  const friends = friendsOfUs(game);
  const byFront = new Map<string, Division[]>();
  for (const d of onFront) { const l = byFront.get(d.front!) ?? []; l.push(d); byFront.set(d.front!, l); }
  for (const [enemy, list] of byFront) {
    const war = atWar(game, "USA", enemy) && !surrendered(game, enemy);
    if (!war) for (const d of list) if (d.stance === "advance") d.stance = "hold";
    const line = frontier(game, g, state, (c) => friends.has(c), (c) => c === enemy);
    const lineSet = new Set(line);
    const idle = list.filter((d) => !d.path.length);
    // advance: attack where the odds are good, together with whoever else is next to it
    const claimed = new Set<number>();
    if (war) for (const d of idle) {
      if (d.stance !== "advance" || d.org < 0.55 || power(game, d, "attack") < 0.1) continue;
      let best: number | null = null, bestScore = -Infinity;
      for (const t of g.nb[d.province]) {
        if (controllerOf(game, g, state, t) !== enemy) continue;
        const defenders = state.divisions.filter((o) => o.province === t && !o.landing && atWar(game, "USA", o.owner));
        const pals = idle.filter((o) => o.stance === "advance" && o.org >= 0.55 && g.nb[o.province].includes(t));
        const odds = battleOdds(game, g, pals.length ? pals : [d], defenders, t).odds;
        if (defenders.length && odds < 0.6) continue;
        const score = odds + g.value[t] * 0.03 - (claimed.has(t) ? 0.3 : 0) - g.terrain[t] * 0.05;
        if (score > bestScore) { bestScore = score; best = t; }
      }
      if (best !== null) { d.path = [best]; d.progress = 0; claimed.add(best); }
    }
    // everyone else keeps the line manned evenly: go where it's thinnest
    const waiting = list.filter((d) => !d.path.length);
    if (!waiting.length) continue;
    if (!line.length) {
      // no shared border (it moved, or never was): march on the nearest of theirs we can reach
      if (!war) continue;
      // their ground, and their troops loose behind our lines (hunted down)
      const theirs = new Set<number>();
      for (let p = 0; p < g.count; p++) if (controllerOf(game, g, state, p) === enemy) theirs.add(p);
      for (const o of state.divisions) if (o.owner === enemy && !o.landing) theirs.add(o.province);
      for (const d of waiting) {
        if (d.stance !== "advance") continue;
        if (theirs.has(d.province)) continue;
        const near = [...theirs].sort((a, b) => distanceKm(g, d.province, a) - distanceKm(g, d.province, b)).slice(0, 4);
        for (const to of near) { const path = landPath(game, g, state, "USA", d.province, to); if (path?.length) { d.path = path.slice(0, 10); break; } }
      }
      continue;
    }
    const manned = new Map<number, number>();
    for (const d of list) { const at = d.path.length ? d.path[d.path.length - 1] : d.province; if (lineSet.has(at)) manned.set(at, (manned.get(at) ?? 0) + 1); }
    const want = Math.max(1, Math.ceil(list.length / line.length));
    for (const d of waiting) {
      const here = manned.get(d.province) ?? 0;
      if (lineSet.has(d.province) && here <= want) continue;
      // off the line, or doubled up while a stretch is empty: move to the nearest empty (or thinnest) spot
      const empty = line.filter((p) => !manned.get(p));
      const pool = empty.length ? empty : line.filter((p) => (manned.get(p) ?? 0) < want);
      if (!pool.length) continue;
      const to = pool.sort((a, b) => distanceKm(g, d.province, a) - distanceKm(g, d.province, b))[0];
      const path = landPath(game, g, state, "USA", d.province, to, true);
      if (!path || !path.length) continue;
      d.path = path;
      d.progress = 0;
      if (lineSet.has(d.province)) manned.set(d.province, here - 1);
      manned.set(to, (manned.get(to) ?? 0) + 1);
    }
  }
}

// ---------- the enemy's plans ----------
function enemyPlans(state: TheaterState, ctx: ModuleContext, g: Graph, enemy: string) {
  const game = ctx.game;
  const mine = state.divisions.filter((d) => d.owner === enemy && !d.landing && !d.path.length);
  if (!mine.length) return;
  const isFoe = (c: string) => friendsOfUs(game).has(c);
  const front = frontier(game, g, state, (c) => c === enemy, isFoe);
  const war = warBetween(game, enemy, "USA");
  const aggressive = !!war && war.attackers.includes(enemy);
  // retake our own land first, then hit weak spots, otherwise man the front
  for (const d of mine) {
    const targets = g.nb[d.province].filter((n) => isFoe(controllerOf(game, g, state, n)));
    let best: number | null = null;
    let bestScore = 0;
    for (const t of targets) {
      let defenders = state.divisions.filter((o) => o.province === t && isFoe(o.owner) && !o.landing);
      if (!defenders.length) defenders = coverOf(game, g, state, t, enemy);
      const friends = state.divisions.filter((o) => o.owner === enemy && !o.path.length && g.nb[o.province].includes(t));
      const odds = battleOdds(game, g, friends.length ? friends : [d], defenders, t).odds;
      const ownLand = g.owner[t] === enemy ? 0.35 : 0;
      const score = odds + ownLand + (aggressive ? 0.1 : -0.05) + g.value[t] * 0.02;
      // fight when the odds are good; walk into empty ground only when on the attack or taking back their own
      const go = defenders.length ? odds > 0.58 : aggressive || ownLand > 0;
      if (score > bestScore && go) { bestScore = score; best = t; }
    }
    if (best !== null && power(game, d, "attack") > 0.1 && d.org > 0.5) { d.path = [best]; d.progress = 0; continue; }
    // not on the front: go where it's thinnest
    if (!front.includes(d.province) && front.length) {
      const thin = [...front].sort((a, b) => count(state, a, enemy) - count(state, b, enemy) || distanceKm(g, d.province, a) - distanceKm(g, d.province, b))[0];
      const path = landPath(game, g, state, enemy, d.province, thin);
      if (path && path.length) d.path = path.slice(0, 12);
    }
  }
  // an island power with the sea in hand lands on our coast now and then
  if (front.length === 0 && aggressive && game.meta.day % 30 === 0) {
    const theirSea = 1 - militaryApi.getNavalSuperiority(game, enemy);
    const ready = mine.filter((d) => strengthOf(game, d) > 0.7).slice(0, 3);
    if (theirSea > 0.55 && ready.length) {
      const from = ready[0].province;
      const beaches = (g.byOwner.get("USA") ?? []).filter((p) => g.coastal[p] && isFoe(controllerOf(game, g, state, p)));
      const target = beaches.sort((a, b) => distanceKm(g, from, a) - distanceKm(g, from, b))[0];
      if (target !== undefined) {
        const days = Math.ceil(distanceKm(g, from, target) / 450) + 4;
        for (const d of ready) d.landing = { from: d.province, to: target, departDay: game.meta.day, arriveDay: game.meta.day + days };
        log(state, ctx, `${diplomacyApi.getCountryName(game, enemy)} sends a landing force toward ${g.name[target]}`);
        ctx.emit({ type: "military/battle", payload: { headline: `ENEMY FLEET SIGHTED OFF ${g.name[target].toUpperCase()}`, won: false } });
      }
    }
  }
}

const count = (state: TheaterState, p: number, owner: string) => state.divisions.filter((d) => d.province === p && d.owner === owner).length;
