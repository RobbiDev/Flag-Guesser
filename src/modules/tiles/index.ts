// tiles: building on the county map. every us county is a tile that holds a city (or a town you
// found) and a few buildings. building costs treasury money and takes weeks on the game clock;
// finished buildings add homes and jobs to the city there, factory capacity to the state, and
// health, fun and policing to the state's people. suburbs and jobs grow cities, and a city's size
// sets its level and how many slots it has.

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { CLOCK_EVENTS, clockApi } from "../clock";
import { citiesApi } from "../cities";
import { theaterApi } from "../theater";
import { militaryApi } from "../military";
import { BUILDS, BUILD_KINDS, CATEGORIES, FOUND_TOWN, LEVEL_NAMES, RAZE, STATE_SLOTS, levelOf, slotsFor, type BuildKind } from "./data";
import { homeCounty, initTilesState, syncBases, type Building, type Tile, type TilesState } from "./state";

export type TilesOrder =
  | { type: "tiles/build"; county: number; kind: BuildKind }
  | { type: "tiles/raze"; county: number; buildingId: number }
  | { type: "tiles/found"; county: number };

function slice(game: GameState) {
  return readSlice<TilesState>(game, "tiles");
}

// the city on a tile: its name, people (thousands) and level. level 0 means open land
function cityOn(game: GameState, tile: Tile | undefined): { name: string; people: number; level: number; building: boolean } {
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

// why a building can't go here, or "" when it can
function whyNot(game: GameState, county: number, tile: Tile | undefined, kind: BuildKind): string {
  const def = BUILDS[kind];
  if (!def) return "Unknown building";
  if (def.year > yearOf(game)) return `Unlocks in ${def.year}`;
  const city = cityOn(game, tile);
  if (def.town && !city.level) return "Needs a town first";
  if (def.water && !coastal(game, county)) return "Needs water";
  if (def.scope === "nation") {
    const have = countKind(game, (b) => b.kind === kind);
    if (have >= (def.limit ?? 1)) return `Only ${def.limit ?? 1} in the country`;
    return "";
  }
  if (def.scope === "state") {
    const g = theaterApi.graph(game);
    const used = g ? stateSlotsUsed(game, g.state[county]) : 0;
    if (used >= STATE_SLOTS) return `State slots full (${STATE_SLOTS})`;
    return "";
  }
  if (provinceItems(tile) >= slotsFor(city.level)) return "No free slots";
  return "";
}
// state and national buildings stand on a county but don't use its slots
const provinceItems = (tile: Tile | undefined) => (tile?.items ?? []).filter((b) => !BUILDS[b.kind].scope).length;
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

const isCounty = (game: GameState, county: number) => {
  const g = theaterApi.graph(game);
  return !!g && Number.isInteger(county) && county >= 0 && county < g.counties;
};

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
      if (whyNot(ctx.game, county, tile, o.kind)) break;
      const def = BUILDS[o.kind];
      const next = tile ?? (state.tiles[county] = { items: [] });
      next.items.push({ id: state.nextId++, kind: o.kind, weeks: def.weeks });
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -def.cost, label: `${def.name} in ${where()}` } });
      break;
    }
    case "tiles/raze": {
      const tile = state.tiles[county];
      const item = tile?.items.find((b) => b.id === Number(o.buildingId));
      if (!tile || !item || item.razing || item.baseId) break; // bases are opened and closed by the war department
      // a site still going up is just stopped; a standing building takes a few weeks and some money
      if (item.weeks > 0) { removeItem(state, county, item, ctx); break; }
      item.razing = RAZE.weeks;
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -Math.round(BUILDS[item.kind].cost * RAZE.share * 100) / 100, label: `Tearing down a ${BUILDS[item.kind].name.toLowerCase()} in ${where()}` } });
      break;
    }
    case "tiles/found": {
      const tile = state.tiles[county];
      if (tile?.cityId || tile?.town) break;
      const next = tile ?? (state.tiles[county] = { items: [] });
      next.town = { name: g.name[county], people: FOUND_TOWN.people, weeks: FOUND_TOWN.weeks, founded: ctx.game.meta.day };
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -FOUND_TOWN.cost, label: `Founding a town in ${g.name[county]}` } });
      break;
    }
  }
  return state;
}

function removeItem(state: TilesState, county: number, item: Building, ctx: ModuleContext) {
  const tile = state.tiles[county];
  tile.items = tile.items.filter((b) => b !== item);
  // a standing building's factories close with it
  const cap = BUILDS[item.kind].capacity;
  const g = theaterApi.graph(ctx.game);
  if (cap && item.weeks === 0 && g) ctx.emit({ type: "economy/add_capacity", payload: { stateId: g.state[county], good: cap.good, amount: -cap.amount } });
  if (!tile.cityId && !tile.town && !tile.items.length) delete state.tiles[county];
}

function weekly(state: TilesState, ctx: ModuleContext) {
  const g = theaterApi.graph(ctx.game);
  if (!g) return;
  // bases opened or closed by the war department
  let changed = syncBases(state, ctx.game, g);
  for (const [key, tile] of Object.entries(state.tiles)) {
    const county = Number(key);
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
  for (const [key, tile] of Object.entries(state.tiles)) {
    const live = tile.items.filter((b) => b.weeks === 0 && !b.seed);
    const sum = { housing: 0, jobs: 0, smoke: 0 };
    for (const b of live) {
      const def = BUILDS[b.kind];
      sum.housing += def.housing ?? 0;
      sum.jobs += def.jobs ?? 0;
      sum.smoke += def.smoke ?? 0;
      if (def.health || def.fun || def.policing) {
        const s = perState.get(g.state[Number(key)]) ?? { health: 0, fun: 0, policing: 0 };
        s.health += def.health ?? 0;
        s.fun += def.fun ?? 0;
        s.policing += def.policing ?? 0;
        perState.set(g.state[Number(key)], s);
      }
    }
    if (tile.cityId) ctx.emit({ type: "cities/set_bonus", payload: { cityId: tile.cityId, ...sum } });
  }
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
  for (const tile of Object.values(state.tiles)) {
    if (!tile.town || tile.town.weeks > 0) continue;
    const live = tile.items.filter((b) => b.weeks === 0);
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
      if (county >= 0 && !tile.cityId && !tile.town) tile.cityId = city.id;
    }
  }
  return state;
}

export const tilesModule: GameModule<TilesState> = {
  id: "tiles",
  dependsOn: ["cities", "clock", "economy", "military", "population", "theater"],
  initState: initTilesState,
  handleOrder: handleTilesOrder,
  onEvent: onTilesEvent,
};

export const tilesApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getTiles: (game: GameState) => slice(game)?.tiles ?? {},
  getTile: (game: GameState, county: number) => slice(game)?.tiles[county],
  city: (game: GameState, county: number) => cityOn(game, slice(game)?.tiles[county]),
  slots: (game: GameState, county: number) => slotsFor(cityOn(game, slice(game)?.tiles[county]).level),
  // county slots used (state and national buildings don't count)
  used: (game: GameState, county: number) => provinceItems(slice(game)?.tiles[county]),
  stateSlots: (game: GameState, stateId: string) => ({ used: stateSlotsUsed(game, stateId), total: STATE_SLOTS }),
  nationCount: (game: GameState, kind: BuildKind) => countKind(game, (b) => b.kind === kind),
  categories: CATEGORIES,
  whyNot: (game: GameState, county: number, kind: BuildKind) => whyNot(game, county, slice(game)?.tiles[county], kind),
  canFound: (game: GameState, county: number) => { const t = slice(game)?.tiles[county]; return !t?.cityId && !t?.town; },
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

export type { TilesState, Tile, Building } from "./state";
export type { BuildKind, BuildDef } from "./data";
