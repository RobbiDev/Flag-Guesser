import { readSlice, type GameState } from "../../core";
import { GENERAL_TRAITS, STANCES, TERRAIN, UNITS, UNIT_TYPES } from "./data/units";
import { airStrength, armyUnits, enemyGarrison, frontSupply, generalOf, landStrength, manpowerCap, menUnderArms, navalStrength, navalSuperiority, productionPerDay, readiness, upkeep } from "./model";
import { DEMANDS, demandsCost, ourScore, PEACE_TERMS, UPGRADES } from "./orders";
import type { MilitaryState } from "./state";

function slice(game: GameState) {
  return readSlice<MilitaryState>(game, "military");
}

export const militaryApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getUnits: (game: GameState) => slice(game)?.units ?? [],
  getBases: (game: GameState) => slice(game)?.bases ?? [],
  getArmies: (game: GameState) => slice(game)?.armies ?? [],
  getGenerals: (game: GameState) => slice(game)?.generals ?? [],
  getFronts: (game: GameState) => slice(game)?.fronts ?? [],
  getQueue: (game: GameState) => slice(game)?.queue ?? [],
  getLog: (game: GameState) => slice(game)?.log ?? [],
  getCasualties: (game: GameState) => slice(game)?.casualties ?? 0,
  getWarWeariness: (game: GameState) => slice(game)?.warWeariness ?? 0,
  getMenUnderArms: (game: GameState) => {
    const m = slice(game);
    return m ? menUnderArms(m) : 0;
  },
  getManpowerCap: (game: GameState) => manpowerCap(game),
  getUpkeep: (game: GameState) => {
    const m = slice(game);
    return m ? upkeep(m) : 0;
  },
  getProductionPerDay: (game: GameState) => productionPerDay(game),
  getReadiness: (game: GameState) => {
    const m = slice(game);
    return m ? readiness(game, m) : 0;
  },
  getNavalStrength: (game: GameState) => {
    const m = slice(game);
    return m ? navalStrength(m) : 0;
  },
  getNavalSuperiority: (game: GameState, enemy: string) => {
    const m = slice(game);
    return m ? navalSuperiority(game, m, enemy) : 0.5;
  },
  armyStrength(game: GameState, armyId: string) {
    const m = slice(game);
    const army = m?.armies.find((a) => a.id === armyId);
    if (!m || !army) return { attack: 0, defense: 0, air: 0, general: null };
    const units = armyUnits(m, army);
    return { attack: landStrength(units, "attack"), defense: landStrength(units, "defense"), air: airStrength(units), general: generalOf(m, army) };
  },
  frontInfo(game: GameState, frontId: string) {
    const m = slice(game);
    const front = m?.fronts.find((f) => f.id === frontId);
    if (!m || !front) return null;
    return { supply: frontSupply(game, m, front), garrison: enemyGarrison(game, m, front) };
  },
  ourScore: (game: GameState, warId: string) => ourScore(game, warId),
  units: UNITS,
  unitTypes: UNIT_TYPES,
  stances: STANCES,
  traits: GENERAL_TRAITS,
  terrain: TERRAIN,
  peaceTerms: PEACE_TERMS,
  demands: DEMANDS,
  demandsCost,
  upgrades: UPGRADES,
};
