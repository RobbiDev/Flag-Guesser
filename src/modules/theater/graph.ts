// the province graph the war is fought on: us counties plus every other country's provinces.
// it comes from the scenario (src/scenarios/1936/theater.json) and is too big for save files,
// so it lives in a cache by scenario id. the sim never changes it.

import type { GameState, Scenario } from "../../core";
import { buildScenario } from "../../scenarios";

export interface Graph {
  count: number;
  counties: number; // the first `counties` provinces are us counties
  owner: string[];
  state: string[]; // us state for counties, "" abroad
  lon: Float64Array;
  lat: Float64Array;
  terrain: Uint8Array; // 0 plains, 1 hills, 2 mountains
  coastal: Uint8Array;
  value: Uint8Array; // victory points: capitals 10, big cities 3 to 6, the rest 1
  name: string[];
  nb: number[][];
  byOwner: Map<string, number[]>;
}

interface RawGraph {
  counties: number;
  p: Array<[string, string, number, number, number, number, number, string]>;
  nb: number[][];
}

const cache = new Map<string, Graph>();

function build(raw: RawGraph): Graph {
  const n = raw.p.length;
  const g: Graph = {
    count: n, counties: raw.counties, owner: [], state: [], lon: new Float64Array(n), lat: new Float64Array(n),
    terrain: new Uint8Array(n), coastal: new Uint8Array(n), value: new Uint8Array(n), name: [], nb: raw.nb, byOwner: new Map(),
  };
  raw.p.forEach(([owner, state, lon, lat, terrain, coastal, value, name], i) => {
    g.owner.push(owner);
    g.state.push(state);
    g.lon[i] = lon;
    g.lat[i] = lat;
    g.terrain[i] = terrain;
    g.coastal[i] = coastal;
    g.value[i] = value;
    g.name.push(name);
    let list = g.byOwner.get(owner);
    if (!list) { list = []; g.byOwner.set(owner, list); }
    list.push(i);
  });
  return g;
}

export function registerGraph(scenario: Scenario): Graph | null {
  const raw = scenario.data.theater as RawGraph | undefined;
  if (!raw) return null;
  let g = cache.get(scenario.id);
  if (!g) { g = build(raw); cache.set(scenario.id, g); }
  return g;
}

export function graphOf(game: GameState): Graph | null {
  const id = game.meta.scenarioId;
  const hit = cache.get(id);
  if (hit) return hit;
  try {
    return registerGraph(buildScenario(id));
  } catch {
    return null;
  }
}

// rough distance in km between two provinces
export function distanceKm(g: Graph, a: number, b: number): number {
  const lat = ((g.lat[a] + g.lat[b]) / 2) * (Math.PI / 180);
  // the short way round the world: across the date line if that's nearer
  const dlon = ((((g.lon[a] - g.lon[b]) % 360) + 540) % 360) - 180;
  const dx = dlon * Math.cos(lat) * 111;
  const dy = (g.lat[a] - g.lat[b]) * 111;
  return Math.hypot(dx, dy);
}
