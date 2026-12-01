// what makes a city grow: jobs, housing, services, crime and smoke

import type { GameState, Modifier } from "../../core";
import { economyApi } from "../economy";
import { populationApi } from "../population";
import { DISTRICTS, SERVICES, type Service } from "./data/districts";
import type { City } from "./state";

export function cityStats(game: GameState, city: City) {
  let housing = 0;
  let jobs = 0;
  let pollution = 0;
  for (const kind of city.grid) {
    housing += DISTRICTS[kind].housing * city.density;
    jobs += DISTRICTS[kind].jobs * city.density;
    pollution += DISTRICTS[kind].pollution;
  }
  if (city.bonus) {
    housing += city.bonus.housing;
    jobs += city.bonus.jobs;
    pollution += city.bonus.smoke;
  }
  // people per job: families, kids, retirees
  const jobCapacity = jobs * 2.4;
  const coverage: Record<Service, number> = {} as Record<Service, number>;
  const needed = recommendedLevel(city.population);
  for (const service of Object.keys(SERVICES) as Service[]) {
    coverage[service] = Math.min(1.5, city.services[service] / needed);
  }
  const smoke = Math.max(0, pollution / Math.max(1, city.grid.length) - coverage.transit * 0.25);
  const crime = populationApi.getCrime(game, city.stateId) * (1.2 - Math.min(1, coverage.police) * 0.4);
  return { housing, jobs, jobCapacity, coverage, pollution: smoke, crime };
}

// how many service levels a city this size needs for full coverage
export function recommendedLevel(population: number): number {
  return Math.max(1, Math.min(5, population / 800 + 0.6));
}

// yearly growth rate and why
export function growth(game: GameState, city: City): { value: number; modifiers: Modifier[] } {
  const stats = cityStats(game, city);
  const modifiers: Modifier[] = [];
  const room = Math.min(stats.housing, stats.jobCapacity);
  modifiers.push({ value: Math.max(-0.06, Math.min(0.06, ((room - city.population) / Math.max(1, city.population)) * 0.25)), source: "city:room", label: room > city.population ? "Jobs and homes to spare" : "Not enough jobs or homes" });
  const unemployment = economyApi.getStateUnemployment(game, city.stateId);
  modifiers.push({ value: -(unemployment - 0.1) * 0.1, source: "economy:unemployment", label: "Work in the region" });
  const services = (stats.coverage.hospitals + stats.coverage.schools + stats.coverage.fire) / 3;
  modifiers.push({ value: (Math.min(1.2, services) - 0.7) * 0.02, source: "city:services", label: "Hospitals, schools, fire" });
  modifiers.push({ value: -(stats.crime - 0.3) * 0.04, source: "city:crime", label: "Crime" });
  modifiers.push({ value: -stats.pollution * 0.02, source: "city:pollution", label: "Smoke and soot" });
  const value = Math.max(-0.05, Math.min(0.08, modifiers.reduce((s, m) => s + m.value, 0)));
  return { value, modifiers };
}

// federal grants for city services, millions a year
export function serviceCost(city: City): number {
  const levels = Object.values(city.services).reduce((a, b) => a + b, 0);
  return levels * 0.6 * Math.max(0.3, city.population / 500);
}
