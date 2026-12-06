import { readSlice, type GameState } from "../../core";
import { ACTIONS, canDo } from "./actions";
import { ARMY_RATE, COLORS, COSTS, DUES_RATE, JOIN_BAR, LEADER_ACTIONS, LEVEL_NAMES, REQUIREMENT_KINDS, allianceWars, canLead, isActive, joinAnswer, overall, strictness, willingness, type JoinAnswer, type LeaderAction } from "./alliances";
import { allianceOf, alliesOf, atWar, guarantorsOf, hasTreaty, influenceIncome, memoryValue, opinionBetween, opinionOfUs, power } from "./model";
import type { Alliance, DiplomacyState, RequirementKind } from "./state";

// one line of the compliance table: a member, and how it is doing on each thing asked
export interface ComplianceCell { kind: RequirementKind; active: boolean; score: number; history: number[]; trend: -1 | 0 | 1; why: string }
export interface ComplianceRow { id: string; name: string; overall: number; strain: number; willingness: number; joinedDay: number; paid: number; warnedDay?: number; sanctionedDay?: number; cells: ComplianceCell[] }

function complianceRow(s: DiplomacyState, alliance: Alliance, id: string, day: number): ComplianceRow {
  const rec = alliance.records[id];
  const cells = REQUIREMENT_KINDS.map((kind): ComplianceCell => {
    const history = rec.history[kind];
    const now = history[history.length - 1] ?? 1;
    // the trend compares this month with three months back
    const then = history[Math.max(0, history.length - 4)] ?? now;
    return { kind, active: isActive(alliance.requirements, kind), score: now, history, trend: now - then > 0.04 ? 1 : now - then < -0.04 ? -1 : 0, why: rec.why[kind] || "first report due next month" };
  });
  return { id, name: s.countries[id]?.name ?? id, overall: overall(alliance, id), strain: rec.strain, willingness: willingness(s, alliance, id, day), joinedDay: rec.joinedDay, paid: rec.paid, warnedDay: rec.warnedDay, sanctionedDay: rec.sanctionedDay, cells };
}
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
  // ---------- alliances ----------
  getAlliances(game: GameState): Alliance[] {
    const s = slice(game);
    return s?.alliances ? s.allianceOrder.map((id) => s.alliances[id]).filter(Boolean) : [];
  },
  getAlliance: (game: GameState, id: string) => slice(game)?.alliances?.[id],
  getAllianceOf(game: GameState, country = "USA") {
    const s = slice(game);
    return s?.alliances ? allianceOf(s, country) : undefined;
  },
  // how any two countries get on (our own relations when one of them is us)
  getOpinionBetween(game: GameState, a: string, b: string) {
    const s = slice(game);
    return s ? opinionBetween(s, a, b, game.meta.day) : 0;
  },
  // would this country join that alliance today, and why or why not. the same sum the sim uses
  wouldJoin(game: GameState, allianceId: string, country: string): JoinAnswer {
    const s = slice(game);
    const alliance = s?.alliances?.[allianceId];
    return s && alliance ? joinAnswer(s, alliance, country, game.meta.day) : { accept: false, score: 0, need: JOIN_BAR, factors: [], reason: "Not possible." };
  },
  canInvite(game: GameState, country: string): string | null {
    const s = slice(game);
    const alliance = s?.alliances ? allianceOf(s, "USA") : undefined;
    if (!s || !alliance || alliance.leader !== "USA") return "we lead no alliance";
    if (s.influence < COSTS.invite) return `needs ${COSTS.invite} influence`;
    const last = s.us[country]?.lastAction.invite;
    if (last !== undefined && game.meta.day - last < 90) return `asked ${game.meta.day - last} days ago, wait ${90 - (game.meta.day - last)}`;
    return null;
  },
  canAskJoin(game: GameState, allianceId: string): string | null {
    const s = slice(game);
    const alliance = s?.alliances?.[allianceId];
    if (!s || !alliance) return "not possible";
    if (allianceOf(s, "USA")) return "leave our alliance first";
    const last = s.us[alliance.leader]?.lastAction.ask_join;
    if (last !== undefined && game.meta.day - last < 90) return `asked ${game.meta.day - last} days ago`;
    return null;
  },
  getCompliance(game: GameState, allianceId: string): ComplianceRow[] {
    const s = slice(game);
    const alliance = s?.alliances?.[allianceId];
    if (!s || !alliance) return [];
    return alliance.members.filter((m) => alliance.records[m]).map((m) => complianceRow(s, alliance, m, game.meta.day));
  },
  getStrictness(game: GameState, allianceId: string) {
    const alliance = slice(game)?.alliances?.[allianceId];
    return alliance ? strictness(alliance.requirements) : 0;
  },
  getAllianceWars(game: GameState, allianceId: string) {
    const s = slice(game);
    const alliance = s?.alliances?.[allianceId];
    return s && alliance ? allianceWars(s, alliance) : [];
  },
  getAlliancePower(game: GameState, allianceId: string) {
    const s = slice(game);
    const alliance = s?.alliances?.[allianceId];
    return s && alliance ? alliance.members.reduce((t, m) => t + (s.countries[m] ? power(s.countries[m]) : 0), 0) : 0;
  },
  canLead(game: GameState, action: LeaderAction, member: string) {
    const s = slice(game);
    return s?.alliances ? canLead(s, action, member, game.meta.day) : "diplomacy is off";
  },
  getOffers: (game: GameState) => slice(game)?.offers ?? [],
  getPayDues: (game: GameState) => slice(game)?.payDues ?? true,
  // who comes to a country's side if it is attacked: its alliance, its pacts and whoever guarantees it
  getDefenders(game: GameState, id: string): string[] {
    const s = slice(game);
    if (!s) return [];
    return [...new Set([...alliesOf(s, id), ...guarantorsOf(s, id)])].filter((x) => x !== id && s.countries[x]?.controller === x);
  },
  // things in diplomacy waiting on the player: an invitation, or a warning from an alliance we are in
  getBadge(game: GameState): number {
    const s = slice(game);
    if (!s?.alliances) return 0;
    const mine = allianceOf(s, "USA");
    const warned = mine?.records.USA?.warnedDay;
    return s.offers.length + (warned !== undefined && game.meta.day - warned < 60 ? 1 : 0);
  },
  alliance: { armyRate: ARMY_RATE, duesRate: DUES_RATE, levelNames: LEVEL_NAMES, costs: COSTS, colors: COLORS, joinBar: JOIN_BAR, leaderActions: LEADER_ACTIONS, kinds: REQUIREMENT_KINDS },
  actions: ACTIONS,
  tripGoals: GOALS,
  mediateCost: MEDIATE_COST,
};
