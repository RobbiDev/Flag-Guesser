// tiles: building on the county map. every us county is a tile that holds a city (or a town you
// found) and buildings. a county is filled with invisible hexagons, as many whole ones as fit inside
// its real shape, and each hex holds one building: the hexes are the slots. a city covers a few of
// its hexes (more as it grows), and a city that's short of room can annex the provinces next to it,
// whose hexes become its own. building costs treasury money and takes weeks on the game clock;
// finished buildings add homes and jobs to the city there, factory capacity to the state, and
// health, fun and policing to the state's people.

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { CLOCK_EVENTS, clockApi } from "../clock";
import { citiesApi } from "../cities";
import { theaterApi } from "../theater";
import { militaryApi } from "../military";
import { diplomacyApi } from "../diplomacy";
import { ADJACENCY, ANNEX, BUILDS, BUILD_KINDS, CATEGORIES, FOUND_TOWN, LEVEL_NAMES, RAZE, STATE_SLOTS, footprintFor, levelOf, type BuildKind } from "./data";
import { cityCounties, citySpot, footprint, freeHexes, homeCounty, homeOf, initTilesState, syncBases, syncEmbassyRow, type Building, type Spot, type Tile, type TilesState } from "./state";
import { gridOf, type XY } from "./hexes";

export type TilesOrder =
  | { type: "tiles/build"; county: number; kind: BuildKind; hex?: number }
  | { type: "tiles/raze"; county: number; buildingId: number }
  | { type: "tiles/found"; county: number }
  | { type: "tiles/annex"; county: number; into: number };

function slice(game: GameState) {
  return readSlice<TilesState>(game, "tiles");
}

// the city on a tile: its name, people (thousands) and level. level 0 means open land. a province a
// city took in counts as that city
function cityOn(game: GameState, tile: Tile | undefined, tiles?: Record<string, Tile>): { name: string; people: number; level: number; building: boolean } {
  if (tile?.annexedBy !== undefined) return cityOn(game, (tiles ?? slice(game)?.tiles ?? {})[tile.annexedBy]);
  if (tile?.cityId) {
    const city = citiesApi.getCity(game, tile.cityId);
    if (city) return { name: city.name, people: city.population, level: levelOf(city.population), building: false };
  }
  if (tile?.town) {
    if (tile.town.weeks > 0) return { name: tile.town.name, people: 0, level: 0, building: true };
    return { name: tile.town.name, people: tile.town.people, level: levelOf(tile.town.people), building: false };
  }
  return { name: "", people: 0, level: 0, building: false };
}

const yearOf = (game: GameState) => clockApi.getDate(game).year;
const coastal = (game: GameState, county: number) => !!theaterApi.graph(game)?.coastal[county];

// the hexes under a city: the ones nearest its spot across all its provinces
// remembered per tiles state: the state is a fresh object whenever anything on it changes, and the
// map asks for these every frame
const footprints = new WeakMap<Record<string, Tile>, Map<number, Spot[]>>();
function cityHexes(game: GameState, tiles: Record<string, Tile>, home: number): Spot[] {
  // a handler's own copy changes as it goes: work it out fresh
  if (tiles !== slice(game)?.tiles) return cityHexesNow(game, tiles, home);
  let memo = footprints.get(tiles);
  if (!memo) footprints.set(tiles, (memo = new Map()));
  const hit = memo.get(home);
  if (hit) return hit;
  const out = cityHexesNow(game, tiles, home);
  memo.set(home, out);
  return out;
}
function cityHexesNow(game: GameState, tiles: Record<string, Tile>, home: number): Spot[] {
  const grid = gridOf(game), g = theaterApi.graph(game), tile = tiles[home];
  if (!grid || !g || !tile || tile.annexedBy !== undefined) return [];
  const city = cityOn(game, tile, tiles);
  if (!city.level) return [];
  const at = tile.cityId ? citiesApi.getCity(game, tile.cityId) ?? null : null;
  return footprint(grid, tiles, home, city.level, citySpot(g, grid, home, at));
}
// a county's open hexes, nearest its middle first
function openHexes(game: GameState, tiles: Record<string, Tile>, county: number): number[] {
  const grid = gridOf(game);
  if (!grid || tiles[county]?.annexing) return [];
  return freeHexes(grid, tiles, county, cityHexes(game, tiles, homeOf(tiles, county)));
}
const hexCount = (game: GameState, county: number) => gridOf(game)?.spots[county]?.length ?? 0;

// ---------- buildings that work together ----------

export interface Bonus { jobs: number; housing: number; fun: number; notes: Array<{ why: string; text: string; bad: boolean }> }
// what stands on the hexes next to a hex: building kinds, and whether a city covers one
function neighborsOf(game: GameState, tiles: Record<string, Tile>, county: number, hex: number, skipId?: number): { kinds: BuildKind[]; city: number } {
  const grid = gridOf(game), g = theaterApi.graph(game);
  const at = grid?.spots[county]?.[hex];
  if (!grid || !g || !at) return { kinds: [], city: 0 };
  const near = Math.sqrt(3) * grid.r * 1.2; // the six around it, in this province or the next
  const kinds: BuildKind[] = [];
  let city = 0;
  const homes = new Set<number>();
  for (const c of [county, ...g.nb[county].filter((n) => n < g.counties)]) {
    const spots = grid.spots[c] ?? [];
    for (const b of tiles[c]?.items ?? []) {
      if (b.hex === undefined || b.razing || b.id === skipId || (c === county && b.hex === hex)) continue;
      const p = spots[b.hex];
      if (p && Math.hypot(p[0] - at[0], p[1] - at[1]) < near) kinds.push(b.kind);
    }
    if (tiles[c]) homes.add(homeOf(tiles, c));
  }
  for (const h of homes) for (const s of cityHexes(game, tiles, h)) {
    const p = grid.spots[s.county]?.[s.hex];
    if (p && !(s.county === county && s.hex === hex) && Math.hypot(p[0] - at[0], p[1] - at[1]) < near) city++;
  }
  return { kinds, city };
}
// what a building of this kind gets on that hex from its neighbors
function bonusAt(game: GameState, tiles: Record<string, Tile>, county: number, hex: number | undefined, kind: BuildKind, skipId?: number): Bonus {
  const out: Bonus = { jobs: 0, housing: 0, fun: 0, notes: [] };
  const rules = ADJACENCY[kind];
  if (!rules || hex === undefined) return out;
  const { kinds, city } = neighborsOf(game, tiles, county, hex, skipId);
  for (const r of rules) {
    const n = Math.min(r.max, r.next === "city" ? city : kinds.filter((k) => (r.next as BuildKind[]).includes(k)).length);
    if (!n) continue;
    const jobs = (r.jobs ?? 0) * n, housing = (r.housing ?? 0) * n, fun = (r.fun ?? 0) * n;
    out.jobs += jobs; out.housing += housing; out.fun += fun;
    const parts = [jobs && `${jobs > 0 ? "+" : ""}${Math.round(jobs * 10) / 10}K jobs`, housing && `${housing > 0 ? "+" : ""}${housing}K homes`, fun && `${fun > 0 ? "+" : ""}${Math.round(fun * 100) / 100} happiness`].filter(Boolean);
    out.notes.push({ why: r.why, text: parts.join(", "), bad: jobs + housing + fun < 0 });
  }
  return out;
}

// why a building can't go here, or "" when it can. with a hex, why it can't go on that hex
function whyNot(game: GameState, county: number, tile: Tile | undefined, kind: BuildKind, hex?: number): string {
  const def = BUILDS[kind];
  if (!def) return "Unknown building";
  if (def.fixed) return "Can't be built";
  if (def.year > yearOf(game)) return `Unlocks in ${def.year}`;
  const ground = groundOf(game, county);
  if (!ground) return "Not our land";
  if ((ground === "zone" || ground === "puppet") && def.cat !== "military" && def.cat !== "defense") return ground === "zone" ? "Only military buildings in a military zone" : "Only military buildings on a puppet's land";
  if (ground !== "home" && (def.scope === "state" || def.scope === "nation")) return "Only at home";
  const tiles = slice(game)?.tiles ?? {};
  const city = cityOn(game, tile, tiles);
  if (tile?.annexing) return "Being annexed";
  if (def.town && !city.level) return "Needs a town first";
  if (def.water && !coastal(game, county)) return "Needs water";
  if (def.scope === "nation") {
    const have = countKind(game, (b) => b.kind === kind);
    if (have >= (def.limit ?? 1)) return `Only ${def.limit ?? 1} in the country`;
  }
  if (def.scope === "state") {
    const g = theaterApi.graph(game);
    const used = g ? stateSlotsUsed(game, g.state[county]) : 0;
    if (used >= STATE_SLOTS) return `State slots full (${STATE_SLOTS})`;
  }
  // one building on each hex
  if (!hexCount(game, county)) return "Too small for a building";
  const open = openHexes(game, tiles, county);
  if (!open.length) return "No free spots";
  if (hex !== undefined && !open.includes(hex)) return "That spot is taken";
  return "";
}
// every building stands on a hex of its own (state and national ones too)
const provinceItems = (tile: Tile | undefined) => (tile?.items ?? []).length;
function countKind(game: GameState, test: (b: Building) => boolean): number {
  let n = 0;
  for (const t of Object.values(slice(game)?.tiles ?? {})) for (const b of t.items) if (test(b)) n++;
  return n;
}
function stateSlotsUsed(game: GameState, stateId: string): number {
  const g = theaterApi.graph(game);
  if (!g) return 0;
  let n = 0;
  for (const [key, t] of Object.entries(slice(game)?.tiles ?? {})) if (g.state[Number(key)] === stateId) for (const b of t.items) if (BUILDS[b.kind].scope === "state") n++;
  return n;
}

// where we can build: at home, and abroad on land we took or annexed ("ours"), in our military
// zones and on our puppets' land (robby asked). zones and puppets take only military buildings
export type Ground = "home" | "ours" | "zone" | "puppet";
export function groundOf(game: GameState, p: number): Ground | null {
  const g = theaterApi.graph(game);
  if (!g || !Number.isInteger(p) || p < 0 || p >= g.count) return null;
  if (p < g.counties) return "home";
  if (theaterApi.getCeded(game)[p] === "USA") return "ours";
  if (theaterApi.getZones(game)[p] === "USA") return "zone";
  const owner = g.owner[p], holder = diplomacyApi.getController(game, owner);
  if (holder === "USA") return "ours";
  if (holder === owner && diplomacyApi.hasTreaty(game, "USA", owner, "puppet")) return "puppet";
  return null;
}
const isCounty = (game: GameState, county: number) => groundOf(game, county) !== null;

function handleTilesOrder(state: TilesState, order: Order, ctx: ModuleContext): TilesState {
  const o = order as TilesOrder;
  if (!o.type?.startsWith("tiles/")) return state;
  const county = Number(o.county);
  if (!isCounty(ctx.game, county)) return state;
  const g = theaterApi.graph(ctx.game)!;
  const where = () => cityOn(ctx.game, state.tiles[county]).name || g.name[county];
  switch (o.type) {
    case "tiles/build": {
      const tile = state.tiles[county];
      const hex = o.hex === undefined ? undefined : Number(o.hex);
      if (whyNot(ctx.game, county, tile, o.kind, hex)) break;
      const def = BUILDS[o.kind];
      const spot = hex ?? openHexes(ctx.game, state.tiles, county)[0];
      const next = tile ?? (state.tiles[county] = { items: [] });
      next.items.push({ id: state.nextId++, kind: o.kind, weeks: def.weeks, ...(spot !== undefined ? { hex: spot } : {}) });
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -def.cost, label: `${def.name} in ${where()}` } });
      break;
    }
    case "tiles/raze": {
      const tile = state.tiles[county];
      const item = tile?.items.find((b) => b.id === Number(o.buildingId));
      if (!tile || !item || item.razing || item.baseId || BUILDS[item.kind].fixed) break; // bases are opened and closed by the war department
      // a site still going up is just stopped; a standing building takes a few weeks and some money
      if (item.weeks > 0) { removeItem(state, county, item, ctx); break; }
      item.razing = RAZE.weeks;
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -Math.round(BUILDS[item.kind].cost * RAZE.share * 100) / 100, label: `Tearing down a ${BUILDS[item.kind].name.toLowerCase()} in ${where()}` } });
      break;
    }
    case "tiles/found": {
      const tile = state.tiles[county];
      if (tile?.cityId || tile?.town || tile?.annexedBy !== undefined || tile?.annexing || !hexCount(ctx.game, county)) break;
      if (groundOf(ctx.game, county) === "zone" || groundOf(ctx.game, county) === "puppet") break; // towns only on our own land
      const next = tile ?? (state.tiles[county] = { items: [] });
      next.town = { name: g.name[county], people: FOUND_TOWN.people, weeks: FOUND_TOWN.weeks, founded: ctx.game.meta.day };
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -FOUND_TOWN.cost, label: `Founding a town in ${g.name[county]}` } });
      break;
    }
    case "tiles/annex": {
      const into = homeOf(state.tiles, Number(o.into));
      if (whyNotAnnex(ctx.game, state.tiles, county, into)) break;
      const next = state.tiles[county] ?? (state.tiles[county] = { items: [] });
      next.annexing = { by: into, weeks: ANNEX.weeks };
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -ANNEX.cost, label: `${cityOn(ctx.game, state.tiles[into], state.tiles).name} annexing ${g.name[county]}` } });
      break;
    }
  }
  return state;
}

// why this city can't take in that province, or "" when it can: it has to be next to one of the
// city's provinces, in the us, and not a city (or part of one) itself
function whyNotAnnex(game: GameState, tiles: Record<string, Tile>, county: number, into: number): string {
  const g = theaterApi.graph(game);
  const home = tiles[into];
  if (!g || !home || home.annexedBy !== undefined || !cityOn(game, home, tiles).level) return "Needs a city";
  if (county >= g.counties || into >= g.counties) return "Only at home";
  if (county === into) return "Already the city";
  const t = tiles[county];
  if (t?.cityId || t?.town) return "Has a town of its own";
  if (t?.annexedBy !== undefined) return t.annexedBy === into ? "Already part of the city" : "Part of another city";
  if (t?.annexing) return "Already being annexed";
  if (!cityCounties(tiles, into).some((c) => g.nb[c].includes(county))) return "Not next to the city";
  return "";
}
// the cities next to a province that could take it in
function annexers(game: GameState, tiles: Record<string, Tile>, county: number): number[] {
  const g = theaterApi.graph(game);
  if (!g) return [];
  const homes = new Set<number>();
  for (const n of g.nb[county] ?? []) if (n < g.counties && tiles[n]) homes.add(homeOf(tiles, n));
  return [...homes].filter((h) => !whyNotAnnex(game, tiles, county, h)).sort((a, b) => a - b);
}

function removeItem(state: TilesState, county: number, item: Building, ctx: ModuleContext) {
  const tile = state.tiles[county];
  tile.items = tile.items.filter((b) => b !== item);
  // a standing building's factories close with it
  const cap = BUILDS[item.kind].capacity;
  const g = theaterApi.graph(ctx.game);
  if (cap && item.weeks === 0 && g) ctx.emit({ type: "economy/add_capacity", payload: { stateId: g.state[county], good: cap.good, amount: -cap.amount } });
  if (!tile.cityId && !tile.town && tile.annexedBy === undefined && !tile.annexing && !tile.items.length) delete state.tiles[county];
}

function weekly(state: TilesState, ctx: ModuleContext) {
  const g = theaterApi.graph(ctx.game);
  if (!g) return;
  // bases opened or closed by the war department
  let changed = syncBases(state, ctx.game, g);
  // and washington's embassy row, while there's an embassy to put on it
  if (syncEmbassyRow(state, ctx.game, g)) changed = true;
  for (const [key, tile] of Object.entries(state.tiles)) {
    const county = Number(key);
    if (tile.annexing) {
      tile.annexing.weeks -= 1;
      changed = true;
      if (tile.annexing.weeks <= 0) {
        const by = tile.annexing.by;
        delete tile.annexing;
        if (state.tiles[by] && !tile.cityId && !tile.town) {
          tile.annexedBy = by;
          ctx.emit({ type: "tiles/annexed", payload: { county, into: by, name: g.name[county], city: cityOn(ctx.game, state.tiles[by], state.tiles).name } });
        } else if (!tile.items.length) delete state.tiles[key];
      }
    }
    // buildings from before the hexes get a spot of their own once one is free
    for (const item of tile.items) if (item.hex === undefined) { const open = openHexes(ctx.game, state.tiles, county); if (open.length) { item.hex = open[0]; changed = true; } }
    if (tile.town && tile.town.weeks > 0) {
      tile.town.weeks -= 1;
      changed = true;
      if (!tile.town.weeks) ctx.emit({ type: "tiles/town_founded", payload: { name: tile.town.name, stateId: g.state[county] } });
    }
    for (const item of [...tile.items]) {
      if (item.razing) {
        item.razing -= 1;
        if (!item.razing) { removeItem(state, county, item, ctx); changed = true; }
        continue;
      }
      if (item.weeks > 0) {
        item.weeks -= 1;
        changed = true;
        if (!item.weeks) {
          const def = BUILDS[item.kind];
          if (def.capacity) ctx.emit({ type: "economy/add_capacity", payload: { stateId: g.state[county], good: def.capacity.good, amount: def.capacity.amount } });
          ctx.emit({ type: "tiles/built", payload: { kind: item.kind, county, stateId: g.state[county] } });
        }
      }
    }
  }
  if (changed) applyEffects(state, ctx);
}

// what everything standing adds up to: homes and jobs per city, health, fun and policing per state
function applyEffects(state: TilesState, ctx: ModuleContext) {
  const g = theaterApi.graph(ctx.game);
  if (!g) return;
  const perState = new Map<string, { health: number; fun: number; policing: number }>();
  // forts hold ground in a war: the theater reads them (only finished ones count)
  const forts: Record<string, { land: number; coast: number }> = {};
  for (const [key, tile] of Object.entries(state.tiles)) {
    let land = 0, coast = 0;
    for (const b of tile.items) if (b.weeks === 0 && !b.razing) { land += BUILDS[b.kind].fort ?? 0; coast += BUILDS[b.kind].coastFort ?? 0; }
    if (land || coast) forts[key] = { land, coast };
  }
  ctx.emit({ type: "theater/forts", payload: { forts } });
  // homes, jobs and smoke go to the city: a province it took in adds to it too
  const perCity = new Map<string, { housing: number; jobs: number; smoke: number }>();
  for (const [key, tile] of Object.entries(state.tiles)) {
    const live = tile.items.filter((b) => b.weeks === 0 && !b.seed);
    const cityId = tile.cityId ?? (tile.annexedBy !== undefined ? state.tiles[tile.annexedBy]?.cityId : undefined);
    const sum = cityId ? perCity.get(cityId) ?? { housing: 0, jobs: 0, smoke: 0 } : { housing: 0, jobs: 0, smoke: 0 };
    if (cityId) perCity.set(cityId, sum);
    const abroad = Number(key) >= g.counties; // no us state to make happier
    for (const b of live) {
      const def = BUILDS[b.kind];
      // and what its neighbors add (or take away)
      const plus = bonusAt(ctx.game, state.tiles, Number(key), b.hex, b.kind, b.id);
      sum.housing += (def.housing ?? 0) + plus.housing;
      sum.jobs += (def.jobs ?? 0) + plus.jobs;
      sum.smoke += def.smoke ?? 0;
      if (plus.fun && !abroad) {
        const s = perState.get(g.state[Number(key)]) ?? { health: 0, fun: 0, policing: 0 };
        s.fun += plus.fun;
        perState.set(g.state[Number(key)], s);
      }
      if ((def.health || def.fun || def.policing) && !abroad) {
        const s = perState.get(g.state[Number(key)]) ?? { health: 0, fun: 0, policing: 0 };
        s.health += def.health ?? 0;
        s.fun += def.fun ?? 0;
        s.policing += def.policing ?? 0;
        perState.set(g.state[Number(key)], s);
      }
    }
  }
  for (const [cityId, sum] of perCity) ctx.emit({ type: "cities/set_bonus", payload: { cityId, ...sum } });
  const keys: string[] = [];
  const set = (key: string, payload: Record<string, unknown>) => { keys.push(key); ctx.emit({ type: "population/set_source", payload: { key, ...payload } }); };
  for (const [stateId, s] of perState) {
    if (s.health) set(`tiles:${stateId}:health`, { target: "approval", group: "retirees", stateId, value: Math.round(Math.min(3, s.health) * 100) / 100, label: "New hospitals" });
    if (s.fun) set(`tiles:${stateId}:fun`, { target: "approval", stateId, value: Math.round(Math.min(2, s.fun) * 100) / 100, label: "Stadiums and parks" });
    if (s.policing) set(`tiles:${stateId}:police`, { target: "crime", stateId, value: Math.round(Math.max(-0.05, s.policing) * 1000) / 1000, label: "New police headquarters" });
  }
  // clear anything set before that no longer applies
  for (const key of state.sourceKeys) if (!keys.includes(key)) ctx.emit({ type: "population/set_source", payload: { key, value: 0 } });
  state.sourceKeys = keys;
}

// towns you founded grow with homes and jobs built around them
function monthly(state: TilesState) {
  for (const [key, tile] of Object.entries(state.tiles)) {
    if (!tile.town || tile.town.weeks > 0) continue;
    const live = cityCounties(state.tiles, Number(key)).flatMap((c) => state.tiles[c]?.items ?? []).filter((b) => b.weeks === 0);
    const homes = live.reduce((t, b) => t + (BUILDS[b.kind].housing ?? 0), 0);
    const jobs = live.reduce((t, b) => t + (BUILDS[b.kind].jobs ?? 0), 0);
    const room = Math.min(homes + 8, jobs * 2.4 + 8);
    const rate = Math.max(-0.01, Math.min(0.04, 0.002 + ((room - tile.town.people) / Math.max(1, tile.town.people)) * 0.03));
    tile.town.people = Math.round(tile.town.people * (1 + rate) * 100) / 100;
  }
}

function onTilesEvent(state: TilesState, event: BusEvent, ctx: ModuleContext): TilesState {
  if (event.type === CLOCK_EVENTS.newWeek) weekly(state, ctx);
  if (event.type === CLOCK_EVENTS.newMonth) monthly(state);
  // a city founded through the cities module gets its county tile
  if (event.type === "cities/founded") {
    const g = theaterApi.graph(ctx.game);
    const city = citiesApi.getCities(ctx.game).find((c) => c.name === event.payload?.name);
    if (g && city) {
      const county = homeCounty(g, city.stateId, city.lon, city.lat);
      const tile = state.tiles[county] ?? (state.tiles[county] = { items: [] });
      if (county >= 0 && !tile.cityId && !tile.town && tile.annexedBy === undefined) tile.cityId = city.id;
    }
  }
  return state;
}

export const tilesModule: GameModule<TilesState> = {
  id: "tiles",
  dependsOn: ["cities", "clock", "diplomacy", "economy", "military", "population", "theater"],
  initState: initTilesState,
  handleOrder: handleTilesOrder,
  onEvent: onTilesEvent,
};

export const tilesApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  // where we can build (home, land we took, a military zone, a puppet's land), or null
  ground: groundOf,
  getTiles: (game: GameState) => slice(game)?.tiles ?? {},
  getTile: (game: GameState, county: number) => slice(game)?.tiles[county],
  city: (game: GameState, county: number) => cityOn(game, slice(game)?.tiles[county]),
  // building spots in a county: its hexes, less the ones under its city
  slots(game: GameState, county: number): number {
    const tiles = slice(game)?.tiles ?? {};
    const under = cityHexes(game, tiles, homeOf(tiles, county)).filter((s) => s.county === county).length;
    return Math.max(0, hexCount(game, county) - under);
  },
  // buildings standing (or going up) in a county, one per hex
  used: (game: GameState, county: number) => provinceItems(slice(game)?.tiles[county]),
  // the invisible hexes: how many a county holds, where they are (map units), their size
  hexCount,
  hexes: (game: GameState, county: number): XY[] => gridOf(game)?.spots[county] ?? [],
  hexSize: (game: GameState) => gridOf(game)?.r ?? 0,
  // a county's free hexes, nearest its middle first
  openHexes: (game: GameState, county: number) => openHexes(game, slice(game)?.tiles ?? {}, county),
  // the hexes a city covers (home is its home county), nearest its spot first
  cityHexes: (game: GameState, home: number) => cityHexes(game, slice(game)?.tiles ?? {}, home),
  footprintFor,
  // the provinces of a city, home first, and the home of the city a county belongs to
  cityCounties: (game: GameState, home: number) => cityCounties(slice(game)?.tiles ?? {}, home),
  homeOf: (game: GameState, county: number) => homeOf(slice(game)?.tiles ?? {}, county),
  // annexing: why that city can't take this province in, and which cities next to it could
  whyNotAnnex: (game: GameState, county: number, into: number) => whyNotAnnex(game, slice(game)?.tiles ?? {}, county, into),
  annexers: (game: GameState, county: number) => annexers(game, slice(game)?.tiles ?? {}, county),
  annex: ANNEX,
  stateSlots: (game: GameState, stateId: string) => ({ used: stateSlotsUsed(game, stateId), total: STATE_SLOTS }),
  nationCount: (game: GameState, kind: BuildKind) => countKind(game, (b) => b.kind === kind),
  categories: CATEGORIES,
  // what a building of this kind would get on that hex from its neighbors (or a standing one gets, with its id)
  bonus: (game: GameState, county: number, hex: number | undefined, kind: BuildKind, id?: number) => bonusAt(game, slice(game)?.tiles ?? {}, county, hex, kind, id),
  adjacency: ADJACENCY,
  // where washington's embassy row stands, in map units, or null
  embassyRowSpot(game: GameState): XY | null {
    const tiles = slice(game)?.tiles ?? {}, grid = gridOf(game);
    for (const [key, t] of Object.entries(tiles)) for (const b of t.items) if (b.kind === "embassy_row" && b.hex !== undefined) return grid?.spots[Number(key)]?.[b.hex] ?? null;
    return null;
  },
  whyNot: (game: GameState, county: number, kind: BuildKind, hex?: number) => whyNot(game, county, slice(game)?.tiles[county], kind, hex),
  canFound: (game: GameState, county: number) => { const t = slice(game)?.tiles[county], gr = groundOf(game, county); return (gr === "home" || gr === "ours") && !t?.cityId && !t?.town && t?.annexedBy === undefined && !t?.annexing && hexCount(game, county) > 0; },
  coastal,
  // the county a city of the cities module sits in
  countyOfCity(game: GameState, cityId: string): number {
    const tiles = slice(game)?.tiles ?? {};
    const hit = Object.entries(tiles).find(([, t]) => t.cityId === cityId);
    return hit ? Number(hit[0]) : -1;
  },
  // research labs and national research centers standing: each is one more research slot
  researchFacilities(game: GameState): number {
    let n = 0;
    for (const t of Object.values(slice(game)?.tiles ?? {})) for (const b of t.items) if (b.weeks === 0 && !b.razing && (b.kind === "research_lab" || b.kind === "nuclear_center")) n++;
    return n;
  },
  // universities built during the game, for research
  universities(game: GameState): number {
    let n = 0;
    for (const t of Object.values(slice(game)?.tiles ?? {})) for (const b of t.items) if (!b.seed && b.weeks === 0) n += BUILDS[b.kind].research ?? 0;
    return n;
  },
  baseName: (game: GameState, baseId: string) => militaryApi.getBases(game).find((b) => b.id === baseId)?.name ?? "",
  builds: BUILDS,
  kinds: BUILD_KINDS,
  levelNames: LEVEL_NAMES,
  foundTown: FOUND_TOWN,
  raze: RAZE,
};

export type { TilesState, Tile, Building, Spot } from "./state";
export type { BuildKind, BuildDef } from "./data";
