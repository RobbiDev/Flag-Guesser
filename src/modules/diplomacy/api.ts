import { readSlice, type GameState } from "../../core";
import { ACTIONS, canDo } from "./actions";
import { alliesOf, atWar, hasTreaty, influenceIncome, memoryValue, opinionOfUs, power } from "./model";
import type { DiplomacyState } from "./state";
import { GOALS } from "./trips";
import { MEDIATE_COST } from "./orders";

function slice(game: GameState) {
  return readSlice<DiplomacyState>(game, "diplomacy");
}

export const diplomacyApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getCountries(game: GameState) {
    const s = slice(game);
    return s ? s.order.map((id) => s.countries[id]) : [];
  },
  getCountry: (game: GameState, id: string) => slice(game)?.countries[id],
  getCountryName: (game: GameState, id: string) => slice(game)?.countries[id]?.name ?? id,
  // who runs this country right now (an annexer, or itself)
  getController: (game: GameState, id: string) => slice(game)?.countries[id]?.controller ?? id,
  getRelation: (game: GameState, id: string) => slice(game)?.us[id],
  getOpinionOfUs(game: GameState, id: string): number {
    const rel = slice(game)?.us[id];
    return rel ? opinionOfUs(rel, game.meta.day) : 0;
  },
  getMemory(game: GameState, id: string) {
    const rel = slice(game)?.us[id];
    if (!rel) return [];
    return rel.memory.map((m) => ({ ...m, current: memoryValue(m.value, game.meta.day - m.day) }));
  },
  getAiOpinion: (game: GameState, from: string, to: string) => slice(game)?.aiOpinion[from]?.[to] ?? 0,
  getTension: (game: GameState) => slice(game)?.tension ?? 25,
  getTensionLog: (game: GameState) => slice(game)?.tensionLog ?? [],
  getInfluence: (game: GameState) => slice(game)?.influence ?? 0,
  explainInfluence(game: GameState) {
    const s = slice(game);
    return s ? influenceIncome(game, s) : { value: 0, modifiers: [] };
  },
  getDiplomats: (game: GameState) => ({ total: slice(game)?.diplomats ?? 0, busy: slice(game)?.missions.length ?? 0 }),
  getMissions: (game: GameState) => slice(game)?.missions ?? [],
  getWars: (game: GameState) => slice(game)?.wars ?? [],
  getPastWars: (game: GameState) => slice(game)?.pastWars ?? [],
  getCrises: (game: GameState) => slice(game)?.crises ?? [],
  getTreaties: (game: GameState) => slice(game)?.treaties ?? [],
  getTrips: (game: GameState) => slice(game)?.trips ?? [],
  getAssembly: (game: GameState) => slice(game)?.assembly ?? { name: "League of Nations", members: [] },
  getWorldOpinion: (game: GameState) => slice(game)?.worldOpinion ?? 0,
  isAtWar(game: GameState, id = "USA"): boolean {
    const s = slice(game);
    return s ? atWar(s, id) : false;
  },
  getWarsOf: (game: GameState, id = "USA") => (slice(game)?.wars ?? []).filter((w) => w.attackers.includes(id) || w.defenders.includes(id)),
  hasTreaty(game: GameState, a: string, b: string, kind: string) {
    const s = slice(game);
    return s ? hasTreaty(s, a, b, kind) : false;
  },
  getAllies(game: GameState, id: string) {
    const s = slice(game);
    return s ? alliesOf(s, id) : [];
  },
  getPower(game: GameState, id: string) {
    const c = slice(game)?.countries[id];
    return c ? power(c) : 0;
  },
  canDo(game: GameState, action: string, target: string) {
    const s = slice(game);
    return s ? canDo(s, action, target, game.meta.day) : "diplomacy is off";
  },
  actions: ACTIONS,
  tripGoals: GOALS,
  mediateCost: MEDIATE_COST,
};
