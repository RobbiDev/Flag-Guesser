import type { ModuleContext, Order } from "../../core";
import { canDo, doAction } from "./actions";
import type { DiplomacyState, Trip } from "./state";
import { startTrip } from "./trips";
import { annex, declareWar, joinWar, startCrisis } from "./wars";

export type DiplomacyOrder =
  | { type: "diplomacy/action"; action: string; target: string }
  | { type: "diplomacy/trip"; country: string; goal: Trip["goal"]; envoy: Trip["envoy"] }
  | { type: "diplomacy/mediate"; crisisId: string }
  | { type: "diplomacy/join_war"; warId: string; side: "attackers" | "defenders" }
  | { type: "diplomacy/declare_war"; target: string }
  | { type: "diplomacy/dev_influence"; amount: number }
  | { type: "diplomacy/dev_war"; attacker: string; defender: string }
  | { type: "diplomacy/dev_opinion"; country: string; value: number }
  | { type: "diplomacy/dev_tension"; value: number }
  | { type: "diplomacy/dev_annex"; annexer: string; target: string }
  | { type: "diplomacy/dev_crisis"; aggressor: string; target: string };

export const MEDIATE_COST = 20;

export function handleDiplomacyOrder(state: DiplomacyState, order: Order, ctx: ModuleContext): DiplomacyState {
  const o = order as DiplomacyOrder;
  const day = ctx.game.meta.day;
  switch (o.type) {
    case "diplomacy/action":
      if (!canDo(state, o.action, o.target, day)) doAction(state, o.action, o.target, ctx);
      break;
    case "diplomacy/trip":
      if (["treaty", "trade", "calm", "support"].includes(o.goal) && ["secretary", "vice_president", "president"].includes(o.envoy)) startTrip(state, o.country, o.goal, o.envoy, ctx);
      break;
    case "diplomacy/mediate": {
      const crisis = state.crises.find((c) => c.id === o.crisisId);
      if (!crisis || state.influence < MEDIATE_COST) break;
      state.influence -= MEDIATE_COST;
      crisis.mediated += 25;
      crisis.tension = Math.max(0, crisis.tension - 12);
      ctx.emit({ type: "executive/gain_capital", payload: { amount: 3, label: "Peacemaker" } });
      break;
    }
    case "diplomacy/join_war":
      joinWar(state, o.warId, "USA", o.side, ctx);
      break;
    case "diplomacy/declare_war": {
      const war = declareWar(state, "USA", o.target, "puppet", ctx);
      // democracies need a reason. without one, voters and the world turn on you
      if (war && state.tension < 70 && (state.us[o.target]?.memory.reduce((s, m) => s + m.value, 0) ?? 0) > -40) {
        ctx.emit({ type: "population/set_source", payload: { key: `war:unprovoked:${o.target}`, target: "approval", value: -8, label: "An unprovoked war", days: 365 } });
        state.worldOpinion -= 15;
      }
      break;
    }
    case "diplomacy/dev_influence":
      if (Number.isFinite(o.amount)) state.influence += o.amount;
      break;
    case "diplomacy/dev_war":
      declareWar(state, o.attacker, o.defender, "annex", ctx);
      break;
    case "diplomacy/dev_tension":
      if (Number.isFinite(o.value)) state.tension = Math.max(0, Math.min(100, o.value));
      break;
    case "diplomacy/dev_annex":
      if (state.countries[o.annexer] && state.countries[o.target] && o.annexer !== o.target) annex(state, o.annexer, o.target, ctx);
      break;
    case "diplomacy/dev_crisis":
      if (state.countries[o.aggressor] && state.countries[o.target] && o.aggressor !== o.target) startCrisis(state, o.aggressor, o.target, "Developer demands", ctx);
      break;
    case "diplomacy/dev_opinion": {
      const rel = state.us[o.country];
      if (rel && Number.isFinite(o.value)) rel.memory.push({ label: "Developer menu", value: o.value, day });
      break;
    }
  }
  return state;
}
