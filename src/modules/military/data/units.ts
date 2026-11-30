// unit types. numbers are game balance. cost and upkeep in millions of dollars.

export type UnitType = "infantry" | "armor" | "artillery" | "fighters" | "bombers" | "destroyers" | "battleships" | "carriers";
export type Domain = "land" | "air" | "sea";

export interface UnitInfo {
  type: UnitType;
  label: string;
  domain: Domain;
  attack: number;
  defense: number;
  cost: number; // to build
  days: number; // to build at normal speed
  upkeep: number; // per year
  men: number; // soldiers or sailors
  baseKind: "army" | "air" | "naval";
  requiresTech?: string;
}

export const UNITS: Record<UnitType, UnitInfo> = {
  infantry: { type: "infantry", label: "Infantry division", domain: "land", attack: 1, defense: 1.3, cost: 15, days: 90, upkeep: 5, men: 15000, baseKind: "army" },
  armor: { type: "armor", label: "Armored division", domain: "land", attack: 2.6, defense: 1.4, cost: 45, days: 160, upkeep: 9, men: 11000, baseKind: "army" },
  artillery: { type: "artillery", label: "Artillery brigade", domain: "land", attack: 1.7, defense: 1.5, cost: 20, days: 100, upkeep: 5, men: 8000, baseKind: "army" },
  fighters: { type: "fighters", label: "Fighter group", domain: "air", attack: 0.6, defense: 1.2, cost: 25, days: 120, upkeep: 6, men: 3000, baseKind: "air" },
  bombers: { type: "bombers", label: "Bomber group", domain: "air", attack: 1.6, defense: 0.4, cost: 40, days: 150, upkeep: 8, men: 4000, baseKind: "air" },
  destroyers: { type: "destroyers", label: "Destroyer squadron", domain: "sea", attack: 1, defense: 1, cost: 30, days: 240, upkeep: 6, men: 3000, baseKind: "naval" },
  battleships: { type: "battleships", label: "Battleship", domain: "sea", attack: 3, defense: 3, cost: 200, days: 900, upkeep: 20, men: 2000, baseKind: "naval" },
  carriers: { type: "carriers", label: "Aircraft carrier", domain: "sea", attack: 4, defense: 2, cost: 180, days: 800, upkeep: 18, men: 3000, baseKind: "naval", requiresTech: "carrier_doctrine" },
};

export const UNIT_TYPES = Object.keys(UNITS) as UnitType[];

export const GENERAL_TRAITS: Record<string, { label: string; attack: number; defense: number; supply: number; morale: number }> = {
  aggressive: { label: "Aggressive", attack: 0.15, defense: -0.05, supply: 0, morale: 0 },
  cautious: { label: "Cautious", attack: -0.05, defense: 0.15, supply: 0, morale: 0 },
  logistician: { label: "Logistician", attack: 0, defense: 0, supply: 0.2, morale: 0 },
  "armor pioneer": { label: "Armor pioneer", attack: 0.12, defense: 0, supply: 0, morale: 0 },
  "beloved by troops": { label: "Beloved by troops", attack: 0.05, defense: 0.05, supply: 0, morale: 0.15 },
  "glory hound": { label: "Glory hound", attack: 0.1, defense: -0.1, supply: 0, morale: 0.05 },
  "defensive genius": { label: "Defensive genius", attack: 0, defense: 0.25, supply: 0, morale: 0 },
  "air-minded": { label: "Air-minded", attack: 0.08, defense: 0.04, supply: 0, morale: 0 },
};

export const TERRAIN: Record<string, { label: string; defense: number; supply: number }> = {
  plains: { label: "Plains", defense: 1, supply: 1 },
  forest: { label: "Forest", defense: 1.2, supply: 0.9 },
  mountains: { label: "Mountains", defense: 1.6, supply: 0.75 },
  desert: { label: "Desert", defense: 1.1, supply: 0.7 },
  jungle: { label: "Jungle", defense: 1.4, supply: 0.65 },
  islands: { label: "Islands", defense: 1.3, supply: 0.6 },
};

export const STANCES = {
  defend: { label: "Defend", attack: 0, losses: 0.4, entrench: 0.01 },
  hold: { label: "Hold", attack: 0.3, losses: 0.6, entrench: 0.005 },
  push: { label: "Push", attack: 1, losses: 1, entrench: 0 },
  all_out: { label: "All-out", attack: 1.6, losses: 1.8, entrench: 0 },
} as const;

export type Stance = keyof typeof STANCES;
