// the world: every country, how it feels about us, treaties, wars, crises

import { z } from "zod";
import type { InitContext } from "../../core";
import { charactersApi } from "../characters";

export type Government = "democracy" | "fascist" | "communist" | "monarchy" | "authoritarian" | "colony";
export type Personality = "aggressive" | "cautious" | "greedy" | "idealist" | "paranoid";

export interface Country {
  id: string;
  name: string;
  government: Government;
  leader: { name: string; personality: Personality; real: boolean };
  capital: string;
  gdp: number; // billions
  army: number; // thousands of soldiers
  navy: number;
  stability: number; // 0 to 1
  major: boolean;
  alignment: string; // "allies", "axis", "comintern", "none"
  controller: string; // who runs it (itself, or an annexer or occupier)
  civilWar?: { startDay: number; rebels: Government; progress: number };
  centroid: [number, number];
  neighbors: string[];
}

export interface Memory {
  label: string;
  value: number;
  day: number;
}

export interface Relation {
  base: number; // starting opinion
  memory: Memory[];
  trust: number; // 0 to 100
  leverage: number; // 0 to 100
  embassy: boolean;
  sanctions: 0 | 1 | 2; // none, sanctions, embargo
  lastAction: Record<string, number>; // action -> day, for cooldowns
}

export type TreatyKind = "trade_agreement" | "non_aggression" | "defensive_alliance" | "military_access" | "guarantee" | "basing_rights"
  // forced on a beaten country at the peace table (a is the winner): run by us, an army cut down, a cut of its wealth
  | "puppet" | "demilitarized" | "resource_rights";

export interface Treaty {
  id: string;
  kind: TreatyKind;
  a: string;
  b: string;
  startDay: number;
  endDay?: number;
}

export interface War {
  id: string;
  name: string;
  attackers: string[];
  defenders: string[];
  target: string;
  goal: "annex" | "puppet" | "territory";
  startDay: number;
  score: number; // -100 to 100, positive = attackers winning
  capitulated?: boolean; // beaten by us: they've laid down their arms and wait for our terms at the peace table
}

export interface Crisis {
  id: string;
  aggressor: string;
  target: string;
  label: string;
  tension: number; // 0 to 100
  startDay: number;
  mediated: number; // how much mediation has gone in
  goalId?: string;
}

export interface Trip {
  id: string;
  country: string;
  goal: "treaty" | "trade" | "calm" | "support";
  envoy: "secretary" | "vice_president" | "president";
  departDay: number;
  arriveDay: number;
  returnDay: number;
  result?: string;
}

// what an alliance leader asks of its members
export type RequirementKind = "army" | "dues" | "troops" | "embargo";
export type Level = 0 | 1 | 2 | 3; // none, light, standard, heavy

export interface Requirements {
  army: Level; // a minimum army for the size of the economy
  dues: Level; // a yearly share of the economy paid into the common fund
  troops: boolean; // join the alliance's wars
  rival: string | null; // no trade or pacts with this country
}

// how one member is doing: a score per requirement each month (0 to 1), newest last, twelve kept
export interface MemberRecord {
  joinedDay: number;
  strain: number; // 0 to 100, how much the demands chafe. past 85 they walk out
  history: Record<RequirementKind, number[]>;
  why: Record<RequirementKind, string>;
  warnedDay?: number;
  sanctionedDay?: number;
  cutRival?: string; // the rival it has stopped dealing with
  paid: number; // dues paid so far, millions
}

export interface Alliance {
  id: string; // the three old blocs keep their old alignment names: "allies", "axis", "comintern"
  name: string;
  leader: string;
  members: string[]; // the leader included
  founded: number;
  color: string;
  requirements: Requirements;
  records: Record<string, MemberRecord>; // every member but the leader
  former: Record<string, number>; // who left or was thrown out, and when
  fund: number[]; // dues collected each month, newest last
  log: Array<{ day: number; text: string }>;
}

export interface DiplomacyState {
  countries: Record<string, Country>;
  order: string[];
  us: Record<string, Relation>;
  aiOpinion: Record<string, Record<string, number>>; // major -> country -> opinion
  treaties: Treaty[];
  wars: War[];
  pastWars: War[];
  crises: Crisis[];
  trips: Trip[];
  missions: Array<{ country: string; startDay: number }>;
  influence: number;
  diplomats: number;
  tension: number; // world tension 0 to 100
  tensionLog: Array<{ day: number; value: number; label: string }>;
  assembly: { name: string; members: string[] };
  worldOpinion: number; // how the world sees us
  nextId: number;
  pauseRequestedDay?: number;
  // alliances are who is with whom. country.alignment is kept in step with them for old code
  alliances: Record<string, Alliance>;
  allianceOrder: string[];
  offers: Array<{ allianceId: string; day: number }>; // alliances that have asked us in
  payDues: boolean; // whether we pay what an alliance we joined asks
}

const seedSchema = z.object({
  id: z.string(), name: z.string(), government: z.enum(["democracy", "fascist", "communist", "monarchy", "authoritarian", "colony"]),
  leader: z.string(), personality: z.enum(["aggressive", "cautious", "greedy", "idealist", "paranoid"]), capital: z.string(),
  gdp: z.number(), army: z.number(), navy: z.number(), opinion: z.number(), league: z.boolean(), major: z.boolean().optional(),
});
const scenarioSchema = z.object({
  countries: z.array(seedSchema),
  alignments: z.record(z.string()),
  treaties: z.array(z.object({ kind: z.string(), a: z.string(), b: z.string() })),
  neighbors: z.record(z.array(z.string())),
  centroids: z.record(z.array(z.number())),
  tension: z.number(),
});

const SAME_IDEOLOGY_BONUS: Record<Government, Government[]> = {
  democracy: ["democracy"], fascist: ["fascist", "authoritarian"], communist: ["communist"],
  monarchy: ["monarchy", "democracy"], authoritarian: ["authoritarian", "fascist"], colony: [],
};

// a few countries start out shaky // verify
const STABILITY_1936: Record<string, number> = { CHN: 0.4, ESP: 0.45, ETH: 0.4, MEX: 0.55, GER: 0.75, SOV: 0.65, JPN: 0.65 };

export function ideologyOpinion(a: Government, b: Government): number {
  if (a === b) return 25;
  if (SAME_IDEOLOGY_BONUS[a]?.includes(b)) return 10;
  if ((a === "fascist" && b === "communist") || (a === "communist" && b === "fascist")) return -50;
  if ((a === "democracy" && b === "fascist") || (a === "fascist" && b === "democracy")) return -20;
  return -5;
}

export function initDiplomacyState({ scenario, rng }: InitContext): DiplomacyState {
  const data = scenarioSchema.parse(scenario.data.diplomacy);
  const countries: Record<string, Country> = {};
  const us: Record<string, Relation> = {};
  for (const seed of data.countries) {
    countries[seed.id] = {
      id: seed.id,
      name: seed.name,
      government: seed.government,
      leader: { name: seed.leader || `${charactersApi.name(rng)}`, personality: seed.personality, real: !!seed.leader },
      capital: seed.capital,
      gdp: seed.gdp,
      army: seed.army,
      navy: seed.navy,
      stability: STABILITY_1936[seed.id] ?? (seed.government === "democracy" ? 0.75 : 0.6),
      major: !!seed.major,
      alignment: data.alignments[seed.id] ?? "none",
      controller: seed.id,
      centroid: (data.centroids[seed.id] as [number, number]) ?? [0, 0],
      neighbors: data.neighbors[seed.id] ?? [],
    };
    if (seed.id === "USA") continue;
    us[seed.id] = {
      base: seed.opinion,
      memory: [],
      trust: 50,
      leverage: Math.min(60, Math.round(10 + (83 / Math.max(0.5, seed.gdp)) * 0.3)),
      embassy: seed.gdp >= 0.08 || seed.major === true,
      sanctions: 0,
      lastAction: {},
    };
  }
  const aiOpinion: Record<string, Record<string, number>> = {};
  for (const seed of data.countries.filter((s) => s.major)) {
    aiOpinion[seed.id] = {};
    for (const other of data.countries) {
      if (other.id === seed.id) continue;
      aiOpinion[seed.id][other.id] = ideologyOpinion(seed.government, other.government) + (data.alignments[seed.id] && data.alignments[seed.id] === data.alignments[other.id] ? 30 : 0);
    }
  }
  let nextId = 1;
  const treaties: Treaty[] = data.treaties.map((t) => ({ id: `treaty_${nextId++}`, kind: t.kind as TreatyKind, a: t.a, b: t.b, startDay: 0 }));
  return {
    countries,
    order: data.countries.map((c) => c.id),
    us,
    aiOpinion,
    treaties,
    wars: [],
    pastWars: [],
    crises: [],
    trips: [],
    missions: [],
    influence: 30,
    diplomats: 3,
    tension: data.tension,
    tensionLog: [],
    assembly: { name: "League of Nations", members: data.countries.filter((c) => c.league).map((c) => c.id) },
    worldOpinion: 0,
    nextId,
    ...blocsFromAlignment(countries, 0),
    offers: [],
    payDues: true,
  };
}

// the blocs the scenario (or an old save) names become real alliances, each run by its strongest hand
const BLOCS: Record<string, { name: string; leader: string; color: string }> = {
  allies: { name: "The Allies", leader: "GBR", color: "#4a6fa8" },
  axis: { name: "The Axis", leader: "GER", color: "#45483f" },
  comintern: { name: "The Comintern", leader: "SOV", color: "#a13c33" },
};
const HOUSE_RULES: Record<Personality, Requirements> = {
  aggressive: { army: 2, dues: 0, troops: true, rival: null },
  paranoid: { army: 2, dues: 1, troops: true, rival: null },
  greedy: { army: 1, dues: 2, troops: false, rival: null },
  cautious: { army: 1, dues: 0, troops: false, rival: null },
  idealist: { army: 1, dues: 0, troops: false, rival: null },
};

export function freshRecord(day: number): MemberRecord {
  return { joinedDay: day, strain: 0, history: { army: [], dues: [], troops: [], embargo: [] }, why: { army: "", dues: "", troops: "", embargo: "" }, paid: 0 };
}

export function blocsFromAlignment(countries: Record<string, Country>, day: number): { alliances: Record<string, Alliance>; allianceOrder: string[] } {
  const alliances: Record<string, Alliance> = {};
  const allianceOrder: string[] = [];
  for (const c of Object.values(countries)) {
    if (c.alignment === "none" || !c.alignment || c.controller !== c.id || c.id === "USA") continue;
    const bloc = BLOCS[c.alignment] ?? { name: c.alignment, leader: c.id, color: "#7a6a8a" };
    if (!alliances[c.alignment]) {
      alliances[c.alignment] = { id: c.alignment, name: bloc.name, leader: "", members: [], founded: day, color: bloc.color, requirements: { army: 0, dues: 0, troops: false, rival: null }, records: {}, former: {}, fund: [], log: [] };
      allianceOrder.push(c.alignment);
    }
    alliances[c.alignment].members.push(c.id);
  }
  for (const a of Object.values(alliances)) {
    const wanted = BLOCS[a.id]?.leader;
    a.leader = wanted && a.members.includes(wanted) ? wanted : [...a.members].sort((x, y) => countries[y].gdp - countries[x].gdp)[0];
    a.members = [a.leader, ...a.members.filter((m) => m !== a.leader)];
    for (const m of a.members) if (m !== a.leader) a.records[m] = freshRecord(day);
    a.requirements = { ...HOUSE_RULES[countries[a.leader].leader.personality] };
  }
  return { alliances, allianceOrder };
}
