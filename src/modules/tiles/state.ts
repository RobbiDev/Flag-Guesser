// every us county is a tile. a tile can hold a city (one of the big cities, or a town you found)
// and a few buildings. only counties with something on them are stored.

import type { GameState, InitContext } from "../../core";
import { citiesApi } from "../cities";
import { graphForScenario, type Graph } from "../theater";
import { BUILDS, levelOf, slotsFor, type BuildKind } from "./data";

export interface Building {
  id: number;
  kind: BuildKind;
  weeks: number; // weeks of building left, 0 = standing
  razing?: number; // weeks until it's torn down
  seed?: boolean; // there at the start: already counted in the economy, so it adds nothing new
}

export interface Tile {
  cityId?: string; // one of the cities module's cities sits here
  town?: { name: string; people: number; weeks: number; founded: number }; // a town you founded (people in thousands)
  items: Building[];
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

// the starting map: each big city in its county with districts in town, and farms, factories,
// suburbs, quarries and bases in the counties around it
export function initTilesState({ scenario, game }: InitContext): TilesState {
  const state: TilesState = { tiles: {}, nextId: 1, sourceKeys: [] };
  const g = graphForScenario(scenario);
  if (!g) return state;
  const add = (tile: Tile, kind: BuildKind) => tile.items.push({ id: state.nextId++, kind, weeks: 0, seed: true });
  for (const city of citiesApi.getCities(game)) {
    const home = homeCounty(g, city.stateId, city.lon, city.lat);
    if (home < 0 || state.tiles[home]?.cityId) continue;
    const level = levelOf(city.population);
    const tile: Tile = { cityId: city.id, items: [] };
    const inTown: BuildKind[] = (["suburb", "industry", "rail", "hospital", "university", "suburb", "power"] as BuildKind[]).slice(0, 1 + level);
    if (g.coastal[home] && city.population > 400) inTown.splice(1, 0, "port");
    inTown.slice(0, slotsFor(level)).forEach((kind) => add(tile, kind));
    state.tiles[home] = tile;
    const picks: BuildKind[][] = [["farm"], ["suburb", "farm"], ["industry"], ["farm", "farm"], ["park"], ["mine"], ["military"]];
    nearest(g, home, 2 + level).forEach((county, i) => {
      if (state.tiles[county]) return;
      const t: Tile = { items: [] };
      // suburbs only go next to a city in this game, so open land gets a farm instead
      for (const kind of picks[(i + city.name.length) % picks.length]) add(t, BUILDS[kind].any ? kind : "farm");
      state.tiles[county] = t;
    });
  }
  return state;
}

export function tileOf(state: TilesState, county: number): Tile | undefined {
  return state.tiles[county];
}

export type { GameState };
