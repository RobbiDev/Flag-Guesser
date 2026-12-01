// every us county is a tile. a tile can hold a city (one of the big cities, or a town you found)
// and buildings, one on each of its hexes. a city can take in the provinces next to it (annex), and
// then their hexes are the city's too. only counties with something on them are stored.

import type { GameState, InitContext } from "../../core";
import { citiesApi } from "../cities";
import { militaryApi } from "../military";
import { diplomacyApi } from "../diplomacy";
import { graphForScenario, type Graph } from "../theater";
import { BUILDS, MIN_FREE, footprintFor, levelOf, type BuildKind } from "./data";
import { gridForScenario, gridOf, toMap, type HexGrid, type XY } from "./hexes";

export interface Building {
  id: number;
  kind: BuildKind;
  weeks: number; // weeks of building left, 0 = standing
  razing?: number; // weeks until it's torn down
  seed?: boolean; // there at the start: already counted in the economy, so it adds nothing new
  baseId?: string; // a military base of the war department (it runs the base; this is how it looks on the map)
  hex?: number; // which of the county's hexes it stands on (none: it didn't fit, and stands just outside town)
}

export interface Tile {
  cityId?: string; // one of the cities module's cities sits here
  town?: { name: string; people: number; weeks: number; founded: number }; // a town you founded (people in thousands)
  items: Building[];
  annexedBy?: number; // part of the city whose home province is this one
  annexing?: { by: number; weeks: number }; // being taken in by that city
}

export interface TilesState {
  tiles: Record<string, Tile>; // county index in the war graph -> tile
  nextId: number;
  sourceKeys: string[]; // population sources this module has set, so they can be cleared
}

// the county a city sits in: the nearest county middle in its state
export function homeCounty(g: Graph, stateId: string, lon: number, lat: number): number {
  let best = -1, bestD = Infinity;
  const k = Math.cos((lat * Math.PI) / 180);
  for (let i = 0; i < g.counties; i++) {
    if (g.state[i] !== stateId) continue;
    const d = ((g.lon[i] - lon) * k) ** 2 + (g.lat[i] - lat) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function nearest(g: Graph, from: number, n: number): number[] {
  const k = Math.cos((g.lat[from] * Math.PI) / 180);
  const list: Array<[number, number]> = [];
  for (let i = 0; i < g.counties; i++) {
    if (i === from) continue;
    const d = ((g.lon[i] - g.lon[from]) * k) ** 2 + ((g.lat[i] - g.lat[from]) * 1.3) ** 2;
    if (d < 6) list.push([i, d]);
  }
  return list.sort((a, b) => a[1] - b[1] || a[0] - b[0]).slice(0, n).map((x) => x[0]);
}

// ---------- hexes and spots ----------

// the provinces a city holds: its home and every province it took in
export function cityCounties(tiles: Record<string, Tile>, home: number): number[] {
  const out = [home];
  for (const [key, t] of Object.entries(tiles)) if (t.annexedBy === home) out.push(Number(key));
  return out;
}
// the province whose city this one belongs to (itself unless annexed)
export const homeOf = (tiles: Record<string, Tile>, county: number) => tiles[county]?.annexedBy ?? county;

// where a city stands: its real spot, or the middle of its province for a town you founded
export function citySpot(g: Graph, grid: HexGrid, county: number, at: { lon: number; lat: number } | null): XY {
  if (at) return toMap(at.lon, at.lat);
  return grid.spots[county]?.[0] ?? toMap(g.lon[county], g.lat[county]);
}

export interface Spot { county: number; hex: number }
const usedHexes = (tile: Tile | undefined) => new Set((tile?.items ?? []).map((b) => b.hex).filter((h): h is number => h !== undefined));

// the hexes a city covers: the ones nearest its spot, across all its provinces, that no building stands on
export function footprint(grid: HexGrid, tiles: Record<string, Tile>, home: number, level: number, spot: XY): Spot[] {
  const want = footprintFor(level);
  if (!want) return [];
  const list: Array<Spot & { d: number }> = [];
  for (const county of cityCounties(tiles, home)) {
    if (tiles[county]?.annexing) continue;
    const used = usedHexes(tiles[county]);
    (grid.spots[county] ?? []).forEach(([x, y], hex) => { if (!used.has(hex)) list.push({ county, hex, d: Math.hypot(x - spot[0], y - spot[1]) }); });
  }
  return list.sort((a, b) => a.d - b.d || a.county - b.county || a.hex - b.hex).slice(0, want).map(({ county, hex }) => ({ county, hex }));
}

// a county's hexes nobody uses yet: no building on it and not under its city, nearest its middle first
export function freeHexes(grid: HexGrid, tiles: Record<string, Tile>, county: number, city: Spot[]): number[] {
  const used = usedHexes(tiles[county]);
  for (const s of city) if (s.county === county) used.add(s.hex);
  const out: number[] = [];
  for (let i = 0; i < (grid.spots[county]?.length ?? 0); i++) if (!used.has(i)) out.push(i);
  return out;
}

// the starting map: each big city in its county with districts in town, and farms, factories,
// suburbs, quarries and bases in the counties around it. a city too small for its own hexes takes in
// the provinces next to it first
export function initTilesState({ scenario, game }: InitContext): TilesState {
  const state: TilesState = { tiles: {}, nextId: 1, sourceKeys: [] };
  const g = graphForScenario(scenario);
  const grid = gridForScenario(scenario);
  if (!g || !grid) return state;
  const annexSeeds = (scenario.data.tiles as { annex?: Record<string, string[]> } | undefined)?.annex ?? {};
  const cities = citiesApi.getCities(game);
  // every city on its home province first, so none annexes another's
  const homes = new Map<string, number>();
  for (const city of cities) {
    const home = homeCounty(g, city.stateId, city.lon, city.lat);
    if (home < 0 || state.tiles[home]?.cityId) continue;
    state.tiles[home] = { cityId: city.id, items: [] };
    homes.set(city.id, home);
  }
  const free = (home: number, level: number, spot: XY) =>
    cityCounties(state.tiles, home).reduce((t, c) => t + freeHexes(grid, state.tiles, c, footprint(grid, state.tiles, home, level, spot)).length, 0);
  const take = (home: number, county: number) => {
    if (county < 0 || county >= g.counties || state.tiles[county]) return false;
    state.tiles[county] = { items: [], annexedBy: home };
    return true;
  };
  for (const city of cities) {
    const home = homes.get(city.id);
    if (home === undefined) continue;
    const level = levelOf(city.population), spot = citySpot(g, grid, home, city);
    for (const name of annexSeeds[city.id] ?? []) take(home, g.nb[home].find((n) => g.name[n] === name) ?? -1);
    // still too cramped: the nearest provinces next to it, one at a time
    for (let guard = 0; guard < 4 && free(home, level, spot) < MIN_FREE; guard++) {
      const next = cityCounties(state.tiles, home).flatMap((c) => g.nb[c]).filter((n) => n < g.counties && !state.tiles[n]);
      next.sort((a, b) => Math.hypot(g.lon[a] - city.lon, g.lat[a] - city.lat) - Math.hypot(g.lon[b] - city.lon, g.lat[b] - city.lat) || a - b);
      if (!next.length || !take(home, next[0])) break;
    }
  }
  const add = (county: number, kind: BuildKind, city: Spot[] = []) => {
    const hex = freeHexes(grid, state.tiles, county, city)[0];
    if (hex === undefined) return false;
    state.tiles[county].items.push({ id: state.nextId++, kind, weeks: 0, seed: true, hex });
    return true;
  };
  for (const city of cities) {
    const home = homes.get(city.id);
    if (home === undefined) continue;
    const level = levelOf(city.population), spot = citySpot(g, grid, home, city);
    const inTown: BuildKind[] = (["suburb", "industry", "rail", "hospital", "university", "suburb", "power"] as BuildKind[]).slice(0, 1 + level);
    if (g.coastal[home] && city.population > 400) inTown.splice(1, 0, "port");
    for (const kind of inTown) {
      // in its own province if there's room, else in a province it took in (harbors need the water)
      const where = cityCounties(state.tiles, home).filter((c) => !BUILDS[kind].water || g.coastal[c]);
      const under = footprint(grid, state.tiles, home, level, spot);
      where.some((c) => add(c, kind, under));
    }
    // (army bases and airfields come from the war department's real bases, not from here)
    const picks: BuildKind[][] = [["farm"], ["suburb", "farm"], ["industry"], ["farm", "farm"], ["park"], ["mine"], ["farm", "park"]];
    nearest(g, home, 2 + level).forEach((county, i) => {
      if (state.tiles[county]) return;
      state.tiles[county] = { items: [] };
      // suburbs only go next to a city in this game, so open land gets a farm instead
      for (const kind of picks[(i + city.name.length) % picks.length]) add(county, BUILDS[kind].town ? "farm" : kind);
      if (!state.tiles[county].items.length) delete state.tiles[county];
    });
  }
  syncBases(state, game, g);
  syncEmbassyRow(state, game, g);
  return state;
}

// washington's embassy row stands on a hex of its own, the free one nearest downtown, while any
// foreign country has an embassy here; it leaves when the last one closes
export function syncEmbassyRow(state: TilesState, game: GameState, g: Graph): boolean {
  const grid = gridOf(game);
  const city = citiesApi.getCity(game, "washington");
  const home = Number(Object.entries(state.tiles).find(([, t]) => t.cityId === "washington")?.[0] ?? -1);
  if (!grid || !city || home < 0) return false;
  const want = diplomacyApi.getCountries(game).some((c) => c.id !== "USA" && c.controller === c.id && diplomacyApi.getRelation(game, c.id)?.embassy);
  const where = cityCounties(state.tiles, home).find((c) => state.tiles[c]?.items.some((b) => b.kind === "embassy_row"));
  if (!want) {
    if (where === undefined) return false;
    state.tiles[where].items = state.tiles[where].items.filter((b) => b.kind !== "embassy_row");
    return true;
  }
  if (where !== undefined) return false;
  const spot = citySpot(g, grid, home, city);
  const under = footprint(grid, state.tiles, home, levelOf(city.population), spot);
  let best: Spot | null = null, bestD = Infinity;
  for (const c of cityCounties(state.tiles, home)) for (const hex of freeHexes(grid, state.tiles, c, under)) {
    const [x, y] = grid.spots[c][hex], d = Math.hypot(x - spot[0], y - spot[1]);
    if (d < bestD) { bestD = d; best = { county: c, hex }; }
  }
  if (!best) return false;
  state.tiles[best.county].items.push({ id: state.nextId++, kind: "embassy_row", weeks: 0, seed: true, hex: best.hex });
  return true;
}

// what a base looks like on its tile: forts are army bases, fields are airfields, navy yards are harbors
const BASE_LOOK: Record<string, BuildKind> = { army: "military", training: "military", air: "airfield", naval: "port" };

// the war department's open bases stand on their county tiles; closed ones leave. they're seed items:
// the military module already counts what a base does
export function syncBases(state: TilesState, game: GameState, g: Graph): boolean {
  let changed = false;
  const open = militaryApi.getBases(game).filter((b) => b.open);
  const want = new Set(open.map((b) => b.id));
  for (const [key, tile] of Object.entries(state.tiles)) {
    const before = tile.items.length;
    tile.items = tile.items.filter((b) => !b.baseId || want.has(b.baseId));
    if (tile.items.length !== before) { changed = true; if (!tile.cityId && !tile.town && !tile.items.length) delete state.tiles[key]; }
  }
  const have = new Set(Object.values(state.tiles).flatMap((t) => t.items.map((b) => b.baseId).filter(Boolean)));
  for (const base of open) {
    if (have.has(base.id)) continue;
    const county = homeCounty(g, base.stateId, base.lon, base.lat);
    if (county < 0) continue;
    const kind = BASE_LOOK[base.kind] ?? "military";
    const tile = state.tiles[county] ?? (state.tiles[county] = { items: [] });
    // a matching building from the starting map becomes the base, so it isn't there twice
    const same = tile.items.find((b) => b.kind === kind && !b.baseId && b.seed);
    if (same) same.baseId = base.id;
    else {
      const hex = openHex(state, game, g, county);
      tile.items.push({ id: state.nextId++, kind, weeks: 0, seed: true, baseId: base.id, ...(hex !== undefined ? { hex } : {}) });
    }
    changed = true;
  }
  return changed;
}

// a free hex for something the sim puts down by itself (a base), or none if the county is full
function openHex(state: TilesState, game: GameState, g: Graph, county: number): number | undefined {
  const grid = gridOf(game);
  if (!grid) return undefined;
  const home = homeOf(state.tiles, county), tile = state.tiles[home];
  const city = tile?.cityId ? citiesApi.getCity(game, tile.cityId) : undefined;
  const level = city ? levelOf(city.population) : tile?.town && !tile.town.weeks ? levelOf(tile.town.people) : 0;
  const under = level ? footprint(grid, state.tiles, home, level, citySpot(g, grid, home, city ?? null)) : [];
  return freeHexes(grid, state.tiles, county, under)[0];
}

export type { GameState };
