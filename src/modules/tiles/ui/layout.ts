// where things go inside a city, on the map. every province is filled with invisible hexes (the
// tiles module knows where), one building on each. a city covers the hexes nearest its real spot:
// its downtown on the first, town blocks and houses on the rest. a city too small for a hex of its
// own (washington) keeps its downtown on its real spot and spreads over the provinces it took in.
// render only.

import type { GameState } from "../../../core";
import { WORLD_W, project, type XY } from "../../../render/geo";
import type { ProvinceMap } from "../../../render/ProvinceMap";
import type { HexWorld } from "../../../render/hexmap";
import { tilesApi, type Building } from "../index";
import { theaterApi } from "../../theater";
import { diplomacyApi } from "../../diplomacy";
import { territoryApi } from "../../territory";

// a place to build: a us county, or a province abroad we can build on (land we took, a military
// zone, a puppet's land). the build mode and its drawer work on these
export interface Place { index: number; name: string; state: string; where: string; lon: number; lat: number; path: Path2D; abroad: boolean }
export function placeOf(map: ProvinceMap, g: GameState, index: number | null): Place | null {
  if (index === null) return null;
  const c = map.counties[index];
  if (c) return { index, name: c.name, state: c.state, where: territoryApi.getStateName(g, territoryApi.resolve(g, c.state)), lon: c.lon, lat: c.lat, path: c.path, abroad: false };
  const ground = tilesApi.ground(g, index), graph = theaterApi.graph(g), path = map.pathOf(index);
  if (!ground || !graph || !path) return null;
  const country = diplomacyApi.getCountryName(g, graph.owner[index]);
  const where = ground === "zone" ? `Our military zone in ${country}` : ground === "puppet" ? `${country}, our puppet` : `Taken from ${country}`;
  return { index, name: graph.name[index], state: "", where, lon: graph.lon[index], lat: graph.lat[index], path, abroad: true };
}
// every province abroad we can build on (remembered while the war map and treaties stay the same)
let abroadMemo: { key: unknown; treaties: unknown; dip: string; out: number[] } | null = null;
export function buildableAbroad(g: GameState): number[] {
  const graph = theaterApi.graph(g);
  if (!graph) return [];
  const key = g.modules.theater, treaties = diplomacyApi.getTreaties(g);
  const dip = diplomacyApi.getCountries(g).filter((c) => c.controller === "USA" && c.id !== "USA").map((c) => c.id).join(",");
  if (abroadMemo && abroadMemo.key === key && abroadMemo.treaties === treaties && abroadMemo.dip === dip) return abroadMemo.out;
  const out: number[] = [];
  for (let p = graph.counties; p < graph.count; p++) if (tilesApi.ground(g, p)) out.push(p);
  abroadMemo = { key, treaties, dip, out };
  return out;
}

export interface Placed {
  x: number;
  y: number;
  key?: string; // sprawl sprite
  center?: boolean; // the city's downtown
  item?: Building;
  county: number;
}

// a hex's corners, pointy-top, around its middle
export function hexCorners([x, y]: XY, r: number): XY[] {
  const out: XY[] = [];
  for (let i = 0; i < 6; i++) { const a = ((60 * i - 30) * Math.PI) / 180; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return out;
}

// the downtown spot of the city whose home province this is, or null for open land
export function downtownOf(game: GameState, home: number, cityAt: XY | null): XY | null {
  const level = tilesApi.city(game, home).level;
  if (!level) return null;
  const under = tilesApi.cityHexes(game, home);
  const own = under.find((s) => s.county === home);
  if (own) return tilesApi.hexes(game, home)[own.hex];
  if (cityAt) return cityAt;
  return under[0] ? tilesApi.hexes(game, under[0].county)[under[0].hex] : null;
}

// everything on one city's (or one open province's) hexes
export function layoutFor(game: GameState, home: number, cityAt: XY | null, fallback: XY): { home: XY; items: Placed[] } {
  const out: Placed[] = [];
  const level = tilesApi.city(game, home).level;
  const down = downtownOf(game, home, cityAt);
  if (down) out.push({ center: true, x: down[0], y: down[1], county: home });
  // the rest of the city's hexes: blocks near the middle, houses further out
  tilesApi.cityHexes(game, home).forEach((s, i) => {
    const [x, y] = tilesApi.hexes(game, s.county)[s.hex];
    if (down && x === down[0] && y === down[1]) return;
    const key = i < 4 && level > 1 ? `blocks${level}${i % 3}` : `houses${(i + level) % 4}`;
    out.push({ key, x, y, county: s.county });
  });
  const at = down ?? fallback;
  for (const county of tilesApi.cityCounties(game, home)) {
    const tile = tilesApi.getTile(game, county);
    if (!tile) continue;
    const spots = tilesApi.hexes(game, county);
    tile.items.forEach((item, i) => {
      const spot = item.hex !== undefined ? spots[item.hex] : undefined;
      if (spot) { out.push({ item, x: spot[0], y: spot[1], county }); return; }
      // no hex for it (a base in a full province): just outside town
      const a = i * 2.4, r = tilesApi.hexSize(game) * 2.2;
      out.push({ item, x: at[0] + Math.cos(a) * r, y: at[1] + Math.sin(a) * r * 0.7, county });
    });
  }
  return { home: at, items: out };
}

// the spot a lon/lat stands on, in map units
export const spotOf = (lon: number, lat: number): XY => project([lon, lat]);

// the hex under a map point in a province, if any
export function hexAt(game: GameState, county: number, [x, y]: XY): number | null {
  const r = tilesApi.hexSize(game);
  let best: number | null = null, bestD = r * 0.95;
  tilesApi.hexes(game, county).forEach(([hx, hy], i) => { const d = Math.hypot(hx - x, hy - y); if (d < bestD) { bestD = d; best = i; } });
  return best;
}

// does a straight road between two points stay on land? checked once per pair and remembered
const landLine = new Map<string, boolean>();
export function overLand(map: ProvinceMap, a: XY, b: XY): boolean {
  if (!map.hex) return true;
  const key = `${a.join()}:${b.join()}`;
  const known = landLine.get(key);
  if (known !== undefined) return known;
  let ok = true;
  for (let i = 1; i < 20 && ok; i++) ok = map.landAt(a[0] + (b[0] - a[0]) * (i / 20), a[1] + (b[1] - a[1]) * (i / 20));
  landLine.set(key, ok);
  return ok;
}

// how big the art is on screen, at every zoom: a building's ground fits inside its hex at the City
// Level (drawTile's size; the ground of a tile is about 2.3 times this wide)
export const TILE_PX = 54;

// a city abroad: its downtown on the hex it stands on, then the six hexes around that, then the twelve
// around those (on the world grid). its blocks and houses take the first few, the embassy the next,
// and (with a spy network) its army base and airfield the two after that
export function foreignSlots(world: HexWorld, at: XY): XY[] {
  const i = world.hexAt(at[0], at[1]);
  if (i < 0) return [];
  // in the same world copy as the city
  const near = (j: number): XY => { const [x, y] = world.center(j); return [x + Math.round((at[0] - x) / WORLD_W) * WORLD_W, y]; };
  const ring: number[] = [];
  for (let k = 0; k < 6; k++) ring.push(world.neighbor(i, k));
  for (let k = 0; k < 6; k++) { const a = world.neighbor(i, k); ring.push(world.neighbor(a, k), world.neighbor(a, (k + 1) % 6)); }
  return ring.filter((j) => j >= 0).map(near);
}
export const foreignLevel = (pop: number) => (pop >= 5 ? 5 : pop >= 1.5 ? 4 : pop >= 0.6 ? 3 : pop >= 0.25 ? 2 : 1);
// which of a foreign city's slots its embassy takes: right after its blocks and houses
export const foreignEmbassySlot = (pop: number) => tilesApi.footprintFor(foreignLevel(pop)) - 1;
