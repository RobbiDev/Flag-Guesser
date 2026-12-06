// the war on the map: occupied ground in stripes, the front line along the real border in two
// colors, marching and attack arrows, landing fleets, battles, and the troops: from the County Level
// in, every stack is an animated figure standing on a hex of its county, the same size at every zoom
// (UnitOverlay.ts); further out, a counter. click one to select it (shift adds), right click a
// province to send it there. armies take whole counties, never single hexes. a coastal province across
// the sea means a landing. right click a border (the line itself) and they spread out along it as a
// front, like hoi4; hold, fortify or advance, and a front on advance fights on its own (robby asked).

import { useEffect, useState } from "react";
import { create } from "zustand";
import { theaterApi, type Division } from "../index";
import { diplomacyApi } from "../../diplomacy";
import { militaryApi } from "../../military";
import { Portrait } from "../../../ui/kit";
import { WORLD_W, project, type XY } from "../../../render/geo";
import { WATER } from "../../../render/hexmap";
import { ZOOM_LEVELS, type MapLayer, type ProvinceMap } from "../../../render/ProvinceMap";
import { mapHandle } from "../../../ui/shell/MapStage";
import { useGameStore } from "../../../ui/store";
import { politicalColor } from "../../../ui/mapkit";
import { clockApi } from "../../clock";
import type { GameState } from "../../../core";
import { UNIT_PX, UnitOverlay, type UnitMark } from "./UnitOverlay";
import { onOpen, openPeaceConference, usePeaceUi } from "./peaceUi";
import { Glide } from "./motion";

// ---------- selection (ui only, never saved) ----------
interface WarUi {
  selected: string[];
  hover: number | null; // province under the cursor while something is selected
  border: string | null; // the country whose border is under the cursor (a front order)
  set: (patch: Partial<WarUi>) => void;
}
export const useWarUi = create<WarUi>((set) => ({ selected: [], hover: null, border: null, set: (patch) => set(patch) }));

const OURS = "#3f74b0";
const ENEMY_FALLBACK = "#a8423a";
// a country's color on the map: its troops wear it, and its side of a border is banded in it
export const colorOf = (owner: string) => (owner === "USA" ? OURS : politicalColor(owner) === politicalColor("USA") ? ENEMY_FALLBACK : politicalColor(owner));

// ---------- cached view of the war, rebuilt when the game changes ----------
interface Stack { province: number; owner: string; divisions: Division[]; at: XY }
interface View {
  key: unknown;
  stacks: Stack[];
  front: { ours: number[]; theirs: number[] };
  occupied: Array<[number, string]>;
  ceded: Array<[number, string]>; // kept by a peace treaty: tinted in the new holder's color
}
let cached: View | null = null;
let lastBuild = 0;

function centerOf(game: GameState, p: number): XY {
  const g = theaterApi.graph(game)!;
  return project([g.lon[p], g.lat[p]]);
}

function viewOf(game: GameState): View | null {
  const g = theaterApi.graph(game);
  if (!g) return null;
  const key = game.modules.theater;
  const now = performance.now();
  if (cached && (cached.key === key || now - lastBuild < 200)) return cached;
  lastBuild = now;
  const divisions = theaterApi.getDivisions(game);
  const groups = new Map<string, Stack>();
  for (const d of divisions) {
    if (d.landing) continue;
    const k = `${d.province}:${d.owner}`;
    let s = groups.get(k);
    if (!s) {
      // nudge the counter toward the enemy so stacks line up on the border, like a front
      const c = centerOf(game, d.province);
      const foes = g.nb[d.province].filter((n) => theaterApi.atWar(game, d.owner, theaterApi.controller(game, n)));
      let at: XY = c;
      if (foes.length) {
        const fx = foes.reduce((t, n) => t + centerOf(game, n)[0], 0) / foes.length;
        const fy = foes.reduce((t, n) => t + centerOf(game, n)[1], 0) / foes.length;
        const dx = fx - c[0], dy = fy - c[1], len = Math.hypot(dx, dy) || 1;
        const shift = Math.min(len * 0.38, 6);
        at = [c[0] + (dx / len) * shift, c[1] + (dy / len) * shift];
      }
      s = { province: d.province, owner: d.owner, divisions: [], at };
      groups.set(k, s);
    }
    s.divisions.push(d);
  }
  cached = {
    key,
    stacks: [...groups.values()],
    front: theaterApi.front(game),
    occupied: Object.entries(theaterApi.getControlOverrides(game)).map(([k, c]) => [Number(k), c]),
    ceded: Object.entries(theaterApi.getCeded(game)).map(([k, c]) => [Number(k), c]),
  };
  return cached;
}

// ---------- drawing helpers ----------
const patterns = new Map<string, CanvasPattern>();
function stripes(ctx: CanvasRenderingContext2D, color: string): CanvasPattern | null {
  let p = patterns.get(color);
  if (!p) {
    const c = document.createElement("canvas");
    c.width = c.height = 10;
    const g = c.getContext("2d")!;
    g.strokeStyle = color;
    g.lineWidth = 3.2;
    g.beginPath();
    for (let i = -10; i <= 20; i += 10) { g.moveTo(i, 10); g.lineTo(i + 10, 0); }
    g.stroke();
    p = ctx.createPattern(c, "repeat")!;
    patterns.set(color, p);
  }
  return p;
}

function arrow(ctx: CanvasRenderingContext2D, pts: XY[], k: number, color: string, width: number, dashed = false) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const w = width / k;
  // a smooth line through the midpoints, like a drawn battle plan
  const path = new Path2D();
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    path.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const [ex, ey] = pts[pts.length - 1], [px, py] = pts[pts.length - 2];
  const ang = Math.atan2(ey - py, ex - px), head = (width * 2.6) / k;
  const tipX = ex - Math.cos(ang) * head * 0.6, tipY = ey - Math.sin(ang) * head * 0.6;
  path.lineTo(tipX, tipY);
  if (dashed) ctx.setLineDash([6 / k, 4 / k]);
  ctx.strokeStyle = "rgba(10,12,16,.7)";
  ctx.lineWidth = w + 2.4 / k;
  ctx.stroke(path);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke(path);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - Math.cos(ang - 0.5) * head, ey - Math.sin(ang - 0.5) * head);
  ctx.lineTo(ex - Math.cos(ang + 0.5) * head, ey - Math.sin(ang + 0.5) * head);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(10,12,16,.75)";
  ctx.lineWidth = 1.2 / k;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function counter(ctx: CanvasRenderingContext2D, s: Stack, game: GameState, k: number, selected: boolean) {
  const [x, y] = s.at;
  const w = 30 / k, h = 18 / k;
  const color = colorOf(s.owner);
  ctx.save();
  // the box
  ctx.fillStyle = "rgba(8,10,14,.55)";
  ctx.fillRect(x - w / 2 + 1.5 / k, y - h / 2 + 2 / k, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.lineWidth = (selected ? 2.4 : 1.2) / k;
  ctx.strokeStyle = selected ? "#ffd56a" : "rgba(10,12,16,.9)";
  ctx.strokeRect(x - w / 2, y - h / 2, w, h);
  // a nato symbol for the main kind of division in the stack
  const kind = s.divisions.some((d) => d.type === "armor") ? "armor" : s.divisions.every((d) => d.type === "artillery") ? "artillery" : "infantry";
  const sx = x - w / 2 + 3 / k, sy = y - h / 2 + 3 / k, sw = 13 / k, sh = h - 6 / k;
  ctx.strokeStyle = "#f4eedc";
  ctx.lineWidth = 1.1 / k;
  ctx.strokeRect(sx, sy, sw, sh);
  ctx.beginPath();
  if (kind === "infantry") { ctx.moveTo(sx, sy); ctx.lineTo(sx + sw, sy + sh); ctx.moveTo(sx + sw, sy); ctx.lineTo(sx, sy + sh); }
  else if (kind === "armor") ctx.ellipse(sx + sw / 2, sy + sh / 2, sw * 0.36, sh * 0.3, 0, 0, Math.PI * 2);
  else ctx.arc(sx + sw / 2, sy + sh / 2, 1.6 / k, 0, Math.PI * 2);
  ctx.stroke();
  if (kind === "artillery") { ctx.fillStyle = "#f4eedc"; ctx.fill(); }
  // how many
  ctx.fillStyle = "#fff";
  ctx.font = `700 ${10.5 / k}px Inter, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(s.divisions.length), x + w / 2 - 7 / k, y + 0.5 / k);
  // strength (green to red) and organization (brass) under the box
  const strength = s.divisions.reduce((t, d) => t + theaterApi.strength(game, d), 0) / s.divisions.length;
  const org = s.divisions.reduce((t, d) => t + d.org, 0) / s.divisions.length;
  const bw = w, by = y + h / 2 + 1.5 / k;
  ctx.fillStyle = "rgba(8,10,14,.8)";
  ctx.fillRect(x - w / 2, by, bw, 5 / k);
  ctx.fillStyle = strength > 0.66 ? "#7fbf6a" : strength > 0.33 ? "#d8b44a" : "#d0604a";
  ctx.fillRect(x - w / 2, by, bw * strength, 2.5 / k);
  ctx.fillStyle = "#d6ad55";
  ctx.fillRect(x - w / 2, by + 2.5 / k, bw * org, 2.5 / k);
  ctx.restore();
}

function crossedSwords(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, good: boolean) {
  const r = (9 + Math.sin(performance.now() / 260) * 1.2) / k;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = good ? "rgba(63,116,176,.92)" : "rgba(176,52,40,.92)";
  ctx.fill();
  ctx.strokeStyle = "#f4eedc";
  ctx.lineWidth = 1.4 / k;
  ctx.stroke();
  ctx.beginPath();
  const a = r * 0.55;
  ctx.moveTo(x - a, y - a); ctx.lineTo(x + a, y + a);
  ctx.moveTo(x + a, y - a); ctx.lineTo(x - a, y + a);
  ctx.lineWidth = 1.8 / k;
  ctx.stroke();
  ctx.restore();
}

// ---------- the troops as figures on hexes ----------
// our three kinds of division as the art pack's units
const UNIT_OF: Record<string, string> = { infantry: "infantry", armor: "medium_tank", artillery: "artillery" };
let overlay: UnitOverlay | null = null;
// figures show from the County Level in; further out the counters do
const figuresOn = (map: ProvinceMap) => !!map.hex && map.cam.k >= ZOOM_LEVELS.county;

// the hex of a county nearest a point (remembered: a big county has thousands of hexes). with
// `clear`, only hexes at least that many steps from another country's land count (if the county has
// any), so a figure never stands on the border line
const hexMemo = new Map<string, XY>();
function hexIn(map: ProvinceMap, p: number, near: XY, clear = 0): XY {
  const key = `${p}:${near[0].toFixed(2)}:${near[1].toFixed(2)}:${clear}`;
  const hit = hexMemo.get(key);
  if (hit) return hit;
  const w = map.hex!, me = w.owner[p];
  const inside = (i: number) => clearOfBorder(map, i, me, clear);
  const ranked = [...w.hexesOf(p)].map((i) => {
    const [x, y] = w.center(i), xx = x + Math.round((near[0] - x) / WORLD_W) * WORLD_W;
    return { i, at: [xx, y] as XY, d: (xx - near[0]) ** 2 + (y - near[1]) ** 2 };
  }).sort((a, b) => a.d - b.d);
  const best = (clear ? ranked.find((r) => inside(r.i)) : undefined) ?? ranked[0];
  const out = best ? best.at : near;
  if (hexMemo.size > 4000) hexMemo.clear();
  hexMemo.set(key, out);
  return out;
}
// every hex within `clear` steps of this one is the owner's land or sea (no other country's)
function clearOfBorder(map: ProvinceMap, i: number, me: string, clear: number): boolean {
  const w = map.hex!;
  let ring = [i];
  const seen = new Set(ring);
  for (let step = 0; step < clear; step++) {
    const next: number[] = [];
    for (const a of ring) for (let q = 0; q < 6; q++) {
      const b = w.neighbor(a, q);
      if (b < 0 || seen.has(b)) continue;
      seen.add(b);
      const o = w.own[b];
      if (o !== 0xffff && w.owner[o] !== me) return false;
      next.push(b);
    }
    ring = next;
  }
  return true;
}

// more spots in a county for a stack that spreads out at the City Level: hexes nearest `home`, clear of
// the border, at least `gap` map units from each other (so the figures don't overlap on screen). as many
// as fit, up to `want`; a tiny county gives just the one
const spreadMemo = new Map<string, XY[]>();
function spreadSpots(map: ProvinceMap, p: number, home: XY, want: number, gap: number): XY[] {
  const key = `${p}:${home[0].toFixed(2)}:${home[1].toFixed(2)}:${want}:${gap.toFixed(3)}`;
  const hit = spreadMemo.get(key);
  if (hit) return hit;
  const w = map.hex!, me = w.owner[p];
  const out: XY[] = [home];
  const ranked = [...w.hexesOf(p)].map((i) => {
    const [x, y] = w.center(i), xx = x + Math.round((home[0] - x) / WORLD_W) * WORLD_W;
    return { i, at: [xx, y] as XY, d: (xx - home[0]) ** 2 + (y - home[1]) ** 2 };
  }).sort((a, b) => a.d - b.d);
  for (const r of ranked) {
    if (out.length >= want) break;
    // not too far out either: within a few figure widths of the first
    if (r.d > (gap * 4) ** 2) break;
    if (out.some((q) => Math.hypot(q[0] - r.at[0], q[1] - r.at[1]) < gap)) continue;
    if (!clearOfBorder(map, r.i, me, 1)) continue;
    out.push(r.at);
  }
  if (spreadMemo.size > 2000) spreadMemo.clear();
  spreadMemo.set(key, out);
  return out;
}

// one mark per stack for the overlay: where it stands, what it plays, what it faces
let marksMemo: { key: unknown; sel: unknown; zoom: number; marks: UnitMark[] } | null = null;
// a stack's figure(s): one per stack, and at the City Level as many as its county has room for (each
// of its own kind of division where it can: tanks with tanks), so a big stack spreads out
function marksOf(map: ProvinceMap, game: GameState): UnitMark[] {
  const view = viewOf(game);
  const ui = useWarUi.getState();
  if (!view || !map.hex) return [];
  // spreading depends on the zoom: figures keep a set size on screen, hexes don't
  const city = map.cam.k >= ZOOM_LEVELS.city, zoom = city ? Math.round(Math.log2(map.cam.k) * 6) : 0;
  if (marksMemo && marksMemo.key === view && marksMemo.sel === ui.selected && marksMemo.zoom === zoom) return marksMemo.marks;
  const battles = theaterApi.getBattles(game);
  const sel = new Set(controlOn(game) ? ui.selected : []);
  const gap = (UNIT_PX * 0.85) / (city ? 2 ** (zoom / 6) : 1);
  const marks: UnitMark[] = [];
  for (const s of view.stacks) {
    // near the middle of its county, leaning a little toward the front, two hexes back from any border
    const mid = centerOf(game, s.province), lean: XY = [mid[0] + (s.at[0] - mid[0]) * 0.35, mid[1] + (s.at[1] - mid[1]) * 0.35];
    const home = hexIn(map, s.province, lean, 2);
    // how many figures: one far out; up close, as many as the county fits (up to one per division)
    const spots = city && s.divisions.length > 1 ? spreadSpots(map, s.province, home, Math.min(s.divisions.length, 12), gap) : [home];
    // the divisions sorted by kind, then cut into that many groups, as even as can be
    const order = { armor: 0, artillery: 1, infantry: 2 } as const;
    const list = [...s.divisions].sort((a, b) => order[a.type] - order[b.type] || a.id.localeCompare(b.id));
    const groups: Division[][] = spots.map(() => []);
    list.forEach((d, i) => groups[Math.floor((i * spots.length) / list.length)].push(d));
    groups.forEach((divs, gi) => {
      if (!divs.length) return;
      const kind = divs.some((d) => d.type === "armor") ? "armor" : divs.every((d) => d.type === "artillery") ? "artillery" : "infantry";
      const base = spots[gi], ids = new Set(divs.map((d) => d.id));
      // attacking wins over being attacked (two stacks can be hitting each other's counties)
      const fight = battles.find((b) => b.attackers.some((id) => ids.has(id))) ?? battles.find((b) => b.province === s.province);
      const mover = divs.find((d) => d.path.length);
      let at = base, toward: XY | null = null, clip: UnitMark["clip"] = "idle", strike: UnitMark["strike"];
      if (fight) {
        clip = "attack";
        // attackers face the county they hit and push up toward it (a third of the way, more as the
        // defense breaks); defenders face where the attack comes from
        const attacking = fight.province !== s.province;
        const from = theaterApi.getDivisions(game).find((d) => d.id === fight.attackers[0]);
        if (attacking) {
          const target = hexIn(map, fight.province, base);
          const defOrg = theaterApi.getDivisions(game).filter((d) => fight.defenders.includes(d.id)).reduce((t, d, _, a) => t + d.org / a.length, 0);
          const push = 0.3 + 0.25 * (1 - defOrg);
          // but never onto the defenders: stop a figure's width short of where they stand
          const dx = target[0] - base[0], dy = target[1] - base[1], dist = Math.hypot(dx, dy) || 1;
          const go = Math.min(dist * push, Math.max(0, dist - (UNIT_PX * 0.95) / map.cam.k));
          at = [base[0] + (dx / dist) * go, base[1] + (dy / dist) * go];
          toward = target;
          strike = { to: target, ours: s.owner === "USA" };
        } else toward = from ? centerOf(game, from.province) : null;
      } else if (mover) {
        clip = "move";
        // straight along the way to the next county (the glide smooths it frame to frame)
        const next = hexIn(map, mover.path[0], base), t = Math.max(0, Math.min(1, mover.progress));
        at = [base[0] + (next[0] - base[0]) * t, base[1] + (next[1] - base[1]) * t];
        toward = next;
      }
      const n = divs.length;
      // a figure is its lead division (the first of its group), so it keeps its identity as it moves
      const lead = [...divs].sort((a, b) => a.id.localeCompare(b.id))[0].id;
      marks.push({
        key: `${s.owner}:${lead}`, unit: UNIT_OF[kind], color: colorOf(s.owner), at, toward, clip, count: n, strike,
        strength: divs.reduce((t, d) => t + theaterApi.strength(game, d), 0) / n, org: divs.reduce((t, d) => t + d.org, 0) / n,
        selected: divs.some((d) => sel.has(d.id)), divisions: [lead, ...divs.map((d) => d.id).filter((id) => id !== lead)],
        stance: s.owner === "USA" ? divs[0].stance : undefined,
      });
    });
  }
  marksMemo = { key: view, sel: ui.selected, zoom, marks };
  return marks;
}

// the counters and orders are on in the military overlay, and always while we're at war
export function controlOn(game: GameState): boolean {
  return theaterApi.enemies(game).length > 0 || useGameStore.getState().mapMode === "military";
}

// ---------- the layer ----------
// the conference opening drops whatever troops were picked (no stray march orders over the treaty map)
onOpen.add(() => useWarUi.getState().set({ selected: [], hover: null, border: null }));

// where the counters are drawn right now (they glide), for clicks
const counterGlide = new Glide();
const counterAt = new WeakMap<Stack, XY>();
let counterClock = performance.now();

function stackAt(map: ProvinceMap, game: GameState, x: number, y: number): Stack | null {
  const view = viewOf(game);
  if (!view) return null;
  if (figuresOn(map) && overlay) {
    marksOf(map, game);
    // a figure picks just its own divisions (at the City Level a stack can be several figures)
    const m = overlay.markAt(x, y);
    if (!m) return null;
    const s = view.stacks.find((st) => st.divisions.some((d) => d.id === m.divisions[0]));
    if (!s) return null;
    const mine = new Set(m.divisions);
    return { ...s, divisions: s.divisions.filter((d) => mine.has(d.id)) };
  }
  for (const s of view.stacks) {
    const [sx, sy] = map.nearestScreen(counterAt.get(s) ?? s.at);
    if (Math.abs(sx - x) < 16 && Math.abs(sy - y) < 11) return s;
  }
  return null;
}

// the border between us and another country under a screen point: the nearest hex edge between land
// held by us (or a friend) and land held by someone else, within about 10 pixels of the cursor
function borderUnder(map: ProvinceMap, game: GameState, x: number, y: number): string | null {
  const w = map.hex;
  if (!w) return null;
  const [wx, wy] = map.toWorld(x, y);
  const i = w.hexAt(wx, wy);
  if (i < 0) return null;
  const reach = Math.max(w.hw * 0.4, 10 / map.cam.k), rings = Math.min(6, Math.ceil(reach / w.hw) + 1);
  const friends = theaterApi.friends(game);
  const holder = new Map<number, string>();
  const who = (h: number) => { const o = w.own[h]; if (o === WATER) return ""; let c = holder.get(o); if (c === undefined) { c = theaterApi.controller(game, o); holder.set(o, c); } return c; };
  let best: string | null = null, bd = reach;
  let ring = [i];
  const seen = new Set(ring);
  for (let step = 0; step <= rings && ring.length; step++) {
    const next: number[] = [];
    for (const h of ring) {
      const [cx, cy] = w.center(h), hx = cx + Math.round((wx - cx) / WORLD_W) * WORLD_W;
      const a = who(h);
      for (let q = 0; q < 6; q++) {
        const j = w.neighbor(h, q);
        if (j < 0) continue;
        if (!seen.has(j)) { seen.add(j); next.push(j); }
        if (!a || w.own[j] === w.own[h]) continue;
        const b = who(j);
        if (!b || friends.has(a) === friends.has(b)) continue;
        // distance from the cursor to this edge (its middle, a hex side long)
        const ang = (q * Math.PI) / 3, mx = hx + Math.cos(ang) * w.hw / 2, my = cy + Math.sin(ang) * w.hw / 2;
        const d = Math.hypot(wx - mx, wy - my) - w.r * 0.4;
        if (d < bd) { bd = d; best = friends.has(a) ? b : a; }
      }
    }
    ring = next;
  }
  return best;
}

// the line itself, hex edge by hex edge, between our side and theirs (map units), cached
let borderMemo: { key: unknown; enemy: string; path: Path2D } | null = null;
function borderPath(map: ProvinceMap, game: GameState, enemy: string): Path2D | null {
  const w = map.hex;
  if (!w) return null;
  const key = game.modules.theater;
  if (borderMemo && borderMemo.key === key && borderMemo.enemy === enemy) return borderMemo.path;
  const path = new Path2D();
  for (const p of theaterApi.border(game, enemy)) {
    const list = w.hexesOf(p), first = list[0];
    if (first === undefined) continue;
    const fx = w.center(first)[0];
    for (const i of list) {
      const [cx, y] = w.center(i), x = cx + Math.round((fx - cx) / WORLD_W) * WORLD_W;
      for (let k = 0; k < 6; k++) {
        const j = w.neighbor(i, k);
        if (j < 0 || w.own[j] === WATER || w.own[j] === p || theaterApi.controller(game, w.own[j]) !== enemy) continue;
        const c1 = w.corner(x, y, k), c2 = w.corner(x, y, k + 1);
        path.moveTo(c1[0], c1[1]); path.lineTo(c2[0], c2[1]);
      }
    }
  }
  borderMemo = { key, enemy, path };
  return path;
}

function provinceUnder(map: ProvinceMap, x: number, y: number): number | null {
  const p = map.provinceAt(x, y);
  if (!p) return null;
  if (p.kind === "county" || p.kind === "foreign") return p.index;
  return null;
}

const layer: MapLayer = {
  drawWorld(map, ctx, k) {
    const game = useGameStore.getState().game;
    // the peace conference has the map: no troops, arrows or front lines over the land being divided
    if (!game || usePeaceUi.getState().warId) return;
    const view = viewOf(game);
    if (!view || (!view.stacks.length && !view.occupied.length && !view.ceded.length)) return;
    const ui = useWarUi.getState();
    const control = controlOn(game);
    const day = game.meta.day;

    // occupied ground, striped in the occupier's color (not while the peace conference has the map)
    if (!usePeaceUi.getState().warId) for (const [p, c] of view.occupied) {
      const path = map.pathOf(p), box = map.boxOf(p);
      if (!path || (box && !map.inView(box))) continue;
      const pat = stripes(ctx, colorOf(c));
      if (!pat) continue;
      pat.setTransform(new DOMMatrix().scale(1 / k));
      ctx.fillStyle = pat;
      ctx.globalAlpha = 0.6;
      ctx.fill(path);
      ctx.globalAlpha = 1;
    }

    // the front line: our color on our side of the border, theirs on theirs
    if (view.front.ours.length && view.front.theirs.length) {
      const union = (list: number[]) => { const u = new Path2D(); for (const p of list) { const path = map.pathOf(p); if (path) u.addPath(path); } return u; };
      const ours = union(view.front.ours), theirs = union(view.front.theirs);
      ctx.save();
      ctx.clip(ours);
      ctx.strokeStyle = OURS;
      ctx.lineWidth = 7 / k;
      ctx.stroke(theirs);
      ctx.restore();
      ctx.save();
      ctx.clip(theirs);
      ctx.strokeStyle = ENEMY_FALLBACK;
      ctx.lineWidth = 7 / k;
      ctx.stroke(ours);
      ctx.restore();
    }

    // march and attack arrows (the troops show in every overlay; orders are given in the military one)
    for (const s of view.stacks) {
      // one arrow per destination, all the way there (divisions in a stack can be going different places)
      const byGoal = new Map<number, Division>();
      for (const d of s.divisions) if (d.path.length && !byGoal.has(d.path[d.path.length - 1])) byGoal.set(d.path[d.path.length - 1], d);
      for (const d of byGoal.values()) {
        const pts: XY[] = [s.at, ...d.path.map((p) => centerOf(game, p))];
        const attack = theaterApi.atWar(game, s.owner, theaterApi.controller(game, d.path[0]));
        const mine = s.owner === "USA" || theaterApi.friends(game).has(s.owner);
        arrow(ctx, pts, k, attack ? (mine ? "#e0a23a" : "#d0402a") : mine ? "#9fc0e6" : "#d98a7a", attack ? 5 : 3.2);
      }
    }

    // fleets at sea
    for (const d of theaterApi.getDivisions(game)) {
      if (!d.landing) continue;
      const a = centerOf(game, d.landing.from), b0 = centerOf(game, d.landing.to);
      // the short way round: the world wraps, so pick the copy of the beach nearest the port
      const b: XY = [b0[0] + (b0[0] - a[0] > WORLD_W / 2 ? -WORLD_W : a[0] - b0[0] > WORLD_W / 2 ? WORLD_W : 0), b0[1]];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.18;
      const t = Math.max(0, Math.min(1, (day - d.landing.departDay) / Math.max(1, d.landing.arriveDay - d.landing.departDay)));
      const pts: XY[] = [];
      for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push([(1 - u) ** 2 * a[0] + 2 * (1 - u) * u * mx + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * my + u * u * b[1]]); }
      arrow(ctx, pts, k, d.owner === "USA" ? "#9fc0e6" : "#d98a7a", 3, true);
      const sx = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mx + t * t * b[0], sy = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * my + t * t * b[1];
      // a little ship
      ctx.save();
      ctx.fillStyle = colorOf(d.owner);
      ctx.strokeStyle = "#f4eedc";
      ctx.lineWidth = 1 / k;
      ctx.beginPath();
      ctx.moveTo(sx - 9 / k, sy - 1 / k); ctx.lineTo(sx + 9 / k, sy - 1 / k); ctx.lineTo(sx + 6 / k, sy + 4 / k); ctx.lineTo(sx - 6 / k, sy + 4 / k); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillRect(sx - 1 / k, sy - 7 / k, 2 / k, 6 / k);
      ctx.restore();
    }

    // a border under the cursor: the front they'd spread along, in gold
    if (control && ui.selected.length && ui.border) {
      const line = borderPath(map, game, ui.border);
      if (line) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.shadowColor = "rgba(255,213,106,.9)"; ctx.shadowBlur = 10;
        ctx.strokeStyle = "rgba(255,213,106,.95)"; ctx.lineWidth = 4 / k;
        ctx.stroke(line);
        ctx.restore();
      }
    }

    // the preview for an order
    if (control && ui.selected.length && ui.hover !== null && !ui.border) {
      const preview = theaterApi.previewPath(game, ui.selected[0], ui.hover);
      const from = theaterApi.getDivisions(game).find((d) => d.id === ui.selected[0]);
      if (preview && from && !preview.blocked) arrow(ctx, [centerOf(game, from.province), ...preview.path.map((p) => centerOf(game, p))], k, "rgba(255,213,106,.85)", 3, true);
    }

    // battles
    for (const b of theaterApi.getBattles(game)) {
      const att = theaterApi.getDivisions(game).find((d) => d.id === b.attackers[0]);
      if (!att) continue;
      const a = centerOf(game, att.province), c = centerOf(game, b.province);
      const mine = att.owner === "USA";
      const odds = theaterApi.previewAttack(game, b.attackers, b.province)?.odds ?? 0.5;
      crossedSwords(ctx, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, k, mine ? odds >= 0.5 : odds < 0.5);
    }

    // the counters, further out (from the County Level the overlay draws the figures)
    const sel = new Set(control ? ui.selected : []);
    if (!figuresOn(map)) {
      // counters glide too: toward the next county as they march, into new ground as they take it
      const now = performance.now(), dt = Math.min(100, now - counterClock);
      counterClock = now;
      let moving = false;
      for (const s of view.stacks) {
        const ids = s.divisions.map((d) => d.id).sort();
        const mover = s.divisions.find((d) => d.path.length);
        let target = s.at;
        if (mover) { const n = centerOf(game, mover.path[0]), t = Math.max(0, Math.min(1, mover.progress)) * 0.8; target = [s.at[0] + (n[0] - s.at[0]) * t, s.at[1] + (n[1] - s.at[1]) * t]; }
        const gl = counterGlide.step(ids, target, dt, k, now);
        moving ||= gl.moving;
        counterAt.set(s, gl.at);
        counter(ctx, { ...s, at: gl.at }, game, k, s.divisions.some((d) => sel.has(d.id)));
      }
      if (moving) map.schedule();
    }
    // the military overlay names each army where its divisions stand, like hoi
    if (useGameStore.getState().mapMode === "military") {
      const byUnit = new Map(theaterApi.getDivisions(game).filter((d) => d.unitId && !d.landing).map((d) => [d.unitId!, d]));
      ctx.save();
      ctx.font = `700 ${12 / k}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const army of militaryApi.getArmies(game)) {
        const list = army.unitIds.map((id) => byUnit.get(id)).filter((d): d is Division => !!d);
        if (!list.length) continue;
        // over the army's biggest stack
        const count = new Map<number, number>();
        for (const d of list) count.set(d.province, (count.get(d.province) ?? 0) + 1);
        const main = [...count].sort((p, q) => q[1] - p[1] || p[0] - q[0])[0][0];
        const stack = view.stacks.find((st) => st.province === main && st.owner === "USA");
        const mark = stack && figuresOn(map) ? marksOf(map, game).find((m) => stack.divisions.some((d) => d.id === m.divisions[0])) : null;
        const [x, y0] = mark ? mark.at : stack ? stack.at : centerOf(game, main), y = y0 - (mark ? 78 : 40) / k;
        const text = army.name.toUpperCase(), w = ctx.measureText(text).width + 12 / k;
        ctx.fillStyle = "rgba(14,18,23,.85)";
        ctx.fillRect(x - w / 2, y - 8 / k, w, 16 / k);
        ctx.strokeStyle = "rgba(214,173,85,.8)";
        ctx.lineWidth = 1 / k;
        ctx.strokeRect(x - w / 2, y - 8 / k, w, 16 / k);
        ctx.fillStyle = "#e9dcb4";
        ctx.fillText(text, x, y + 0.5 / k);
      }
      ctx.restore();
    }
    if (theaterApi.getBattles(game).length || theaterApi.getDivisions(game).some((d) => d.landing)) map.schedule();
  },

  hit(map, x, y, e) {
    const game = useGameStore.getState().game;
    if (!game || usePeaceUi.getState().warId) return false;
    const ui = useWarUi.getState();
    const s = stackAt(map, game, x, y);
    // clicking our troops anywhere opens the military overlay with them selected
    if (s && s.owner === "USA" && !controlOn(game)) {
      useGameStore.getState().setMapMode("military");
      ui.set({ selected: s.divisions.map((d) => d.id) });
      map.schedule();
      return true;
    }
    if (!controlOn(game)) return false;
    if (s && s.owner === "USA") {
      const ids = s.divisions.map((d) => d.id);
      ui.set({ selected: e?.shift ? [...new Set([...ui.selected, ...ids])] : ids });
      map.schedule();
      return true;
    }
    if (ui.selected.length) { ui.set({ selected: [], hover: null }); map.schedule(); return true; }
    return false;
  },

  rightClick(map, x, y) {
    const store = useGameStore.getState();
    const game = store.game;
    const ui = useWarUi.getState();
    if (!game || !ui.selected.length || !controlOn(game) || usePeaceUi.getState().warId) return false;
    const enemy = borderUnder(map, game, x, y);
    if (enemy) {
      const n = ui.selected.length;
      store.order({ type: "theater/front", divisionIds: ui.selected, enemy }, `Front along the ${diplomacyApi.getCountryName(game, enemy)} border (${n} division${n > 1 ? "s" : ""})`);
      ui.set({ selected: [], hover: null, border: null });
      map.schedule();
      return true;
    }
    const p = provinceUnder(map, x, y);
    if (p === null) return true;
    const g = theaterApi.graph(game)!;
    const preview = theaterApi.previewPath(game, ui.selected[0], p);
    if (!preview) { store.showToast("No way there"); return true; }
    if (preview.blocked) { store.showToast(`The navy can't cover that landing: we hold ${Math.round((preview.sea ?? 0) * 100)}% of the sea, 40% needed`); return true; }
    const holder = theaterApi.controller(game, p);
    const verb = preview.landing ? "Landing ordered at" : theaterApi.atWar(game, "USA", holder) ? "Attack on" : "Moving to";
    store.order({ type: "theater/move", divisionIds: ui.selected, to: p }, `${verb} ${g.name[p]} (${ui.selected.length} division${ui.selected.length > 1 ? "s" : ""})`);
    // the order is given: let go of them, so the next click doesn't send them again
    ui.set({ selected: [], hover: null });
    map.schedule();
    return true;
  },

  hover(map, x, y) {
    const game = useGameStore.getState().game;
    if (!game || usePeaceUi.getState().warId) return null;
    const ui = useWarUi.getState();
    const control = controlOn(game);
    const s = stackAt(map, game, x, y);
    if (s) {
      const name = diplomacyApi.getCountryName(game, s.owner);
      const g = theaterApi.graph(game)!;
      const str = Math.round((s.divisions.reduce((t, d) => t + theaterApi.strength(game, d), 0) / s.divisions.length) * 100);
      const org = Math.round((s.divisions.reduce((t, d) => t + d.org, 0) / s.divisions.length) * 100);
      return `<b>${s.divisions.length} ${name} division${s.divisions.length > 1 ? "s" : ""}</b><span>${g.name[s.province]}. Strength ${str}%, organization ${org}%</span><em>${s.owner !== "USA" ? s.divisions.map((d) => d.name).slice(0, 2).join(", ") : control ? "Click to select, shift adds" : "Click to give orders (military overlay)"}</em>`;
    }
    if (!control || !ui.selected.length) { if (ui.border) { ui.set({ border: null }); map.schedule(); } return null; }
    const enemy = borderUnder(map, game, x, y);
    if (enemy !== ui.border) { ui.set({ border: enemy }); map.schedule(); }
    if (enemy) {
      const n = ui.selected.length, war = theaterApi.atWar(game, "USA", enemy), name = diplomacyApi.getCountryName(game, enemy);
      return `<b>Front: the ${name} border</b><span>Spread ${n} division${n > 1 ? "s" : ""} evenly along it${war ? "" : ", a watch in peacetime"}</span><em>Right click. Then Hold, Fortify${war ? " or Advance" : ""}</em>`;
    }
    const p = provinceUnder(map, x, y);
    if (p !== ui.hover) { ui.set({ hover: p }); map.schedule(); }
    if (p === null) return null;
    const g = theaterApi.graph(game)!;
    const preview = theaterApi.previewPath(game, ui.selected[0], p);
    if (!preview) return `<b>${g.name[p]}</b><em>No way there</em>`;
    const holder = theaterApi.controller(game, p);
    if (preview.landing && preview.blocked) return `<b>Land in ${g.name[p]}</b><span>We hold ${Math.round((preview.sea ?? 0) * 100)}% of the sea, 40% needed</span><em>Build ships or sink theirs first</em>`;
    if (preview.landing) return `<b>Land in ${g.name[p]}</b><span>About ${preview.days} days at sea, ${Math.round((preview.sea ?? 1) * 100)}% of the sea is ours</span><em>Right click to send the fleet</em>`;
    if (theaterApi.atWar(game, "USA", holder)) {
      const odds = theaterApi.previewAttack(game, ui.selected, p);
      const pct = Math.round((odds?.odds ?? 1) * 100);
      return `<b>Attack ${g.name[p]}</b><span>${odds?.defenders ? `${odds.defenders} defending, ${odds.terrain}` : `Undefended, ${odds?.terrain ?? ""}`}</span><em>${odds?.defenders ? `${pct}% to win` : "Walk in and take it"}, right click</em>`;
    }
    return `<b>Move to ${g.name[p]}</b><span>${preview.path.length} province${preview.path.length === 1 ? "" : "s"} away</span><em>Right click to march</em>`;
  },
};

// the three stances (like hoi4): what a division does once it stands on its front
const STANCES = [
  { id: "hold", label: "Hold", key: "H", hint: "Stand and dig in as usual. On a front they stay spread along it as it moves" },
  { id: "fortify", label: "Fortify", key: "F", hint: "Dig in deep: entrenchment builds twice as fast and up to 80%. They never attack" },
  { id: "advance", label: "Advance", key: "A", hint: "Push on alone: they attack where the odds are good and take empty ground. Barely dug in" },
] as const;

// ---------- the forces panel, bottom left ----------
export function WarMap() {
  const game = useGameStore((s) => s.game)!;
  const selected = useWarUi((s) => s.selected);
  const set = useWarUi((s) => s.set);
  const [, force] = useState(0);
  useEffect(() => {
    let added: ProvinceMap | null = null;
    const attach = () => {
      const m = mapHandle.map;
      if (!m || added === m) return;
      m.layers.push(layer);
      added = m;
      // the animated troops, on their own canvas over this map
      overlay?.destroy();
      overlay = new UnitOverlay(m, () => {
        const g = useGameStore.getState().game!, st = useGameStore.getState();
        const on = figuresOn(m) && !!g && !usePeaceUi.getState().warId;
        return {
          marks: on ? marksOf(m, g) : [], on,
          era: clockApi.getDate(g).year >= 1985 ? "modern" : "ww2",
          paused: st.paused,
          alive: new Set(theaterApi.getDivisions(g).map((d) => d.id)),
        };
      });
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).mandateTroops = overlay;
    };
    attach();
    const t = setInterval(attach, 500);
    // the troops redraw right after the map, so they never lag the camera
    const after = () => overlay?.draw();
    mapHandle.afterDraw.add(after);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && useWarUi.getState().selected.length) { useWarUi.getState().set({ selected: [], hover: null }); e.stopImmediatePropagation(); mapHandle.map?.schedule(); force((n) => n + 1); }
      const st = STANCES.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      const sel = useWarUi.getState().selected;
      if (st && sel.length && !(e.target instanceof HTMLInputElement) && !e.metaKey && !e.ctrlKey && (st.id !== "advance" || theaterApi.enemies(useGameStore.getState().game!).length)) {
        useGameStore.getState().order({ type: "theater/stance", divisionIds: sel, stance: st.id }, `${st.label}: ${sel.length} division${sel.length === 1 ? "" : "s"}`);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => { clearInterval(t); mapHandle.afterDraw.delete(after); overlay?.destroy(); overlay = null; window.removeEventListener("keydown", onKey, true); if (added) added.layers = added.layers.filter((l) => l !== layer); };
  }, []);

  const conferenceOpen = usePeaceUi((s) => !!s.warId);
  const mapMode = useGameStore((s) => s.mapMode);
  // leaving the overlay in peacetime drops the selection
  useEffect(() => { if (mapMode !== "military" && !theaterApi.enemies(useGameStore.getState().game!).length) { set({ selected: [], hover: null }); mapHandle.map?.schedule(); } }, [mapMode, set]);

  const enemies = theaterApi.enemies(game);
  const all = theaterApi.getDivisions(game);
  const ours = all.filter((d) => d.owner === "USA");
  const live = new Set(ours.map((d) => d.id));
  const sel = selected.filter((id) => live.has(id));
  if (!controlOn(game) || !ours.length || conferenceOpen) return null;
  const chosen = ours.filter((d) => sel.includes(d.id));
  const avg = (list: Division[], f: (d: Division) => number) => (list.length ? list.reduce((t, d) => t + f(d), 0) / list.length : 0);
  const list = chosen.length ? chosen : ours;
  const order = useGameStore.getState().order;
  const battles = theaterApi.getBattles(game);
  const log = theaterApi.getLog(game).slice(-2).reverse();
  // armies: the war department's armies, made of the divisions on the map
  const byUnit = new Map(ours.filter((d) => d.unitId).map((d) => [d.unitId!, d]));
  const armies = militaryApi.getArmies(game).map((a) => ({ army: a, divisions: a.unitIds.map((id) => byUnit.get(id)).filter((d): d is Division => !!d) }));
  const inArmy = new Set(armies.flatMap((a) => a.divisions.map((d) => d.id)));
  const loose = ours.filter((d) => !inArmy.has(d.id));
  const pick = (list: Division[]) => { set({ selected: list.filter((d) => !d.landing).map((d) => d.id) }); mapHandle.map?.schedule(); };
  const fronted = ours.filter((d) => d.front).length;
  return (
    <>
    {mapMode === "military" && <ArmyBar armies={armies} loose={loose} selected={sel} pick={pick} />}
    <section id="warpanel" className="steel" aria-label="Forces">
      <div className="wp-head">
        <b>{chosen.length ? `${chosen.length} selected` : enemies.length ? "Forces in the field" : "The Army"}</b>
        <span>{ours.length} divisions{enemies.length ? ` · ${all.length - ours.length} enemy · ${battles.length} battle${battles.length === 1 ? "" : "s"}` : " · at peace"}</span>
      </div>
      <div className="wp-bars">
        <div><span>Strength</span><i><b style={{ width: `${Math.round(avg(list, (d) => theaterApi.strength(game, d)) * 100)}%` }} /></i></div>
        <div><span>Organization</span><i><b className="org" style={{ width: `${Math.round(avg(list, (d) => d.org) * 100)}%` }} /></i></div>
      </div>
      <div className="wp-acts">
        {!chosen.length && <button onClick={() => pick(ours)}>Select all</button>}
        {chosen.length > 0 && <button onClick={() => order({ type: "military/create_army", unitIds: chosen.map((d) => d.unitId).filter(Boolean) }, `New army of ${chosen.length} division${chosen.length === 1 ? "" : "s"}`)}>Form army</button>}
        {chosen.length > 0 && STANCES.filter((st) => st.id !== "advance" || enemies.length).map((st) => (
          <button key={st.id} className={chosen.every((d) => d.stance === st.id) ? "on" : ""} title={st.hint}
            onClick={() => order({ type: "theater/stance", divisionIds: sel, stance: st.id }, `${st.label}: ${chosen.length} division${chosen.length === 1 ? "" : "s"}`)}>
            {st.label} <small>{st.key}</small>
          </button>
        ))}
        {enemies.map((e) => (
          <button key={e} className="invade" title={`${chosen.length ? "These divisions" : "Every division"} spread along the ${diplomacyApi.getCountryName(game, e)} front and push on their own. Step in any time`}
            onClick={() => order({ type: "theater/invade", divisionIds: chosen.length ? sel : undefined, enemy: e }, `Invade ${diplomacyApi.getCountryName(game, e)}: the generals have it`)}>
            Invade {diplomacyApi.getCountryName(game, e)}
          </button>
        ))}
        {!chosen.length && diplomacyApi.getWarsOf(game, "USA").map((w) => (
          <button key={w.id} className={w.capitulated ? "invade" : ""} title="Draw the peace on the map: provinces to take, military zones, the rest of the country, treaties"
            onClick={() => openPeaceConference(w.id)}>{w.capitulated ? "Write the peace" : "Peace talks"}</button>
        ))}
        {chosen.length > 0 && <button onClick={() => { set({ selected: [], hover: null }); mapHandle.map?.schedule(); }}>Clear <small>Esc</small></button>}
      </div>
      <p className="wp-hint">{chosen.length ? "Right click a border line to spread them along it as a front, or a province to send them there (that takes them off their front). Across the sea to a coast is a landing." : fronted ? `${fronted} division${fronted === 1 ? "" : "s"} on fronts, run by the generals. Click a counter or an army to step in.` : "Click a counter or an army to select it. Shift adds more."}</p>
      {log.map((l, i) => <p key={i} className="wp-log">{l.text}</p>)}
    </section>
    </>
  );
}

// ---------- the army bar, bottom of the military overlay (like hoi) ----------
// one card per army: its general, how many divisions out of 24, strength and organization. click a
// card to select the army, the portrait to pick its general; the + card forms a new army
const ARMY_CAP = 24;
function ArmyBar({ armies, loose, selected, pick }: { armies: Array<{ army: { id: string; name: string; generalId: string | null }; divisions: Division[] }>; loose: Division[]; selected: string[]; pick: (list: Division[]) => void }) {
  const game = useGameStore((s) => s.game)!;
  const order = useGameStore((s) => s.order);
  const [picking, setPicking] = useState<string | null>(null);
  const generals = militaryApi.getGenerals(game);
  const taken = new Set(militaryApi.getArmies(game).map((a) => a.generalId).filter(Boolean));
  const avg = (list: Division[], f: (d: Division) => number) => (list.length ? list.reduce((t, d) => t + f(d), 0) / list.length : 0);
  const isSel = (list: Division[]) => list.length > 0 && list.every((d) => selected.includes(d.id));
  const moving = (list: Division[]) => list.some((d) => d.path.length || d.landing);
  const chosen = selected.length ? theaterApi.getDivisions(game).filter((d) => selected.includes(d.id) && d.unitId) : [];
  const card = (key: string, name: string, general: { id: string; name: string } | null, list: Division[], armyId: string | null) => (
    <div key={key} className={`ab-card ${isSel(list) ? "on" : ""}`}>
      <div className="ab-top">
        <span className={`ab-state ${moving(list) ? "moving" : "hold"}`} title={moving(list) ? "On the move" : "Holding"} />
        <b title={name}>{name}</b>
        {armyId && <button className="ab-x" title="Disband this army (its divisions stay)" onClick={() => order({ type: "military/disband_army", armyId }, `Disbanded the ${name}`)}>×</button>}
      </div>
      <button className="ab-face" title={armyId ? (general ? `${general.name}. Click to change the commander` : "No commander. Click to pick one") : "Divisions in no army"}
        onClick={() => (armyId ? setPicking(picking === armyId ? null : armyId) : pick(list))}>
        {general ? <Portrait name={general.name} /> : <span className="ab-empty">+</span>}
      </button>
      <button className="ab-count" disabled={!list.length} onClick={() => pick(list)}>
        <span>{list.length}/{ARMY_CAP}</span>
        <i><b style={{ width: `${Math.round(avg(list, (d) => theaterApi.strength(game, d)) * 100)}%` }} /></i>
        <i><b className="org" style={{ width: `${Math.round(avg(list, (d) => d.org) * 100)}%` }} /></i>
      </button>
      {picking === armyId && armyId && (
        <div className="ab-pick">
          <div className="h">Commander</div>
          {generals.map((g) => (
            <button key={g.id} disabled={taken.has(g.id) && general?.id !== g.id} onClick={() => { order({ type: "military/set_general", armyId, generalId: g.id }, `${g.name} takes the ${name}`); setPicking(null); }}>
              <Portrait name={g.name} />
              <span><b>{g.name}</b><small>{taken.has(g.id) && general?.id !== g.id ? "Commands another army" : `${g.age}, ${(g.traits ?? []).slice(0, 2).join(", ") || "no traits"}`}</small></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
  return (
    <nav id="armybar" aria-label="Armies">
      {armies.map(({ army, divisions }) => card(army.id, army.name, generals.find((g) => g.id === army.generalId) ?? null, divisions, army.id))}
      {loose.length > 0 && card("loose", armies.length ? "No army" : "All divisions", null, loose, null)}
      <button className="ab-new" title={chosen.length ? `Form an army from the ${chosen.length} selected` : "Form a new, empty army"}
        onClick={() => order({ type: "military/create_army", unitIds: chosen.map((d) => d.unitId!) }, chosen.length ? `New army of ${chosen.length} division${chosen.length === 1 ? "" : "s"}` : "New army")}>
        <span>+</span><small>{chosen.length ? "Army from selection" : "New army"}</small>
      </button>
    </nav>
  );
}
