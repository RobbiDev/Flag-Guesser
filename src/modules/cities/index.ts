// cities: the big cities on the map, their districts and services, and new towns

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { CLOCK_EVENTS } from "../clock";
import { territoryApi } from "../territory";
import { DISTRICTS, GRID_WIDTH, MAX_ROWS, SERVICES, type DistrictKind, type Service } from "./data/districts";
import { cityStats, growth, serviceCost } from "./model";
import { densityFor, initCitiesState, layoutCity, type CitiesState, type City } from "./state";

export type CitiesOrder =
  | { type: "cities/zone"; cityId: string; districtIndex: number; district: DistrictKind }
  | { type: "cities/service"; cityId: string; service: Service; delta: number }
  | { type: "cities/expand"; cityId: string }
  | { type: "cities/found"; name: string; stateId: string; kind: "planned" | "military" | "company" };

function monthly(state: CitiesState, ctx: ModuleContext) {
  let grants = 0;
  for (const city of state.cities) {
    const rate = growth(ctx.game, city).value;
    const before = city.population;
    city.population = Math.max(5, Math.round(city.population * (1 + rate / 12) * 10) / 10);
    const stats = cityStats(ctx.game, city);
    // growth beyond the state's normal growth moves people into the state
    const extra = (city.population - before) * 1000 - before * 1000 * (0.007 / 12);
    if (Math.abs(extra) > 500) ctx.emit({ type: "territory/population_shift", payload: { stateId: city.stateId, people: Math.round(extra) } });
    // well-policed, well-served big cities make the whole state calmer and happier
    const share = Math.min(1, (city.population * 1000) / Math.max(1, territoryApi.getPopulation(ctx.game, city.stateId)));
    ctx.emit({ type: "population/set_source", payload: { key: `city:${city.id}:police`, target: "crime", stateId: city.stateId, value: -Math.round((Math.min(1, stats.coverage.police) - 0.5) * 0.06 * share * 1000) / 1000, label: `${city.name} police` } });
    ctx.emit({ type: "population/set_source", payload: { key: `city:${city.id}:schools`, target: "approval", group: "youth", stateId: city.stateId, value: Math.round((Math.min(1.2, stats.coverage.schools) - 0.6) * 6 * share * 10) / 10, label: `${city.name} schools` } });
    ctx.emit({ type: "population/set_source", payload: { key: `city:${city.id}:hospitals`, target: "approval", group: "retirees", stateId: city.stateId, value: Math.round((Math.min(1.2, stats.coverage.hospitals) - 0.6) * 6 * share * 10) / 10, label: `${city.name} hospitals` } });
    grants += serviceCost(city);
  }
  ctx.emit({ type: "economy/set_external_line", payload: { line: "city_grants", value: Math.round(grants), label: "Grants for city services" } });
}

function onCitiesEvent(state: CitiesState, event: BusEvent, ctx: ModuleContext): CitiesState {
  if (event.type === "territory/borders_changed" && event.payload?.kind === "merge") {
    for (const city of state.cities) if (city.stateId === event.payload.from) city.stateId = String(event.payload.into);
  }
  // buildings on the county map add homes and jobs to the city that sits there
  if (event.type === "cities/set_bonus") {
    const p = event.payload ?? {};
    const city = state.cities.find((c) => c.id === p.cityId);
    if (city) {
      const bonus = { housing: Number(p.housing ?? 0), jobs: Number(p.jobs ?? 0), smoke: Number(p.smoke ?? 0) };
      if (bonus.housing || bonus.jobs || bonus.smoke) city.bonus = bonus;
      else delete city.bonus;
    }
  }
  if (event.type === CLOCK_EVENTS.newMonth) monthly(state, ctx);
  if (event.type === CLOCK_EVENTS.newYear) for (const city of state.cities) city.history = [...city.history, Math.round(city.population)].slice(-40);
  return state;
}

function handleCitiesOrder(state: CitiesState, order: Order, ctx: ModuleContext): CitiesState {
  const o = order as CitiesOrder;
  const city = "cityId" in o ? state.cities.find((c) => c.id === o.cityId) : undefined;
  switch (o.type) {
    case "cities/zone": {
      if (!city || !DISTRICTS[o.district] || o.districtIndex < 0 || o.districtIndex >= city.grid.length) break;
      if (city.grid[o.districtIndex] === o.district) break;
      if (o.district === "port" && !city.port) break;
      city.grid[o.districtIndex] = o.district;
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -DISTRICTS[o.district].cost, label: `Zoning in ${city.name}` } });
      // new factories add to the state's industry
      if (o.district === "industrial") {
        const good = city.industry.includes("cars") ? "consumer_goods" : city.industry.includes("steel") ? "steel" : city.industry.includes("chemicals") ? "chemicals" : "machinery";
        ctx.emit({ type: "economy/add_capacity", payload: { stateId: city.stateId, good, amount: 0.15 } });
        ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", stateId: city.stateId, value: -0.002, days: 365, source: `city:${city.id}:zone:${o.districtIndex}`, label: `New factories in ${city.name}` } });
      }
      break;
    }
    case "cities/service": {
      if (!city || !SERVICES[o.service]) break;
      const next = Math.max(0, Math.min(5, city.services[o.service] + Math.sign(o.delta)));
      if (next > city.services[o.service]) ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -4 * next, label: `${SERVICES[o.service].label} in ${city.name}` } });
      city.services[o.service] = next;
      break;
    }
    case "cities/expand":
      if (!city || city.rows >= MAX_ROWS) break;
      city.rows += 1;
      city.grid.push(...Array(GRID_WIDTH).fill("empty"));
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -8, label: `Expanding ${city.name}` } });
      break;
    case "cities/found": {
      const usState = territoryApi.getState(ctx.game, o.stateId);
      const name = String(o.name ?? "").trim().slice(0, 30);
      if (!usState || !name || state.cities.some((c) => c.name === name)) break;
      const layout = layoutCity(ctx.rng, 20, false, false);
      const grid = layout.grid;
      if (o.kind === "military") grid[grid.indexOf("residential")] = "military";
      if (o.kind === "company") grid[grid.indexOf("residential")] = "industrial";
      const city: City = {
        id: `city_${state.nextId++}`, name, stateId: o.stateId,
        lon: usState.centroid[0] + ctx.rng.normal(0, 1), lat: usState.centroid[1] + ctx.rng.normal(0, 0.7),
        population: 20, port: false, industry: o.kind === "company" ? ["machinery"] : [], rows: layout.rows, grid, density: densityFor(20, grid),
        services: { hospitals: 1, schools: 1, police: 1, transit: 0, fire: 1 }, founded: { day: ctx.game.meta.day, kind: o.kind }, history: [20],
      };
      state.cities.push(city);
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -40, label: `Founding ${name}` } });
      ctx.emit({ type: "cities/founded", payload: { name, stateId: o.stateId } });
      break;
    }
  }
  return state;
}

function slice(game: GameState) {
  return readSlice<CitiesState>(game, "cities");
}

export const citiesModule: GameModule<CitiesState> = {
  id: "cities",
  dependsOn: ["territory", "economy", "population", "clock"],
  initState: initCitiesState,
  handleOrder: handleCitiesOrder,
  onEvent: onCitiesEvent,
};

export const citiesApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getCities: (game: GameState) => slice(game)?.cities ?? [],
  getCity: (game: GameState, id: string) => slice(game)?.cities.find((c) => c.id === id),
  getCitiesIn: (game: GameState, stateId: string) => (slice(game)?.cities ?? []).filter((c) => c.stateId === stateId),
  stats: (game: GameState, city: City) => cityStats(game, city),
  growth: (game: GameState, city: City) => growth(game, city),
  serviceCost,
  // research from universities, for the tech module
  universities(game: GameState): number {
    return (slice(game)?.cities ?? []).reduce((sum, c) => sum + c.grid.filter((k) => k === "university").length, 0);
  },
  districts: DISTRICTS,
  services: SERVICES,
  gridWidth: GRID_WIDTH,
  maxRows: MAX_ROWS,
};

export type { CitiesState, City } from "./state";
export type { DistrictKind, Service } from "./data/districts";
