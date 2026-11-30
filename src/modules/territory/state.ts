// the us map as the sim sees it: states, their people count, seats and infrastructure

import type { InitContext } from "../../core";
import { territoryScenarioSchema } from "./data/schema";

export interface Infrastructure {
  roads: number; // 0 to 1
  rail: number;
  power: number;
}

export interface UsState {
  id: string;
  name: string;
  capital: string;
  kind: "state" | "territory";
  region: string;
  population: number; // people
  urban: number; // 0 to 1
  houseSeats: number;
  senateSeats: number;
  lean: number; // -1 republican to +1 democratic
  neighbors: string[];
  centroid: [number, number]; // lon, lat
  infrastructure: Infrastructure;
  specialties: Record<string, number>;
  zone?: "military_district" | "economic_zone"; // special zones (layer 9)
  mergedFrom?: string[];
  splitFrom?: string; // carved out of another state (no shape of its own on the map yet)
}

export interface TerritoryState {
  states: Record<string, UsState>;
  order: string[]; // stable order for loops
  pendingHouseReapportion: boolean;
  merged: Record<string, string>; // old state id -> the state it became part of
}

export function initTerritoryState({ scenario }: InitContext): TerritoryState {
  const data = territoryScenarioSchema.parse(scenario.data.territory);
  const states: Record<string, UsState> = {};
  for (const seed of data.states) {
    const south = seed.region === "south";
    const west = seed.region === "west";
    states[seed.id] = {
      id: seed.id,
      name: seed.name,
      capital: seed.capital,
      kind: seed.territory ? "territory" : "state",
      region: seed.region,
      population: Math.round(seed.population * 1e6),
      urban: seed.urban,
      houseSeats: seed.houseSeats,
      senateSeats: seed.territory ? 0 : 2,
      lean: seed.lean,
      neighbors: (data.neighbors[seed.id] ?? []).filter((n) => data.states.some((s) => s.id === n)),
      centroid: (data.centroids[seed.id] as [number, number]) ?? [0, 0],
      // cities got power first, the rural south and west waited (rea was founded in 1935)
      infrastructure: {
        roads: round2(0.35 + seed.urban * 0.45 - (west ? 0.05 : 0)),
        rail: round2(0.4 + seed.urban * 0.45 - (west ? 0.1 : 0)),
        power: round2(0.2 + seed.urban * 0.6 - (south ? 0.08 : 0)),
      },
      specialties: seed.specialties,
    };
  }
  return { states, order: data.states.map((s) => s.id), pendingHouseReapportion: false, merged: {} };
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}
