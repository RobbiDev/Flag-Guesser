// building units, organizing armies, opening fronts, managing bases, making peace

import type { ModuleContext, Order } from "../../core";
import { charactersApi } from "../characters";
import { diplomacyApi } from "../diplomacy";
import { territoryApi } from "../territory";
import { techApi } from "../tech";
import { STANCES, UNITS, type Stance, type UnitType } from "./data/units";
import { manpowerCap, menUnderArms, readiness } from "./model";
import { pickTraits, unitName, type MilitaryState } from "./state";

export type MilitaryOrder =
  | { type: "military/queue_unit"; unitType: UnitType }
  | { type: "military/cancel_queue"; itemId: string }
  | { type: "military/create_army"; name?: string; unitIds?: string[] }
  | { type: "military/disband_army"; armyId: string }
  | { type: "military/assign_unit"; unitId: string; armyId: string | null }
  | { type: "military/set_general"; armyId: string; generalId: string | null }
  | { type: "military/promote_general" }
  | { type: "military/open_front"; armyId: string; warId: string; enemy: string; stance: Stance }
  | { type: "military/set_stance"; frontId: string; stance: Stance }
  | { type: "military/close_front"; frontId: string }
  | { type: "military/close_base"; baseId: string }
  | { type: "military/reopen_base"; baseId: string }
  | { type: "military/build_base"; kind: "army" | "air" | "naval" | "training"; stateId: string }
  | { type: "military/upgrade_base"; baseId: string; upgrade: string }
  | { type: "military/peace"; warId: string; term?: PeaceTerm; demands?: Demand[] }
  | { type: "military/dev_add_units"; unitType: UnitType; count: number };

export type PeaceTerm = "white_peace" | "reparations" | "puppet" | "annex";
// the peace conference (robby asked, like hoi4): pick what to demand, each costs war score. nothing
// asked = a white peace (giving it all back). annex takes everything, so it goes alone
export type Demand = "annex" | "puppet" | "keep_land" | "reparations" | "resources" | "bases" | "access" | "demilitarize";
export const DEMANDS: Record<Demand, { label: string; cost: number; hint: string }> = {
  annex: { label: "Annex them", cost: 85, hint: "The whole country becomes ours. Nothing else can go with it" },
  puppet: { label: "Make them a puppet", cost: 50, hint: "Our friends run their government. Allied with us, our troops can cross, and they hate it less than annexing" },
  keep_land: { label: "Keep what we hold", cost: 30, hint: "Every county and province we occupy stays ours when the war ends" },
  reparations: { label: "Reparations", cost: 30, hint: "One payment, about 60 times their economy in $M, now" },
  resources: { label: "Resource rights", cost: 25, hint: "A cut of their wealth every week for ten years" },
  bases: { label: "Military bases", cost: 15, hint: "Basing rights: our bases go up by their capital, for good" },
  access: { label: "Free military access", cost: 10, hint: "Our troops march through their land whenever we like" },
  demilitarize: { label: "Demilitarize", cost: 15, hint: "Their army is cut to 40% and kept small for twenty years" },
};
const TERM_DEMANDS: Record<PeaceTerm, Demand[]> = { white_peace: [], reparations: ["reparations"], puppet: ["puppet"], annex: ["annex"] };
export function demandsCost(demands: Demand[]): number {
  return [...new Set(demands)].reduce((t, d) => t + (DEMANDS[d]?.cost ?? 0), 0);
}
// the war score you need for each term
export const PEACE_TERMS: Record<PeaceTerm, { label: string; needs: number }> = {
  white_peace: { label: "White peace", needs: -25 },
  reparations: { label: "Reparations", needs: 40 },
  puppet: { label: "Install a friendly government", needs: 60 },
  annex: { label: "Annex them", needs: 85 },
};
export const UPGRADES: Record<string, { label: string; cost: number; capacity?: number; readiness?: number; security?: number }> = {
  barracks: { label: "Barracks", cost: 8, capacity: 2 },
  runway: { label: "Paved runways", cost: 10, capacity: 2, readiness: 0.05 },
  dry_dock: { label: "Dry dock", cost: 25, capacity: 2 },
  bunkers: { label: "Hardened bunkers", cost: 15, security: 0.2 },
  radar: { label: "Radar station", cost: 20, readiness: 0.1, security: 0.1 },
};

export function ourScore(game: ModuleContext["game"], warId: string): number {
  const war = diplomacyApi.getWars(game).find((w) => w.id === warId);
  if (!war) return 0;
  return war.attackers.includes("USA") ? war.score : -war.score;
}

export function handleMilitaryOrder(military: MilitaryState, order: Order, ctx: ModuleContext): MilitaryState {
  const o = order as MilitaryOrder;
  const game = ctx.game;
  const day = game.meta.day;
  switch (o.type) {
    case "military/queue_unit": {
      const info = UNITS[o.unitType];
      if (!info) break;
      if (info.requiresTech && !techApi.isUnlocked(game, o.unitType)) break;
      const queuedMen = military.queue.reduce((s, q) => s + UNITS[q.type].men, 0);
      if (menUnderArms(military) + queuedMen + info.men > manpowerCap(game)) {
        ctx.emit({ type: "military/order_refused", payload: { reason: "Not enough men. The draft law caps the size of the armed forces." } });
        break;
      }
      if (military.queue.length >= 30) break;
      military.queue.push({ id: `q_${military.nextId++}`, type: o.unitType, progress: 0, baseId: null });
      break;
    }
    case "military/cancel_queue":
      military.queue = military.queue.filter((q) => q.id !== o.itemId);
      break;
    case "military/create_army": {
      const n = military.armies.length + 1;
      const army = { id: `army_${military.nextId++}`, name: o.name?.trim().slice(0, 30) || `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"} Army`, generalId: null, unitIds: [] as string[] };
      military.armies.push(army);
      // formed from units picked on the map: they leave whatever army they were in
      for (const unit of military.units) {
        if (!(o.unitIds ?? []).includes(unit.id)) continue;
        for (const other of military.armies) other.unitIds = other.unitIds.filter((id) => id !== unit.id);
        unit.armyId = army.id;
        army.unitIds.push(unit.id);
      }
      break;
    }
    case "military/disband_army": {
      const army = military.armies.find((a) => a.id === o.armyId);
      if (!army) break;
      for (const unit of military.units) if (unit.armyId === army.id) unit.armyId = null;
      military.fronts = military.fronts.filter((f) => f.armyId !== army.id);
      military.armies = military.armies.filter((a) => a.id !== army.id);
      break;
    }
    case "military/assign_unit": {
      const unit = military.units.find((u) => u.id === o.unitId);
      if (!unit) break;
      for (const army of military.armies) army.unitIds = army.unitIds.filter((id) => id !== unit.id);
      const army = military.armies.find((a) => a.id === o.armyId);
      unit.armyId = army ? army.id : null;
      if (army) army.unitIds.push(unit.id);
      break;
    }
    case "military/set_general": {
      const army = military.armies.find((a) => a.id === o.armyId);
      if (!army) break;
      // one army per general
      for (const other of military.armies) if (other.generalId === o.generalId) other.generalId = null;
      army.generalId = military.generals.some((g) => g.id === o.generalId) ? o.generalId : null;
      break;
    }
    case "military/promote_general":
      military.generals.push({ ...charactersApi.generate(ctx.rng, `gen_${military.nextId++}`, { ageMin: 45, ageMax: 60 }), traits: pickTraits(ctx.rng), experience: 0.05 });
      break;
    case "military/open_front": {
      const army = military.armies.find((a) => a.id === o.armyId);
      const war = diplomacyApi.getWarsOf(game, "USA").find((w) => w.id === o.warId);
      if (!army || !war || !army.unitIds.length || !STANCES[o.stance]) break;
      const enemies = war.attackers.includes("USA") ? war.defenders : war.attackers;
      if (!enemies.includes(o.enemy)) break;
      military.fronts = military.fronts.filter((f) => f.armyId !== army.id);
      const enemy = diplomacyApi.getCountry(game, o.enemy);
      const depth = enemy?.major ? 8 : (enemy?.gdp ?? 1) > 1.5 ? 6 : 4;
      // getting there takes time, less with ready troops
      const travel = Math.round(35 * (1 - readiness(game, military))) + 5;
      military.fronts.push({ id: `front_${military.nextId++}`, armyId: army.id, warId: war.id, enemy: o.enemy, stance: o.stance, province: 0, depth, progress: 0, entrenchment: 0.25, arriveDay: day + travel });
      for (const unit of military.units) if (unit.armyId === army.id) unit.baseId = null;
      break;
    }
    case "military/set_stance": {
      const front = military.fronts.find((f) => f.id === o.frontId);
      if (front && STANCES[o.stance]) front.stance = o.stance;
      break;
    }
    case "military/close_front":
      military.fronts = military.fronts.filter((f) => f.id !== o.frontId);
      break;
    case "military/close_base": {
      const base = military.bases.find((b) => b.id === o.baseId);
      if (!base || !base.open) break;
      base.open = false;
      for (const unit of military.units) if (unit.baseId === base.id) unit.baseId = null;
      // the state takes it personally
      ctx.emit({ type: "congress/adjust_loyalty", payload: { stateId: base.stateId, value: -0.12, reason: `Closing ${base.name}` } });
      ctx.emit({ type: "population/set_source", payload: { key: `base_closed:${base.id}`, target: "approval", stateId: base.stateId, value: -6, label: `${base.name} closed`, days: 540 } });
      ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", stateId: base.stateId, value: 0.006, days: 365, source: `base:${base.id}`, label: `${base.name} closed` } });
      break;
    }
    case "military/reopen_base": {
      const base = military.bases.find((b) => b.id === o.baseId);
      if (!base || base.open) break;
      base.open = true;
      base.readiness = 0.3;
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -10, label: `Reopening ${base.name}` } });
      ctx.emit({ type: "population/set_source", payload: { key: `base_closed:${base.id}`, target: "approval", value: 0, label: "" } });
      break;
    }
    case "military/build_base": {
      const usState = territoryApi.getState(game, o.stateId);
      if (!usState || !["army", "air", "naval", "training"].includes(o.kind)) break;
      const names = { army: "Camp", air: "Field", naval: "Naval Station", training: "Training Center" };
      const name = o.kind === "army" ? `Camp ${charactersApi.name(ctx.rng).split(" ").pop()}` : `${usState.capital} ${names[o.kind]}`;
      military.bases.push({
        id: `base_${military.nextId++}`, name, kind: o.kind, stateId: o.stateId,
        lon: usState.centroid[0] + ctx.rng.normal(0, 0.6), lat: usState.centroid[1] + ctx.rng.normal(0, 0.4),
        capacity: 3, readiness: 0.3, morale: 0.6, security: 0.5,
        commander: charactersApi.generate(ctx.rng, `cmdr_${military.nextId++}`, { ageMin: 45, ageMax: 60 }), open: true, upgrades: [],
      });
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -25, label: `Building ${name}` } });
      ctx.emit({ type: "congress/adjust_loyalty", payload: { stateId: o.stateId, value: 0.06, reason: `A new base in their state` } });
      ctx.emit({ type: "population/set_source", payload: { key: `base_built:${o.stateId}:${day}`, target: "approval", stateId: o.stateId, value: 3, label: "New military base", days: 365 } });
      ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", stateId: o.stateId, value: -0.004, days: 730, source: `base_built:${o.stateId}`, label: "New military base" } });
      break;
    }
    case "military/upgrade_base": {
      const base = military.bases.find((b) => b.id === o.baseId);
      const upgrade = UPGRADES[o.upgrade];
      if (!base || !upgrade || base.upgrades.includes(o.upgrade)) break;
      base.upgrades.push(o.upgrade);
      base.capacity += upgrade.capacity ?? 0;
      base.readiness = Math.min(1, base.readiness + (upgrade.readiness ?? 0));
      base.security = Math.min(1, base.security + (upgrade.security ?? 0));
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -upgrade.cost, label: `${upgrade.label} at ${base.name}` } });
      break;
    }
    case "military/peace": {
      const war = diplomacyApi.getWarsOf(game, "USA").find((w) => w.id === o.warId);
      if (!war) break;
      let demands = [...new Set(o.demands ?? (o.term ? TERM_DEMANDS[o.term] : undefined) ?? [])].filter((d) => DEMANDS[d]);
      if (!o.demands && o.term && !TERM_DEMANDS[o.term]) break;
      if (demands.includes("annex")) demands = ["annex"];
      const score = ourScore(game, war.id);
      const needs = demands.length ? demandsCost(demands) : -25;
      if (score < needs) {
        ctx.emit({ type: "military/peace_refused", payload: { warId: war.id, term: o.term ?? demands.join(",") } });
        break;
      }
      signPeace(military, ctx, war, demands, score);
      break;
    }
    case "military/dev_add_units": {
      const info = UNITS[o.unitType];
      if (!info) break;
      for (let i = 0; i < Math.min(20, o.count); i++) {
        const n = military.units.filter((u) => u.type === o.unitType).length + 1;
        military.units.push({ id: `unit_${military.nextId++}`, type: o.unitType, name: unitName(o.unitType, n), strength: 1, experience: 0.2, baseId: null, armyId: null });
      }
      break;
    }
  }
  return military;
}

// the terms take effect and the war ends (the peace order checks the score first; a peace drawn on
// the map is checked by the theater, which then sends the country's terms here as an event).
// `provinces` = how many provinces the map deal took, which counts as winning
export function signPeace(military: MilitaryState, ctx: ModuleContext, war: { id: string; attackers: string[]; target: string }, demands: Demand[], score: number, provinces = 0) {
  const game = ctx.game;
  const enemy = war.attackers.includes("USA") ? war.target : war.attackers[0];
  const impose = (kind: string, years = 0) => ctx.emit({ type: "diplomacy/impose_treaty", payload: { kind, a: "USA", b: enemy, years } });
  for (const d of demands) {
    if (d === "reparations") {
      const gdp = diplomacyApi.getCountry(game, enemy)?.gdp ?? 1;
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: Math.round(gdp * 60), label: "War reparations" } });
    }
    if (d === "puppet") {
      ctx.emit({ type: "diplomacy/set_alignment", payload: { country: enemy, alignment: "allies" } });
      ctx.emit({ type: "diplomacy/adjust_opinion", payload: { country: enemy, value: 30, label: "Our friends run their government now" } });
      impose("puppet");
    }
    if (d === "keep_land") ctx.emit({ type: "theater/cede", payload: { from: enemy, to: "USA" } });
    if (d === "resources") impose("resource_rights", 10);
    if (d === "bases") impose("basing_rights");
    if (d === "access") impose("military_access");
    if (d === "demilitarize") impose("demilitarized", 20);
  }
  // what it costs us with them: the more we take, the longer they remember
  const won = demands.length > 0 || provinces > 0;
  if (!won && score > 0) ctx.emit({ type: "diplomacy/adjust_opinion", payload: { country: enemy, value: 15, label: "Gave back everything we took" } });
  const harsh = demands.filter((d) => d !== "puppet" && d !== "annex").length + Math.ceil(provinces / 3);
  if (harsh) ctx.emit({ type: "diplomacy/adjust_opinion", payload: { country: enemy, value: -6 * harsh, label: "A harsh peace" } });
  ctx.emit({ type: "diplomacy/end_war", payload: { warId: war.id, winner: won ? "USA" : "none", annex: demands.includes("annex"), annexer: "USA" } });
  military.fronts = military.fronts.filter((f) => f.warId !== war.id);
  const what = [...(provinces ? [`${provinces} province${provinces === 1 ? "" : "s"}`] : []), ...demands.map((d) => DEMANDS[d].label)];
  military.log.push({ day: game.meta.day, text: `Peace: ${what.length ? what.join(", ") : "white peace"}` });
}
