// opinions, memory and raw power

import type { GameState, Modifier, ModuleContext } from "../../core";
import { departmentsApi } from "../departments";
import { techApi } from "../tech";
import { ideologyOpinion, type Alliance, type Country, type DiplomacyState, type Relation } from "./state";

// memories fade over two years, but big ones never fully go away
export function memoryValue(value: number, age: number): number {
  const faded = value * Math.pow(0.5, age / 730);
  if (Math.abs(value) >= 15) return Math.abs(faded) < Math.abs(value) / 3 ? value / 3 : faded;
  return faded;
}

export function opinionOfUs(rel: Relation, day: number): number {
  let total = rel.base;
  for (const m of rel.memory) total += memoryValue(m.value, day - m.day);
  return Math.max(-100, Math.min(100, total));
}

export function remember(rel: Relation, label: string, value: number, day: number) {
  rel.memory.push({ label, value: Math.round(value), day });
  // keep it readable: merge the oldest small ones
  if (rel.memory.length > 14) rel.memory.splice(0, rel.memory.length - 14);
}

// how well equipped the average soldier is: industry per soldier
export function quality(country: Country): number {
  if (country.army <= 0) return 0;
  return Math.max(0.15, Math.min(1.5, (country.gdp / country.army) * 20));
}

// how hard a country can fight: soldiers times equipment, backed by industry and order
export function power(country: Country): number {
  return country.army * quality(country) * (0.5 + Math.min(country.gdp, 60) / 30) * (0.5 + country.stability * 0.6);
}

// one memory that is kept up to date instead of piling up (zero takes it away)
export function setMemory(rel: Relation, label: string, value: number, day: number) {
  rel.memory = rel.memory.filter((m) => m.label !== label);
  if (Math.round(value) !== 0) rel.memory.push({ label, value: Math.round(value), day });
}

export function allianceOf(state: DiplomacyState, id: string): Alliance | undefined {
  for (const a of Object.values(state.alliances ?? {})) if (a.members.includes(id)) return a;
  return undefined;
}

export function sameAlliance(state: DiplomacyState, a: string, b: string): boolean {
  const al = allianceOf(state, a);
  return !!al && a !== b && al.members.includes(b);
}

// how two countries get on. we only track opinions of us and of the majors, so the rest goes by ideology
export function opinionBetween(state: DiplomacyState, a: string, b: string, day: number): number {
  if (a === "USA" || b === "USA") {
    const rel = state.us[a === "USA" ? b : a];
    return rel ? opinionOfUs(rel, day) : 0;
  }
  const known = state.aiOpinion[a]?.[b] ?? state.aiOpinion[b]?.[a];
  if (known !== undefined) return Math.max(-100, Math.min(100, known));
  const ca = state.countries[a], cb = state.countries[b];
  return ca && cb ? ideologyOpinion(ca.government, cb.government) + 10 : 0;
}

export function alliesOf(state: DiplomacyState, id: string, kinds = ["defensive_alliance", "guarantee"]): string[] {
  const out = new Set<string>();
  // everyone in the same alliance stands together
  if (kinds.includes("defensive_alliance")) for (const m of allianceOf(state, id)?.members ?? []) if (m !== id) out.add(m);
  for (const t of state.treaties) {
    if (!kinds.includes(t.kind)) continue;
    if (t.a === id) out.add(t.b);
    // a guarantee only works one way: the guarantor (a) protects b
    if (t.b === id && t.kind !== "guarantee") out.add(t.a);
  }
  return [...out];
}

// signed pacts only, no alliance: who has put their name to this country's defense
export function pactAlliesOf(state: DiplomacyState, id: string): string[] {
  return state.treaties.filter((t) => t.kind === "defensive_alliance" && (t.a === id || t.b === id)).map((t) => (t.a === id ? t.b : t.a));
}

// already fighting on the same side somewhere: they won't open a second war against each other
export function fightingAlongside(state: DiplomacyState, a: string, b: string): boolean {
  return state.wars.some((w) => (w.attackers.includes(a) && w.attackers.includes(b)) || (w.defenders.includes(a) && w.defenders.includes(b)));
}

export function guarantorsOf(state: DiplomacyState, id: string): string[] {
  return state.treaties.filter((t) => t.kind === "guarantee" && t.b === id).map((t) => t.a);
}

export function atWar(state: DiplomacyState, id: string): boolean {
  return state.wars.some((w) => w.attackers.includes(id) || w.defenders.includes(id));
}

export function hasTreaty(state: DiplomacyState, a: string, b: string, kind: string): boolean {
  return state.treaties.some((t) => t.kind === kind && ((t.a === a && t.b === b) || (t.a === b && t.b === a)));
}

export function distance(a: Country, b: Country): number {
  const dx = a.centroid[0] - b.centroid[0];
  const dy = a.centroid[1] - b.centroid[1];
  return Math.sqrt(dx * dx + dy * dy);
}

// influence earned each month, and why
export function influenceIncome(game: GameState, state: DiplomacyState): { value: number; modifiers: Modifier[] } {
  const embassies = Object.values(state.us).filter((r) => r.embassy).length;
  const modifiers: Modifier[] = [
    { value: 4, source: "base", label: "A great power" },
    { value: embassies * 0.1, source: "embassies", label: `${embassies} embassies` },
    { value: departmentsApi.getBonus(game, "influence"), source: "departments:state", label: "The State Department" },
    { value: techApi.getBonus(game, "influence"), source: "tech:influence", label: "Research" },
    { value: Math.max(-2, state.worldOpinion / 15), source: "diplomacy:world_opinion", label: "World opinion" },
  ].filter((m) => m.value !== 0);
  return { value: modifiers.reduce((t, m) => t + m.value, 0), modifiers };
}

export function enterWar(state: DiplomacyState, warId: string, country: string, side: "attackers" | "defenders", ctx: ModuleContext) {
  const war = state.wars.find((w) => w.id === warId);
  if (!war || war.attackers.includes(country) || war.defenders.includes(country)) return;
  if (war[side === "attackers" ? "defenders" : "attackers"].some((foe) => fightingAlongside(state, country, foe))) return;
  war[side].push(country);
  ctx.emit({ type: "diplomacy/joined_war", payload: { warId, country, side } });
}
