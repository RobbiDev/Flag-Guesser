// numbers the military runs on: manpower, money, strength, supply

import type { GameState } from "../../core";
import { departmentsApi } from "../departments";
import { diplomacyApi } from "../diplomacy";
import { economyApi } from "../economy";
import { policyApi } from "../policy";
import { territoryApi } from "../territory";
import { techApi } from "../tech";
import { GENERAL_TRAITS, TERRAIN, UNITS } from "./data/units";
import type { Army, Front, MilitaryState, Unit } from "./state";

export function menUnderArms(military: MilitaryState): number {
  return military.units.reduce((sum, u) => sum + UNITS[u.type].men * u.strength, 0);
}

// how many people the draft law lets us put in uniform
export function manpowerCap(game: GameState): number {
  const population = territoryApi.isActive(game) ? territoryApi.getPopulation(game) : 128e6;
  return 420000 + policyApi.sum(game, "conscription") * population * 0.5;
}

export function upkeep(military: MilitaryState): number {
  const units = military.units.reduce((sum, u) => sum + UNITS[u.type].upkeep, 0);
  const bases = military.bases.filter((b) => b.open).length * 3;
  return units + bases;
}

// the 1936 army and navy budgets already pay for this much
export const BASELINE_UPKEEP = 570;

export function productionPerDay(game: GameState): number {
  const arms = economyApi.getNationalProduction(game)?.arms ?? 4;
  const naval = departmentsApi.getBonus(game, "naval_production");
  // build points per day, where a unit needs cost / 10 points
  return (arms * 0.35 + 0.6) * (1 + naval);
}

export function readiness(game: GameState, military: MilitaryState): number {
  const open = military.bases.filter((b) => b.open);
  const base = open.length ? open.reduce((s, b) => s + b.readiness, 0) / open.length : 0.3;
  return Math.min(1, base + departmentsApi.getBonus(game, "readiness") * 0.5 + military.readinessBoost);
}

export function generalOf(military: MilitaryState, army: Army) {
  return military.generals.find((g) => g.id === army.generalId) ?? null;
}

export function generalBonus(military: MilitaryState, army: Army, kind: "attack" | "defense" | "supply" | "morale"): number {
  const general = generalOf(military, army);
  if (!general) return -0.1;
  let total = (general.skill - 5) * 0.03 + general.experience * 0.15;
  for (const trait of general.traits) total += GENERAL_TRAITS[trait]?.[kind] ?? 0;
  return total;
}

export function armyUnits(military: MilitaryState, army: Army): Unit[] {
  return army.unitIds.map((id) => military.units.find((u) => u.id === id)).filter((u): u is Unit => !!u);
}

export function landStrength(units: Unit[], kind: "attack" | "defense"): number {
  return units.filter((u) => UNITS[u.type].domain === "land").reduce((s, u) => s + UNITS[u.type][kind] * u.strength * (0.6 + u.experience * 0.6), 0);
}

export function airStrength(units: Unit[]): number {
  return units.filter((u) => UNITS[u.type].domain === "air").reduce((s, u) => s + (UNITS[u.type].attack + UNITS[u.type].defense) * u.strength, 0);
}

export function navalStrength(military: MilitaryState): number {
  return military.units.filter((u) => UNITS[u.type].domain === "sea").reduce((s, u) => s + (UNITS[u.type].attack + UNITS[u.type].defense) * 0.5 * u.strength * (0.7 + u.experience * 0.5), 0);
}

// share of the sea we control against this enemy, 0 to 1
export function navalSuperiority(game: GameState, military: MilitaryState, enemy: string): number {
  const ours = navalStrength(military) * (1 + techApi.getBonus(game, "naval"));
  const theirs = (diplomacyApi.getCountry(game, enemy)?.navy ?? 0) * 0.9;
  return ours + theirs > 0 ? ours / (ours + theirs) : 1;
}

export function isOverseas(game: GameState, enemy: string): boolean {
  return !(diplomacyApi.getCountry(game, "USA")?.neighbors ?? []).includes(enemy);
}

export function terrainOf(military: MilitaryState, enemy: string) {
  return TERRAIN[military.terrain[enemy] ?? "plains"] ?? TERRAIN.plains;
}

// supply: from bases over rail at home, or across the ocean if we hold the sea
export function frontSupply(game: GameState, military: MilitaryState, front: Front): number {
  const army = military.armies.find((a) => a.id === front.armyId);
  const terrain = terrainOf(military, front.enemy);
  const logistics = army ? generalBonus(military, army, "supply") : 0;
  let supply: number;
  if (isOverseas(game, front.enemy)) {
    const ports = military.bases.filter((b) => b.open && b.kind === "naval").length;
    supply = 0.25 + navalSuperiority(game, military, front.enemy) * 0.6 + Math.min(ports, 6) * 0.02;
  } else {
    const border = front.enemy === "MEX" ? ["TX", "NM", "AZ", "CA"] : ["WA", "MT", "ND", "MN", "MI", "NY", "VT", "NH", "ME"];
    const rail = border.reduce((s, id) => s + territoryApi.getTransport(game, id), 0) / border.length;
    supply = 0.5 + rail * 0.5;
  }
  // the deeper we push, the longer the lines get
  supply *= terrain.supply * (1 - front.province * 0.04);
  return Math.max(0.1, Math.min(1.2, supply + logistics));
}

// enemy soldiers facing this front, in "division" units
export function enemyGarrison(game: GameState, _military: MilitaryState, front: Front): number {
  const enemy = diplomacyApi.getCountry(game, front.enemy);
  if (!enemy) return 0;
  // they split their army between every front they have
  const fronts = Math.max(1, diplomacyApi.getWarsOf(game, front.enemy).length);
  const quality = Math.max(0.15, Math.min(1.5, (enemy.gdp / Math.max(1, enemy.army)) * 20));
  return ((enemy.army / 15) * quality) / fronts;
}
