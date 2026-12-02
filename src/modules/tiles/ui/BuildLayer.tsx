// building on the map: cities and buildings stand on their hexes as the art pack's sprites (the hex
// painter draws them), and build mode (the Build button or B) lets you pick a county and a hex and add
// to it from the drawer. every order is a real tiles order: the treasury pays, the clock builds.

import { useEffect, useState } from "react";
import { create } from "zustand";
import { citiesApi } from "../../cities";
import { intelApi } from "../../intel";
import { diplomacyApi } from "../../diplomacy";
import { tilesApi, type BuildKind } from "../index";
import { project, type XY } from "../../../render/geo";
import { ZOOM_LEVELS, zoomLevelName, type MapLayer, type ProvinceMap } from "../../../render/ProvinceMap";
import { mapHandle } from "../../../ui/shell/MapStage";
import { buildHook } from "../../../ui/shell/FieldCard";
import { useGameStore } from "../../../ui/store";
import type { GameState } from "../../../core";
import { Icon } from "../../../ui/kit";
import { drawTile } from "./art";
import { BuildDrawer } from "./BuildDrawer";
import { buildableAbroad, foreignEmbassySlot, foreignLevel, foreignSlots, hexAt, hexCorners, layoutFor, overLand, placeOf, type Place } from "./layout";
import { SPRITE_PX, zoomPx, type HexSprites, type HexWorld } from "../../../render/hexmap";

const CITY_K = 9; // cities show from this zoom (the County Level)
const LEVEL_K = ZOOM_LEVELS.city; // the City Level: the hexes, and every building on its own hex

// sel: the picked province; hex: the picked hex in it (City Level); hoverHex: the hex under the mouse
interface BuildUi { on: boolean; sel: number | null; hex: number | null; hover: number | null; hoverHex: number | null; set: (p: Partial<BuildUi>) => void }
export const useBuildUi = create<BuildUi>((set) => ({ on: false, sel: null, hex: null, hover: null, hoverHex: null, set: (p) => set(p) }));

// the big rail lines, drawn as soft roads between cities (skipped where the line would cross water)
const ROADS: Array<[string, string]> = [
  ["new_york", "philadelphia"], ["philadelphia", "baltimore"], ["baltimore", "washington"], ["new_york", "boston"], ["new_york", "buffalo"],
  ["buffalo", "cleveland"], ["cleveland", "chicago"], ["philadelphia", "pittsburgh"], ["pittsburgh", "cleveland"], ["pittsburgh", "cincinnati"],
  ["cincinnati", "indianapolis"], ["indianapolis", "chicago"], ["indianapolis", "st_louis"], ["chicago", "milwaukee"], ["chicago", "minneapolis"],
  ["chicago", "kansas_city"], ["st_louis", "kansas_city"], ["st_louis", "new_orleans"], ["detroit", "chicago"], ["detroit", "cleveland"],
  ["kansas_city", "los_angeles"], ["kansas_city", "san_francisco"], ["los_angeles", "san_francisco"], ["new_york", "newark"],
];

const esc = (s: string) => s.replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);
// the place to build under a point: a us county, or a province abroad we can build on
const countyAt = (map: ProvinceMap, x: number, y: number): Place | null => {
  const p = map.provinceAt(x, y), g = game();
  if (!p || !g || (p.kind !== "county" && p.kind !== "foreign")) return null;
  return placeOf(map, g, p.index);
};

function game() {
  return useGameStore.getState().game;
}

// the hexes, only in build mode at the City Level (they're invisible otherwise): open ones outlined,
// the city's tinted, the one under the mouse white, the picked one gold
function drawHexes(map: ProvinceMap, ctx: CanvasRenderingContext2D, k: number, g: GameState) {
  const ui = useBuildUi.getState(), r = tilesApi.hexSize(g);
  const [x0, y0] = map.toWorld(-80, -80), [x1, y1] = map.toWorld(map.vw + 80, map.canvas.clientHeight + 80);
  const tiles = tilesApi.getTiles(g);
  const open = new Path2D(), taken = new Path2D(), city = new Path2D();
  const add = (p: Path2D, at: XY) => { const cs = hexCorners(at, r * 0.94); p.moveTo(cs[0][0], cs[0][1]); for (const c of cs.slice(1)) p.lineTo(c[0], c[1]); p.closePath(); };
  const cityHex = new Map<number, Set<number>>();
  for (const key of Object.keys(tiles)) {
    const home = Number(key);
    if (tiles[key].annexedBy !== undefined) continue;
    for (const s of tilesApi.cityHexes(g, home)) { const set = cityHex.get(s.county) ?? new Set<number>(); set.add(s.hex); cityHex.set(s.county, set); }
  }
  for (const index of [...map.counties.map((c) => c.index), ...buildableAbroad(g)]) {
    // only the provinces on screen
    const b = map.boxOf(index);
    if (!b || b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
    const spots = tilesApi.hexes(g, index);
    if (!spots.length) continue;
    const used = new Set((tiles[index]?.items ?? []).map((b) => b.hex));
    const mine = cityHex.get(index);
    spots.forEach((at, i) => {
      if (at[0] < x0 || at[0] > x1 || at[1] < y0 || at[1] > y1) return;
      add(mine?.has(i) ? city : used.has(i) ? taken : open, at);
    });
  }
  ctx.save();
  ctx.lineWidth = 1.1 / k;
  ctx.fillStyle = "rgba(120,160,200,.12)"; ctx.fill(city);
  ctx.fillStyle = "rgba(214,173,85,.10)"; ctx.fill(taken);
  ctx.strokeStyle = "rgba(242,234,214,.32)"; ctx.stroke(open); ctx.stroke(taken); ctx.stroke(city);
  const one = (county: number | null, hex: number | null, fill: string, line: string, w: number) => {
    if (county === null || hex === null) return;
    const at = tilesApi.hexes(g, county)[hex];
    if (!at) return;
    const p = new Path2D(); add(p, at);
    ctx.fillStyle = fill; ctx.fill(p); ctx.strokeStyle = line; ctx.lineWidth = w / k; ctx.stroke(p);
  };
  if (ui.hover !== ui.sel || ui.hoverHex !== ui.hex) one(ui.hover, ui.hoverHex, "rgba(255,255,255,.12)", "rgba(242,234,214,.9)", 1.6);
  one(ui.sel, ui.hex, "rgba(214,173,85,.22)", "#d6ad55", 2.4);
  ctx.restore();
}

// ---------- the art pack's sprites (public/art/hex), one per hex ----------
// our building kinds as the pack names them, with the sizes it has (2 and 3)
const SPRITE: Partial<Record<BuildKind, [string, number[]]>> = {
  suburb: ["suburb", [2, 3]], industry: ["industrial", [2, 3]], power: ["power_plant", [2, 3]], rail: ["rail_yard", [2, 3]],
  airport: ["jet_airport", [2]], university: ["university", [3]], hospital: ["hospital", [3]], police: ["police_hq", [2]],
  stadium: ["stadium", [2, 3]], park: ["park", [3]], military: ["army_base", [2, 3]], airfield: ["airfield", [2, 3]],
  bunker: ["bunker_line", [2]], farm: ["farmland", [2, 3]], mine: ["quarry", [2, 3]], steel_mill: ["steel_mill", [2, 3]],
  research_lab: ["research_lab", [2, 3]], nuclear_center: ["nuclear_center", [2, 3]], proving_ground: ["proving_ground", [2, 3]],
};
// the ones that stand on the shore, facing the sea (def_c_<id>_<size>_<direction>)
const COAST: Partial<Record<BuildKind, string>> = { port: "harbor", shipyard: "shipyard", coastal_battery: "coastal_battery" };
// the lot under a building (grass needs none: the hex is the grass)
const GROUND: Record<string, string> = { suburb: "grass", industrial: "yard", power_plant: "yard", rail_yard: "yard", jet_airport: "grass", university: "grass", hospital: "paved", police_hq: "paved", stadium: "paved", park: "grass", army_base: "dirt", airfield: "grass", bunker_line: "dirt", farmland: "field", quarry: "dirt", steel_mill: "yard", research_lab: "grass", nuclear_center: "paved", proving_ground: "dirt" };
const pick = (i: number, n: number) => ((Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) >>> 0) % n);
// what stands on a hex, as sprite names, bottom first
function spritesFor(world: HexWorld, i: number, kind: BuildKind, big: boolean, building: boolean): string[] {
  if (building) return ["ground_dirt"];
  const coast = COAST[kind];
  if (coast) { const dir = Math.max(0, world.seaDir(i)); return [`def_c_${coast}_${big ? 3 : 2}_${dir}`]; }
  const def = SPRITE[kind];
  if (!def) return [];
  const [id, sizes] = def, size = sizes.includes(big ? 3 : 2) ? (big ? 3 : 2) : sizes[0];
  const ground = GROUND[id];
  return [...(ground && ground !== "grass" ? [`ground_${ground}`] : []), `${id}_${size}`];
}
const block = (i: number, level: number) => `def_t_${level >= 2 ? "city" : "town"}_${"abc"[pick(i, 3)]}`;

// the sprites of every city and building on screen, by hex. cities abroad too (with a spy network we
// also see their bases)
function placeSprites(map: ProvinceMap, g: GameState): HexSprites {
  const out: HexSprites = new Map(), world = map.hex;
  if (!world) return out;
  const tiles = tilesApi.getTiles(g);
  const cityXY = new Map<string, XY>();
  for (const c of citiesApi.getCities(g)) cityXY.set(c.id, project([c.lon, c.lat]));
  for (const [key, tile] of Object.entries(tiles)) {
    if (tile.annexedBy !== undefined) continue;
    const home = Number(key), c = placeOf(map, g, home);
    if (!c) continue;
    const city = tilesApi.city(g, home), at = tile.cityId ? cityXY.get(tile.cityId) ?? null : null;
    const lay = layoutFor(g, home, at, project([c.lon, c.lat]));
    for (const it of lay.items) {
      const i = world.hexAt(it.x, it.y);
      if (i < 0 || !world.isLand(i)) continue;
      if (it.center || it.key) { out.set(i, [block(i, it.center ? city.level : Math.max(1, city.level - 1))]); continue; }
      const item = it.item;
      if (!item || item.kind === "embassy_row") continue;
      out.set(i, spritesFor(world, i, item.kind, city.level >= 3 || !!item.baseId, !!(item.weeks || item.razing)));
    }
    if (city.building) { const i = world.hexAt(lay.home[0], lay.home[1]); if (i >= 0) out.set(i, ["ground_dirt"]); }
  }
  for (const c of map.worldCities) {
    if (c.owner === "USA") continue;
    const level = foreignLevel(c.pop), slots = foreignSlots(world, project([c.lon, c.lat]));
    const center = world.hexAt(...project([c.lon, c.lat]));
    if (center < 0 || !world.isLand(center)) continue;
    out.set(center, [block(center, level)]);
    const blocks = tilesApi.footprintFor(level) - 1;
    for (let n = 0; n < blocks; n++) { const i = world.hexAt(...slots[n]); if (i >= 0 && world.isLand(i)) out.set(i, [block(i, level - 1)]); }
    const net = intelApi.getNetwork(g, c.owner);
    if (net && !net.building && (c.capital || c.pop >= 1)) {
      const first = foreignEmbassySlot(c.pop) + 1;
      ([[0, "military"], [1, "airfield"]] as const).forEach(([n, kind]) => { const i = world.hexAt(...slots[first + n]); if (i >= 0 && world.isLand(i)) out.set(i, spritesFor(world, i, kind, false, false)); });
    }
    // our bases by their capital: basing rights (a treaty, or a peace term) or a puppet
    if (c.capital && hostsOurBases(g, c.owner)) {
      const first = foreignEmbassySlot(c.pop) + 3;
      ([[0, "military"], [1, "airfield"]] as const).forEach(([n, kind]) => { const at = slots[first + n]; if (!at) return; const i = world.hexAt(...at); if (i >= 0 && world.isLand(i)) out.set(i, spritesFor(world, i, kind, true, false)); });
    }
  }
  return out;
}

const hostsOurBases = (g: GameState, owner: string) => owner !== "USA" && (diplomacyApi.hasTreaty(g, "USA", owner, "basing_rights") || diplomacyApi.hasTreaty(g, "USA", owner, "puppet"));

// the sprites only change when what's built changes (or a spy network opens, or the cities abroad
// come in), not every sim day: remember them by a signature of those
let placed: { tiles: unknown; treaties: unknown; sig: string; map: HexSprites } = { tiles: null, treaties: null, sig: "", map: new Map() };
function spritesNow(map: ProvinceMap, g: GameState): HexSprites {
  const tiles = tilesApi.getTiles(g), treaties = diplomacyApi.getTreaties(g);
  if (tiles !== placed.tiles || treaties !== placed.treaties) {
    const nets = map.worldCities.length + ":" + [...new Set(map.worldCities.map((c) => c.owner))].filter((o) => { const n = intelApi.getNetwork(g, o); return n && !n.building; }).join(",");
    const levels = citiesApi.getCities(g).map((c) => tilesApi.city(g, tilesApi.countyOfCity(g, c.id)).level).join("");
    const hosts = [...new Set(map.worldCities.map((c) => c.owner))].filter((o) => hostsOurBases(g, o)).join(",");
    const sig = `${JSON.stringify(tiles)}|${nets}|${levels}|${hosts}`;
    placed = sig === placed.sig ? { ...placed, tiles, treaties } : { tiles, treaties, sig, map: placeSprites(map, g) };
  }
  return placed.map;
}

const layer: MapLayer = {
  beforeDraw(map, k) {
    const g = game();
    if (!g || !tilesApi.isActive(g) || !map.hex || zoomPx(k) < SPRITE_PX) { if (map.hexSprites.size) map.hexSprites = new Map(); return; }
    map.hexSprites = spritesNow(map, g);
  },
  drawWorld(map, ctx, k) {
    const g = game();
    if (!g || !tilesApi.isActive(g)) return;
    const ui = useBuildUi.getState();
    const tiles = tilesApi.getTiles(g);
    const close = k >= LEVEL_K;
    // build mode: gold outlines on counties with something built, white on the hovered one, gold fill on the picked one
    if (ui.on) {
      ctx.save();
      ctx.strokeStyle = "rgba(214,173,85,.35)";
      ctx.lineWidth = 1.2 / k;
      for (const key of Object.keys(tiles)) { const o = map.outlineOf(Number(key)); if (o) ctx.stroke(o); }
      const hover = placeOf(map, g, ui.hover);
      if (hover && ui.hover !== ui.sel) { ctx.fillStyle = close ? "rgba(255,255,255,.03)" : "rgba(255,255,255,.08)"; ctx.fill(hover.path); ctx.strokeStyle = "rgba(242,234,214,.85)"; ctx.lineWidth = 1.6 / k; ctx.stroke(map.outlineOf(hover.index) ?? hover.path); }
      const sel = placeOf(map, g, ui.sel);
      if (sel) {
        // the whole city is picked with it: its home and every province it took in
        for (const c of tilesApi.cityCounties(g, tilesApi.homeOf(g, sel.index))) {
          const q = placeOf(map, g, c);
          if (!q) continue;
          ctx.fillStyle = close ? "rgba(214,173,85,.06)" : c === sel.index ? "rgba(214,173,85,.16)" : "rgba(214,173,85,.08)";
          ctx.fill(q.path);
          ctx.strokeStyle = "#d6ad55"; ctx.lineWidth = (c === sel.index ? 2.6 : 1.4) / k; ctx.stroke(map.outlineOf(q.index) ?? q.path);
        }
      }
      ctx.restore();
      if (close) drawHexes(map, ctx, k, g);
    }
    if (k < CITY_K) return;
    // labels and markers go on in screen pixels so they stay sharp
    const m = ctx.getTransform(), dpr = m.a / k;
    const toS = (p: XY): XY => [(m.a * p[0] + m.e) / dpr, (m.d * p[1] + m.f) / dpr];
    const vw = map.vw, vh = ctx.canvas.height / dpr;
    const onScreen = ([x, y]: XY, pad: number) => x > -pad && y > -pad * 1.4 && x < vw + pad && y < vh + pad;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    const cityXY = new Map<string, XY>();
    for (const c of citiesApi.getCities(g)) cityXY.set(c.id, project([c.lon, c.lat]));
    if (!close) {
      // the County Level: the rail lines between the big cities
      const road = (a: XY, b: XY, w: number, col: string) => {
        const [x0, y0] = toS(a), [x1, y1] = toS(b);
        if (Math.max(x0, x1) < -50 || Math.min(x0, x1) > vw + 50 || Math.max(y0, y1) < -50 || Math.min(y0, y1) > vh + 50) return;
        const mx = (x0 + x1) / 2 + (y1 - y0) * 0.06, my = (y0 + y1) / 2 - (x1 - x0) * 0.06;
        ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
      };
      for (const [a, b] of ROADS) {
        const pa = cityXY.get(a), pb = cityXY.get(b);
        if (!pa || !pb || !overLand(map, pa, pb)) continue;
        road(pa, pb, Math.min(4.5, 1 + k * 0.03), "rgba(52,44,34,.42)");
        road(pa, pb, Math.min(2.2, 0.5 + k * 0.012), "rgba(196,182,150,.5)");
      }
      // (the cities themselves are just their names here, drawn by the map's labels)
      ctx.restore();
      return;
    }
    // the City Level: the hex painter drew the sprites; here go the sites going up and the chips
    const hexPx = (map.hex?.hw ?? 0.67) * k;
    for (const [key, tile] of Object.entries(tiles)) {
      if (tile.annexedBy !== undefined) continue;
      const home = Number(key), c = placeOf(map, g, home);
      if (!c) continue;
      const city = tilesApi.city(g, home), at = tile.cityId ? cityXY.get(tile.cityId) ?? null : null;
      const lay = layoutFor(g, home, at, project([c.lon, c.lat]));
      const marks: Array<{ x: number; y: number; weeks: number; chip: string; bad: boolean; site: boolean }> = [];
      if (city.building) { const [x, y] = toS(lay.home); marks.push({ x, y, weeks: tile.town?.weeks ?? 0, chip: "", bad: false, site: true }); }
      for (const it of lay.items) {
        const item = it.item;
        if (!item || item.kind === "embassy_row") continue;
        const [x, y] = toS([it.x, it.y]);
        if (!onScreen([x, y], 120)) continue;
        // in build mode, what its neighbors add (green) or take away (red)
        const plus = ui.on && !item.seed ? tilesApi.bonus(g, it.county, item.hex, item.kind, item.id) : null;
        marks.push({ x, y, weeks: item.weeks || item.razing || 0, chip: plus?.notes.length ? plus.notes.map((n) => n.text).join(", ") : "", bad: !!plus && plus.jobs + plus.housing + plus.fun < 0, site: !!(item.weeks || item.razing) });
      }
      for (const it of marks) {
        // a site going up: scaffolding on its dirt lot
        if (it.site) drawTile(ctx, "construction", it.x, it.y, hexPx / 2.3);
        const below = it.y + hexPx * 0.32;
        if (it.weeks) {
          ctx.font = '700 11px "Barlow Condensed", sans-serif';
          ctx.textAlign = "center";
          const label = `${it.weeks} WK`, w = ctx.measureText(label).width + 8;
          ctx.fillStyle = "rgba(14,18,23,.9)";
          ctx.fillRect(it.x - w / 2, below, w, 15);
          ctx.fillStyle = "#d6ad55";
          ctx.fillText(label, it.x, below + 11);
        }
        if (it.chip) {
          ctx.font = '600 10px Inter, sans-serif';
          ctx.textAlign = "center";
          const w = ctx.measureText(it.chip).width + 8, cy = below + (it.weeks ? 17 : 0);
          ctx.fillStyle = it.bad ? "rgba(90,24,18,.92)" : "rgba(22,52,28,.92)";
          ctx.fillRect(it.x - w / 2, cy, w, 14);
          ctx.fillStyle = it.bad ? "#f0a090" : "#a8e0a0";
          ctx.fillText(it.chip, it.x, cy + 10.5);
        }
      }
    }
    ctx.restore();
  },
  hit(map, x, y) {
    if (!useBuildUi.getState().on) return false;
    const c = countyAt(map, x, y), g = game();
    if (!c || !g) return false;
    // at the City Level a click picks the hex too
    const hex = map.cam.k >= LEVEL_K ? hexAt(g, c.index, map.toWorld(x, y)) : null;
    useBuildUi.getState().set({ sel: c.index, hex });
    map.schedule();
    return true;
  },
  hover(map, x, y) {
    const ui = useBuildUi.getState(), g = game();
    if (!ui.on || !g) return null;
    const c = countyAt(map, x, y);
    const hex = c && map.cam.k >= LEVEL_K ? hexAt(g, c.index, map.toWorld(x, y)) : null;
    if ((c?.index ?? null) !== ui.hover || hex !== ui.hoverHex) { ui.set({ hover: c?.index ?? null, hoverHex: hex }); map.schedule(); }
    if (!c) return null;
    const tile = tilesApi.getTile(g, c.index), city = tilesApi.city(g, c.index);
    const home = tilesApi.homeOf(g, c.index);
    const what = city.level ? `${city.name}, ${tilesApi.levelNames[city.level]}${home !== c.index ? " (annexed)" : ""}` : city.building ? `${city.name}, a town going up` : tile?.annexing ? "Being annexed" : tile?.items.map((b) => tilesApi.builds[b.kind].name).join(", ") || "Empty land";
    const slots = tilesApi.slots(g, c.index);
    const room = tilesApi.hexCount(g, c.index) ? `${tilesApi.used(g, c.index)} of ${slots} spots used` : "Too small for a building";
    const onHex = hex === null ? "" : (() => {
      const b = tile?.items.find((it) => it.hex === hex);
      if (b) {
        const plus = tilesApi.bonus(g, c.index, b.hex, b.kind, b.id).notes.map((n) => `<span class="${n.bad ? "bad" : "good"}">${esc(n.text)}: ${esc(n.why.toLowerCase())}</span>`).join("");
        return `<span>This spot: ${esc(b.baseId ? tilesApi.baseName(g, b.baseId) || tilesApi.builds[b.kind].name : tilesApi.builds[b.kind].name)}</span>${plus}`;
      }
      if (tilesApi.cityHexes(g, home).some((s) => s.county === c.index && s.hex === hex)) return `<span>This spot: part of ${esc(city.name)}</span>`;
      return "<span>This spot: open</span>";
    })();
    const hint = map.cam.k >= LEVEL_K ? "Click a spot to build on it" : "Click to build here. Zoom in to the City Level to pick a spot";
    return `<b>${esc(c.name)}${c.abroad ? "" : `, ${esc(c.state)}`}</b>${c.abroad ? `<span>${esc(c.where)}</span>` : ""}<span>${esc(what)}</span><span>${room}${tilesApi.coastal(g, c.index) ? ", on the water" : ""}</span>${onHex}<em>${hint}</em>`;
  },
};


// build mode lives in the cities overlay: turning one on turns on the other
const CITIES = "cities";
let before = "political"; // the overlay to go back to when build mode ends
// turn build mode on or off. fly = zoom in if you're far out (the Build button and B do; picking
// the overlay from the lens doesn't move the map)
export function setBuild(on: boolean, county: number | null = null, fly = true) {
  const map = mapHandle.map, store = useGameStore.getState();
  useBuildUi.getState().set({ on, hover: null, hoverHex: null, hex: null, sel: on ? county : null });
  document.body.classList.toggle("building", on);
  store.showCard(null);
  if (on && store.openPanel && store.openPanel !== "game") store.setOpenPanel(null);
  if (on && store.mapMode !== CITIES) { before = store.mapMode; store.setMapMode(CITIES); }
  if (!on && store.mapMode === CITIES) store.setMapMode(before === CITIES ? "political" : before);
  // build mode flies in to the City Level, where every building has its spot
  if (map && on && fly && county === null && map.cam.k < LEVEL_K / 2) map.flyToWorld(map.toWorld(map.vw / 2, map.canvas.clientHeight / 2), LEVEL_K);
  map?.schedule();
}

// the city card's "Build here": straight into build mode on that city's county
function buildHere(lon: number, lat: number, picked?: number) {
  const g = game(), map = mapHandle.map;
  if (!g || !map) return;
  const city = citiesApi.getCities(g).find((c) => Math.abs(c.lon - lon) < 0.01 && Math.abs(c.lat - lat) < 0.01);
  const county = picked ?? (city ? tilesApi.countyOfCity(g, city.id) : -1);
  setBuild(true, county >= 0 ? county : null);
  map.flyToWorld(project([lon, lat]), LEVEL_K);
}

export function BuildMode() {
  const ui = useBuildUi();
  const g = useGameStore((s) => s.game)!;
  const leftBusy = useGameStore((s) => !!s.card || (!!s.openPanel && s.openPanel !== "game"));
  const [, force] = useState(0);
  // which zoom level the map is at, for the chip by the build button
  const [level, setLevel] = useState("");
  useEffect(() => {
    const f = () => { const m = mapHandle.map; const name = m ? zoomLevelName(m.cam.k) : ""; setLevel((was) => (was === name ? was : name)); };
    mapHandle.afterDraw.add(f);
    return () => { mapHandle.afterDraw.delete(f); };
  }, []);
  useEffect(() => {
    let added: ProvinceMap | null = null;
    const attach = () => { const m = mapHandle.map; if (m && added !== m) { m.layers.push(layer); added = m; } };
    attach();
    const t = setInterval(attach, 500);
    buildHook.enter = buildHere;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useBuildUi.getState();
      if (e.key === "b" || e.key === "B") { setBuild(!s.on); force((n) => n + 1); e.preventDefault(); }
      if (e.key === "Escape" && s.on) {
        if (s.hex !== null) s.set({ hex: null });
        else if (s.sel !== null) s.set({ sel: null });
        else setBuild(false);
        mapHandle.map?.schedule();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey, true);
      if (added) added.layers = added.layers.filter((l) => l !== layer);
      buildHook.enter = null;
    };
  }, []);
  // picking the cities overlay from the lens opens build mode; picking another one closes it
  const mapMode = useGameStore((s) => s.mapMode);
  useEffect(() => {
    const on = useBuildUi.getState().on;
    if (mapMode === CITIES && !on) setBuild(true, null, false);
    if (mapMode !== CITIES && on) { useBuildUi.getState().set({ on: false, sel: null, hex: null, hover: null, hoverHex: null }); document.body.classList.remove("building"); mapHandle.map?.schedule(); }
  }, [mapMode]);
  // redraw only when something on the tiles changed (a week passing, an order), not every sim day
  const tilesSig = tilesApi.isActive(g) ? JSON.stringify(tilesApi.getTiles(g)) : "";
  useEffect(() => { mapHandle.map?.schedule(); }, [tilesSig]);

  if (!tilesApi.isActive(g)) return null;
  return (
    <>
      {/* the build button belongs to the development overlay */}
      {mapMode === CITIES && <button id="buildbtn" className="steel" aria-pressed={ui.on} title="Build on the map (B)" onClick={() => setBuild(!ui.on)}>
        <Icon name="build" />
        <b>Build</b>
        <small>B</small>
      </button>}
      {/* which of the four zoom levels the map is at: Map View, State Level, County Level, City Level */}
      {level && <span id="zoomlevel" className={`${level === "City Level" ? "on" : ""} ${mapMode === CITIES ? "" : "solo"}`} title="Map View, State Level, County Level (the hexes), City Level (buildings)">{level}</span>}
      {/* the build menu is the left drawer; it steps aside while a panel or a card has the left side */}
      <BuildDrawer open={ui.on && !leftBusy} county={ui.sel} hex={ui.hex} done={() => { useBuildUi.getState().set({ sel: null, hex: null }); mapHandle.map?.schedule(); }} />
    </>
  );
}
