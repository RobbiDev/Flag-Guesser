// what the us can do to another country. each action has a cost, a check
// and an effect. the ui reads this list to draw buttons.

import type { ModuleContext } from "../../core";
import { policyApi } from "../policy";
import { atWar, hasTreaty, opinionOfUs, remember } from "./model";
import type { DiplomacyState, TreatyKind } from "./state";

export interface ActionInfo {
  id: string;
  label: string;
  influence: number;
  money?: number; // millions, spent
  needsEmbassy?: boolean;
  minOpinion?: number;
  cooldown: number; // days before you can do it again to the same country
  description: string;
}

export const ACTIONS: ActionInfo[] = [
  { id: "open_embassy", label: "Open embassy", influence: 8, cooldown: 30, description: "Most actions need one." },
  { id: "close_embassy", label: "Close embassy", influence: 0, cooldown: 60, needsEmbassy: true, description: "A loud snub." },
  { id: "improve_relations", label: "Improve relations", influence: 4, needsEmbassy: true, cooldown: 30, description: "Send a diplomat for months of dinners. Uses a diplomat." },
  { id: "insult", label: "Insult", influence: 0, cooldown: 30, description: "Cheap, satisfying, remembered." },
  { id: "recall_ambassador", label: "Recall ambassador", influence: 2, needsEmbassy: true, cooldown: 60, description: "A formal protest." },
  { id: "trade_agreement", label: "Trade agreement", influence: 15, needsEmbassy: true, minOpinion: 0, cooldown: 180, description: "Lower tariffs both ways. Both economies grow." },
  { id: "non_aggression", label: "Non-aggression pact", influence: 18, needsEmbassy: true, minOpinion: -20, cooldown: 365, description: "Both promise not to attack, for ten years." },
  { id: "defensive_alliance", label: "Defense pact", influence: 40, needsEmbassy: true, minOpinion: 40, cooldown: 365, description: "A two-country promise to fight if either is attacked. Needs two thirds of the Senate." },
  { id: "military_access", label: "Military access", influence: 20, needsEmbassy: true, minOpinion: 20, cooldown: 365, description: "Move troops through their land." },
  { id: "guarantee", label: "Guarantee independence", influence: 25, minOpinion: -10, cooldown: 365, description: "If they're attacked, you're expected to fight." },
  { id: "arms_deal", label: "Sell arms", influence: 6, minOpinion: 10, cooldown: 90, description: "Money for us, guns for them. The Neutrality Act may say no." },
  { id: "loan", label: "Loan $100M", influence: 5, money: 100, minOpinion: -10, cooldown: 180, description: "Leverage and goodwill. They might not pay it back." },
  { id: "aid", label: "Send $50M aid", influence: 3, money: 50, cooldown: 120, description: "Buys goodwill and props up their government." },
  { id: "sanctions", label: "Sanctions", influence: 10, cooldown: 60, description: "Hurts them, hurts us a little. Works better if others join." },
  { id: "embargo", label: "Full embargo", influence: 20, cooldown: 90, description: "Cut them off completely." },
  { id: "lift_sanctions", label: "Lift sanctions", influence: 2, cooldown: 30, description: "Back to normal trade." },
  { id: "demand", label: "Make a demand", influence: 15, cooldown: 180, description: "Needs leverage. If they refuse, they'll hate you for it." },
];

export const ACTIONS_BY_ID: Record<string, ActionInfo> = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

export function canDo(state: DiplomacyState, actionId: string, target: string, day: number): string | null {
  const info = ACTIONS_BY_ID[actionId];
  const rel = state.us[target];
  if (!info || !rel) return "not possible";
  if (state.countries[target].controller !== target) return "that country isn't independent";
  if (state.influence < info.influence) return `needs ${info.influence} influence`;
  if (info.needsEmbassy && !rel.embassy) return "needs an embassy";
  if (actionId === "open_embassy" && rel.embassy) return "already have one";
  if (info.minOpinion !== undefined && opinionOfUs(rel, day) < info.minOpinion) return `they need to like us more (${info.minOpinion}+)`;
  const last = rel.lastAction[actionId];
  if (last !== undefined && day - last < info.cooldown) return `wait ${info.cooldown - (day - last)} days`;
  if (actionId === "improve_relations" && state.missions.length >= state.diplomats) return "all diplomats are busy";
  if (actionId === "improve_relations" && state.missions.some((m) => m.country === target)) return "a diplomat is already there";
  if (["trade_agreement", "non_aggression", "defensive_alliance", "military_access", "guarantee"].includes(actionId) && hasTreaty(state, "USA", target, actionId)) return "already signed";
  if (actionId === "lift_sanctions" && rel.sanctions === 0) return "no sanctions in place";
  if (actionId === "demand" && rel.leverage < 25) return "not enough leverage";
  return null;
}

function addTreaty(state: DiplomacyState, kind: TreatyKind, target: string, day: number, ctx: ModuleContext) {
  state.treaties.push({ id: `treaty_${state.nextId++}`, kind, a: "USA", b: target, startDay: day, ...(kind === "non_aggression" ? { endDay: day + 3650 } : {}) });
  ctx.emit({ type: "diplomacy/treaty_signed", payload: { kind, country: target, countryName: state.countries[target].name, label: ACTIONS_BY_ID[kind]?.label ?? kind } });
}

export function doAction(state: DiplomacyState, actionId: string, target: string, ctx: ModuleContext): void {
  const day = ctx.game.meta.day;
  const info = ACTIONS_BY_ID[actionId];
  const rel = state.us[target];
  const country = state.countries[target];
  state.influence = Math.round((state.influence - info.influence) * 10) / 10;
  rel.lastAction[actionId] = day;
  if (info.money) ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -info.money, label: `${info.label}: ${country.name}` } });
  const opinion = opinionOfUs(rel, day);

  switch (actionId) {
    case "open_embassy":
      rel.embassy = true;
      remember(rel, "Opened an embassy", 5, day);
      break;
    case "close_embassy":
      rel.embassy = false;
      remember(rel, "Closed our embassy", -12, day);
      state.missions = state.missions.filter((m) => m.country !== target);
      break;
    case "improve_relations":
      state.missions.push({ country: target, startDay: day });
      break;
    case "insult":
      remember(rel, "Insulted them publicly", -15, day);
      rel.trust = Math.max(0, rel.trust - 3);
      adjustTension(state, 1, `We insulted ${country.name}`, day);
      break;
    case "recall_ambassador":
      remember(rel, "Recalled our ambassador", -10, day);
      rel.trust = Math.max(0, rel.trust - 5);
      break;
    case "trade_agreement":
      if (ctx.rng.chance(0.55 + opinion / 200)) {
        addTreaty(state, "trade_agreement", target, day, ctx);
        remember(rel, "Signed a trade deal", 6, day);
        ctx.emit({ type: "economy/temp_modifier", payload: { target: "growth", value: Math.min(0.004, country.gdp / 4000), days: 3650, source: `trade:${target}`, label: `Trade deal with ${country.name}` } });
      } else {
        remember(rel, "Trade talks failed", -2, day);
      }
      break;
    case "non_aggression":
      addTreaty(state, "non_aggression", target, day, ctx);
      remember(rel, "Signed a non-aggression pact", 5, day);
      break;
    case "defensive_alliance":
      // a real treaty: two thirds of the senate
      ctx.emit({ type: "congress/request_confirmation", payload: { kind: "treaty", treaty: "defensive_alliance", country: target, candidateId: `alliance_${target}`, name: `Alliance with ${country.name}`, title: "Treaty", ideology: -0.4, supermajority: true } });
      ctx.emit({ type: "population/set_source", payload: { key: `alliance:${target}`, target: "approval", group: "youth", value: -4, label: "Entangling alliances", days: 365 } });
      break;
    case "military_access":
      addTreaty(state, "military_access", target, day, ctx);
      break;
    case "guarantee":
      addTreaty(state, "guarantee", target, day, ctx);
      remember(rel, "We guaranteed their independence", 15, day);
      adjustTension(state, 2, `We guaranteed ${country.name}`, day);
      ctx.emit({ type: "population/set_source", payload: { key: `guarantee:${target}`, target: "approval", group: "veterans", value: -2, label: "Promises to fight abroad", days: 365 } });
      break;
    case "arms_deal": {
      const neutrality = policyApi.getLevelId(ctx.game, "neutrality");
      if (atWar(state, target) && (neutrality === "arms_embargo" || neutrality === "strict")) {
        state.influence += info.influence;
        rel.lastAction[actionId] = day - info.cooldown;
        ctx.emit({ type: "diplomacy/action_blocked", payload: { reason: "The Neutrality Act bans arms sales to countries at war." } });
        return;
      }
      const amount = Math.round(20 + country.gdp * 4);
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount, label: `Arms sale to ${country.name}` } });
      ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", value: -0.002, days: 180, source: `arms:${target}`, label: `Arms orders from ${country.name}` } });
      country.army = Math.round(country.army * 1.04);
      remember(rel, "Sold them arms", 8, day);
      break;
    }
    case "loan":
      rel.leverage = Math.min(100, rel.leverage + 15);
      remember(rel, "Lent them money", 6, day);
      break;
    case "aid":
      remember(rel, "Sent aid", 10, day);
      country.stability = Math.min(1, country.stability + 0.05);
      break;
    case "sanctions":
    case "embargo": {
      const level = actionId === "embargo" ? 2 : 1;
      rel.sanctions = level as 1 | 2;
      remember(rel, actionId === "embargo" ? "Embargoed them" : "Sanctioned them", level === 2 ? -35 : -20, day);
      rel.trust = Math.max(0, rel.trust - 5);
      // how much it hurts depends on how much they need us
      const bite = (rel.leverage / 100) * (level === 2 ? 0.08 : 0.04);
      country.gdp = Math.round(country.gdp * (1 - bite) * 100) / 100;
      country.stability = Math.max(0, country.stability - bite);
      ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", value: level * 0.0008, days: 365, source: `sanctions:${target}`, label: `Lost trade with ${country.name}` } });
      adjustTension(state, level * 2, `Sanctions on ${country.name}`, day);
      break;
    }
    case "lift_sanctions":
      rel.sanctions = 0;
      remember(rel, "Lifted sanctions", 8, day);
      break;
    case "demand": {
      const complies = ctx.rng.chance(Math.max(0.05, rel.leverage / 100 - 0.1 + opinion / 300));
      if (complies) {
        remember(rel, "Bowed to our demands", -8, day);
        ctx.emit({ type: "executive/gain_capital", payload: { amount: 6, label: `${country.name} backed down` } });
        ctx.emit({ type: "diplomacy/demand_result", payload: { country: target, countryName: country.name, complied: true } });
      } else {
        remember(rel, "Made demands of them", -15, day);
        adjustTension(state, 4, `${country.name} refused our demands`, day);
        ctx.emit({ type: "diplomacy/demand_result", payload: { country: target, countryName: country.name, complied: false } });
      }
      break;
    }
  }
}

export function adjustTension(state: DiplomacyState, value: number, label: string, day: number) {
  state.tension = Math.max(0, Math.min(100, Math.round((state.tension + value) * 10) / 10));
  state.tensionLog.push({ day, value: Math.round(value * 10) / 10, label });
  if (state.tensionLog.length > 30) state.tensionLog.shift();
}
