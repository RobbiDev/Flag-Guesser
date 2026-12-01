// the us armed forces: units, bases, armies, generals, fronts, the production queue

import { z } from "zod";
import type { InitContext } from "../../core";
import { charactersApi, type Character } from "../characters";
import type { Stance, UnitType } from "./data/units";

export interface Unit {
  id: string;
  type: UnitType;
  name: string;
  strength: number; // 0 to 1
  experience: number; // 0 to 1
  baseId: string | null;
  armyId: string | null;
}

export interface Base {
  id: string;
  name: string;
  kind: "army" | "air" | "naval" | "training";
  stateId: string;
  lon: number;
  lat: number;
  capacity: number;
  readiness: number; // 0 to 1
  morale: number;
  security: number;
  commander: Character;
  open: boolean;
  upgrades: string[];
}

export interface General extends Character {
  experience: number;
}

export interface Army {
  id: string;
  name: string;
  generalId: string | null;
  unitIds: string[];
}

export interface Front {
  id: string;
  armyId: string;
  warId: string;
  enemy: string;
  stance: Stance;
  province: number; // how many provinces taken
  depth: number; // provinces until they fall
  progress: number; // 0 to 100 into the current province
  entrenchment: number; // enemy dug in, 0 to 1
  arriveDay: number; // troops still on the way until then
  lastBattle?: { day: number; ours: number; theirs: number; won: boolean };
}

export interface QueueItem {
  id: string;
  type: UnitType;
  progress: number; // 0 to 1
  baseId: string | null;
}

export interface MilitaryState {
  units: Unit[];
  bases: Base[];
  armies: Army[];
  generals: General[];
  fronts: Front[];
  queue: QueueItem[];
  casualties: number; // men lost, all time
  warWeariness: number; // 0 to 1
  readinessBoost: number;
  terrain: Record<string, string>;
  nextId: number;
  log: Array<{ day: number; text: string }>;
  pauseRequestedDay?: number;
  groundWar?: Record<string, number>; // enemy -> last day the map war reported fighting them
}

const scenarioSchema = z.object({
  bases: z.array(z.object({ id: z.string(), name: z.string(), kind: z.enum(["army", "air", "naval", "training"]), stateId: z.string(), lon: z.number(), lat: z.number(), capacity: z.number() })),
  units: z.array(z.object({ type: z.string(), count: z.number(), base: z.array(z.string()) })),
  generals: z.array(z.object({ name: z.string(), age: z.number(), skill: z.number(), traits: z.array(z.string()) })),
  terrain: z.record(z.string()),
});

const ORDINAL = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

export function unitName(type: UnitType, n: number): string {
  switch (type) {
    case "infantry": return `${ORDINAL(n)} Infantry Division`;
    case "armor": return `${ORDINAL(n)} Armored Division`;
    case "artillery": return `${ORDINAL(n)} Field Artillery`;
    case "fighters": return `${ORDINAL(n)} Pursuit Group`;
    case "bombers": return `${ORDINAL(n)} Bomb Group`;
    case "destroyers": return `Destroyer Squadron ${n}`;
    case "battleships": return `Battleship ${n}`;
    case "carriers": return `Carrier ${n}`;
  }
}

export function initMilitaryState({ scenario, rng }: InitContext): MilitaryState {
  const data = scenarioSchema.parse(scenario.data.military);
  let nextId = 1;
  const bases: Base[] = data.bases.map((b) => ({
    ...b,
    readiness: 0.45,
    morale: 0.6,
    security: 0.5,
    commander: charactersApi.generate(rng, `cmdr_${nextId++}`, { ageMin: 48, ageMax: 62 }),
    open: true,
    upgrades: [],
  }));
  const units: Unit[] = [];
  const counters: Record<string, number> = {};
  for (const group of data.units) {
    for (let i = 0; i < group.count; i++) {
      const type = group.type as UnitType;
      counters[type] = (counters[type] ?? 0) + 1;
      units.push({ id: `unit_${nextId++}`, type, name: unitName(type, counters[type]), strength: type === "infantry" ? 0.7 : 0.85, experience: 0.15, baseId: group.base[i] ?? null, armyId: null });
    }
  }
  const generals: General[] = data.generals.map((g) => ({
    ...charactersApi.generate(rng, `gen_${nextId++}`), name: g.name, age: g.age, skill: g.skill, traits: g.traits, real: true, experience: 0.3,
  }));
  for (let i = 0; i < 3; i++) generals.push({ ...charactersApi.generate(rng, `gen_${nextId++}`, { ageMin: 50, ageMax: 60 }), traits: pickTraits(rng), experience: 0.1 });
  return { units, bases, armies: [], generals, fronts: [], queue: [], casualties: 0, warWeariness: 0, readinessBoost: 0, terrain: data.terrain, nextId, log: [] };
}

export function pickTraits(rng: InitContext["rng"]): string[] {
  const pool = ["aggressive", "cautious", "logistician", "armor pioneer", "beloved by troops", "glory hound", "defensive genius", "air-minded"];
  const first = rng.pick(pool);
  let second = rng.pick(pool);
  if (second === first) second = rng.pick(pool);
  return second === first ? [first] : [first, second];
}
