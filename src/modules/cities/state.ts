// cities: population, a grid of districts, and services

import { z } from "zod";
import type { InitContext, Rng } from "../../core";
import { DISTRICTS, GRID_WIDTH, type DistrictKind, type Service } from "./data/districts";

export interface City {
  id: string;
  name: string;
  stateId: string;
  lon: number;
  lat: number;
  population: number; // thousands
  port: boolean;
  industry: string[];
  rows: number;
  grid: DistrictKind[]; // GRID_WIDTH x rows
  density: number; // how many people a block holds compared to a small town
  services: Record<Service, number>; // level 0 to 5
  founded?: { day: number; kind: string };
  history: number[]; // population at the start of each year
  // homes, jobs and smoke from buildings on the county map (the tiles module), in thousands
  bonus?: { housing: number; jobs: number; smoke: number };
}

export interface CitiesState {
  cities: City[];
  nextId: number;
}

const citySchema = z.object({
  id: z.string(), name: z.string(), stateId: z.string(), population: z.number(), lon: z.number(), lat: z.number(),
  port: z.boolean().optional(), industry: z.array(z.string()),
});

// lay out a starting city: government in the middle, shops around it,
// factories on one side, the port on the water side, homes everywhere else
export function layoutCity(rng: Rng, population: number, port: boolean, big: boolean): { rows: number; grid: DistrictKind[] } {
  const rows = Math.min(8, Math.max(4, Math.round(Math.sqrt(population) / 6)));
  const grid: DistrictKind[] = Array(GRID_WIDTH * rows).fill("empty");
  const cells = Math.min(grid.length - 4, Math.max(8, Math.round(population / 28)));
  const cx = Math.floor(GRID_WIDTH / 2);
  const cy = Math.floor(rows / 2);
  const order = grid
    .map((_, i) => ({ i, d: Math.hypot((i % GRID_WIDTH) - cx, Math.floor(i / GRID_WIDTH) - cy) + rng.next() * 0.8 }))
    .sort((a, b) => a.d - b.d)
    .map((x) => x.i);
  const used = order.slice(0, cells);
  used.forEach((index, n) => {
    const x = index % GRID_WIDTH;
    if (n === 0) grid[index] = "government";
    else if (n < 1 + Math.ceil(cells * 0.14)) grid[index] = "commercial";
    else if (port && x === 0) grid[index] = "port";
    else if (x >= GRID_WIDTH - 3 && n % 3 !== 0) grid[index] = "industrial";
    else grid[index] = "residential";
  });
  if (port && !grid.includes("port")) grid[cy * GRID_WIDTH] = "port";
  if (big) {
    const spot = used.find((i) => grid[i] === "residential");
    if (spot !== undefined) grid[spot] = "university";
  }
  return { rows, grid };
}

function startingServices(population: number): Record<Service, number> {
  const level = Math.max(1, Math.min(5, Math.round(population / 800 + 0.6) - 1));
  return { hospitals: level, schools: level, police: level, transit: Math.max(0, level - 1), fire: level };
}

// set density so the starting layout houses and employs about everyone
export function densityFor(population: number, grid: DistrictKind[]): number {
  let housing = 0;
  let jobs = 0;
  for (const kind of grid) {
    housing += DISTRICTS[kind].housing;
    jobs += DISTRICTS[kind].jobs * 2.4;
  }
  return Math.round((population / Math.max(1, Math.min(housing, jobs))) * 1.04 * 1000) / 1000;
}

export function initCitiesState({ scenario, rng }: InitContext): CitiesState {
  const data = z.object({ cities: z.array(citySchema) }).parse(scenario.data.cities ?? { cities: [] });
  const cities: City[] = data.cities.map((c) => {
    const layout = layoutCity(rng, c.population, !!c.port, c.population > 700);
    return {
      id: c.id, name: c.name, stateId: c.stateId, lon: c.lon, lat: c.lat, population: c.population,
      port: !!c.port, industry: c.industry, rows: layout.rows, grid: layout.grid, density: densityFor(c.population, layout.grid),
      // big cities start a bit under-served, so there's something to fix
      services: startingServices(c.population),
      history: [c.population],
    };
  });
  return { cities, nextId: 1 };
}
