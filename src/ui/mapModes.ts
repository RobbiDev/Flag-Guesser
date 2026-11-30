// how the map is colored. each mode reads module apis; modules that aren't
// there just leave the map in its political colors.

import type { GameState } from "../core";
import type { MapMarker } from "../render/WorldMap";
import { hashString } from "../core";
import { economyApi } from "../modules/economy";
import { populationApi } from "../modules/population";
import { territoryApi } from "../modules/territory";
import { electionsApi } from "../modules/elections";
import { eventsApi } from "../modules/events";
import { diplomacyApi } from "../modules/diplomacy";
import { militaryApi } from "../modules/military";
import { citiesApi } from "../modules/cities";
import { projectsApi } from "../modules/projects";
import { mapNames } from "./mapNames";

export interface MapMode {
  id: string;
  label: string;
  legend?: string;
  stateColor: (game: GameState, stateId: string) => number;
  countryColor: (game: GameState, countryId: string) => number;
}

// muted political colors, picked from the id so they never change between runs
const PALETTE = [0x3d4a3c, 0x4a3f36, 0x3a4250, 0x4d3d45, 0x40483a, 0x494136, 0x37474a, 0x4a3a3a, 0x3f3f4f, 0x45493a, 0x3b4540, 0x4f4538];
const FIXED: Record<string, number> = {
  USA: 0x2f5d8a, GBR: 0x7a3b3b, FRA: 0x3d5f8f, GER: 0x5a5a5a, ITA: 0x4f6b3a, JPN: 0x8a6d3b,
  SOV: 0x6e2f2f, CHN: 0x6b6b3a, ESP: 0x8a7a3a, CAN: 0x7a4a4a, MEX: 0x4a6a4a,
};

export function politicalColor(countryId: string): number {
  return FIXED[countryId] ?? PALETTE[hashString(countryId) % PALETTE.length];
}

// blend from red (0) through grey to green (1)
export function scaleColor(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const bad = [0xb8, 0x45, 0x3a];
  const mid = [0x4a, 0x50, 0x58];
  const good = [0x4c, 0x9a, 0x58];
  const [a, b, u] = clamped < 0.5 ? [bad, mid, clamped * 2] : [mid, good, (clamped - 0.5) * 2];
  const mix = (i: number) => Math.round(a[i] + (b[i] - a[i]) * u);
  return (mix(0) << 16) | (mix(1) << 8) | mix(2);
}

const US_STATE = 0x2f5d8a;

// a merged-away state's shape shows the state it joined
function resolved(fn: (game: GameState, stateId: string) => number) {
  return (game: GameState, stateId: string) => fn(game, territoryApi.resolve(game, stateId));
}

export const mapModes: MapMode[] = [
  {
    id: "political",
    label: "Political",
    stateColor: () => US_STATE,
    // annexed countries take their conqueror's color
    countryColor: (game, id) => politicalColor(diplomacyApi.getController(game, id)),
  },
  {
    id: "diplomacy",
    label: "Opinion",
    legend: "How each country feels about us: red hostile, green friendly",
    stateColor: () => US_STATE,
    countryColor: (game, id) => (id === "USA" ? US_STATE : diplomacyApi.getController(game, id) !== id ? 0x1e252d : scaleColor((diplomacyApi.getOpinionOfUs(game, id) + 50) / 100)),
  },
  {
    id: "blocs",
    label: "Blocs",
    legend: "Allies blue, Axis grey, Comintern red, at war outlined by fire",
    stateColor: () => US_STATE,
    countryColor: (game, id) => {
      const controller = diplomacyApi.getController(game, id);
      const country = diplomacyApi.getCountry(game, controller);
      const atWar = diplomacyApi.isAtWar(game, controller);
      const base = country?.alignment === "allies" ? 0x3d5f8f : country?.alignment === "axis" ? 0x5a5a5a : country?.alignment === "comintern" ? 0x7a2f2f : 0x2a3038;
      return atWar ? (base & 0xfefefe) + 0x301000 : base;
    },
  },
  {
    id: "unemployment",
    label: "Jobs",
    legend: "Unemployment: green under 8%, red over 25%",
    stateColor: resolved((game, id) => scaleColor(1 - (economyApi.getStateUnemployment(game, id) - 0.08) / 0.17)),
    countryColor: dimmed,
  },
  {
    id: "approval",
    label: "Approval",
    legend: "Approval of the president: red under 35%, green over 65%",
    stateColor: resolved((game, id) => scaleColor((populationApi.getStateMood(game, id) - 35) / 30)),
    countryColor: dimmed,
  },
  {
    id: "radicalism",
    label: "Unrest",
    legend: "Radicalism: green is calm, red is boiling",
    stateColor: resolved((game, id) => scaleColor(1 - populationApi.getStateRadicalism(game, id) / 0.45)),
    countryColor: dimmed,
  },
  {
    id: "crime",
    label: "Crime",
    legend: "Crime: green is safe, red is dangerous",
    stateColor: resolved((game, id) => scaleColor(1 - (populationApi.getCrime(game, id) - 0.15) / 0.4)),
    countryColor: dimmed,
  },
  {
    id: "election",
    label: "Election",
    legend: "Forecast: blue is yours, red is theirs",
    stateColor: resolved((game, id) => {
      const share = electionsApi.forecast(game, id);
      const t = Math.max(0, Math.min(1, (share - 0.35) / 0.3));
      const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
      return (mix(0xb8, 0x2f) << 16) | (mix(0x3a, 0x6a) << 8) | mix(0x3a, 0xb8);
    }),
    countryColor: dimmed,
  },
  {
    id: "power",
    label: "Power",
    legend: "Share of homes with electricity",
    stateColor: resolved((game, id) => scaleColor(territoryApi.getState(game, id)?.infrastructure.power ?? 0)),
    countryColor: dimmed,
  },
];

function dimmed(): number {
  return 0x1e252d;
}

// things drawn on top of the map (cities, bases, armies)
const BASE_COLORS = { army: 0x6b8f4a, air: 0x5b8fd6, naval: 0x2f5d8a, training: 0xb8a04a };

export const markerSources: Array<(game: GameState) => MapMarker[]> = [
  // cities: circles that grow with population
  (game) =>
    citiesApi.getCities(game).map((c) => {
      mapNames.cities[c.id] = c.name;
      return { id: c.id, kind: "city" as const, lon: c.lon, lat: c.lat, size: 5 + Math.sqrt(c.population) / 4, color: 0xd9dee5, label: c.name };
    }),
  // projects: diamonds while they're being built
  (game) =>
    projectsApi.getProjects(game).filter((p) => p.status === "building" || p.status === "done").map((p) => ({ id: `project:${p.id}`, kind: "project" as const, lon: p.lon, lat: p.lat, size: 9, color: p.status === "done" ? 0x6fbf73 : 0xe8b04a, label: p.name })),
  // bases: small squares
  (game) =>
    militaryApi.getBases(game).filter((b) => b.open).map((b) => ({ id: `base:${b.id}`, kind: "base" as const, lon: b.lon, lat: b.lat, size: 7, color: BASE_COLORS[b.kind], label: b.name })),
  // armies at the front: triangles on the enemy
  (game) =>
    militaryApi.getFronts(game).map((f, i) => {
      const enemy = diplomacyApi.getCountry(game, f.enemy);
      const army = militaryApi.getArmies(game).find((a) => a.id === f.armyId);
      return { id: `army:${f.armyId}`, kind: "army" as const, lon: (enemy?.centroid[0] ?? 0) + i * 0.8, lat: (enemy?.centroid[1] ?? 0) + 1.5, size: 14, color: 0xe8b04a, label: army?.name ?? "Army" };
    }),
  // pulsing rings where something needs you
  (game) =>
    eventsApi.getPending(game).flatMap((e) => {
      const s = e.stateId ? territoryApi.getState(game, e.stateId) : undefined;
      return s ? [{ id: `event:${e.id}`, kind: "event" as const, lon: s.centroid[0], lat: s.centroid[1], size: 12, color: 0xe8b04a, label: "Event" }] : [];
    }),
];
