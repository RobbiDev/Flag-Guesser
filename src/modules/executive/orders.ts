import type { ModuleContext, Order } from "../../core";
import type { GroupId } from "../policy";
import { POPULATION_EVENTS } from "../population";
import { PARDON_TEMPLATES } from "./data/pardons";
import { EXECUTIVE_EVENTS } from "./events";
import type { ExecutiveState } from "./state";

export type ExecutiveOrder =
  | { type: "executive/set_leader_name"; name: string }
  | { type: "executive/pardon"; requestId: string }
  | { type: "executive/deny_pardon"; requestId: string }
  | { type: "executive/dev_add_capital"; amount: number }
  | { type: "executive/visit"; stateId: string };

// a presidential visit: costs capital, lifts approval in the state for a few months
export const VISIT_COST = 8;
export const VISIT_COOLDOWN = 90;

export function handleExecutiveOrder(state: ExecutiveState, order: Order, ctx: ModuleContext): ExecutiveState {
  const o = order as ExecutiveOrder;
  switch (o.type) {
    case "executive/set_leader_name": {
      const name = String(o.name ?? "").trim().slice(0, 40);
      if (!name) break;
      state.playerLeaderName = name;
      // a custom name means a generated leader, not the real one
      if (name !== state.president.name) {
        state.president.name = name;
        state.president.real = false;
      }
      break;
    }
    case "executive/pardon": {
      const request = state.pardonRequests.find((r) => r.id === o.requestId);
      const template = request && PARDON_TEMPLATES.find((t) => t.id === request.templateId);
      if (!request || !template) break;
      state.pardonRequests = state.pardonRequests.filter((r) => r.id !== request.id);
      state.pardonsGiven += 1;
      const scandal = ctx.rng.chance(template.scandalRisk);
      for (const [group, value] of Object.entries(template.effects)) {
        ctx.emit({ type: POPULATION_EVENTS.adjust, payload: { target: "approval", group: group as GroupId, value: scandal ? value - 3 : value } });
      }
      ctx.emit({ type: EXECUTIVE_EVENTS.pardonGranted, payload: { templateId: template.id, stateId: request.stateId, scandal } });
      break;
    }
    case "executive/deny_pardon":
      state.pardonRequests = state.pardonRequests.filter((r) => r.id !== o.requestId);
      break;
    case "executive/visit": {
      const visits = (state.visits ??= {});
      const last = visits[o.stateId];
      if (state.capital < VISIT_COST || (last !== undefined && ctx.game.meta.day - last < VISIT_COOLDOWN)) break;
      visits[o.stateId] = ctx.game.meta.day;
      ctx.emit({ type: EXECUTIVE_EVENTS.spendCapital, payload: { amount: VISIT_COST, label: `Presidential visit to ${o.stateId}` } });
      ctx.emit({ type: "population/set_source", payload: { key: `visit:${o.stateId}`, target: "approval", stateId: o.stateId, value: 4, label: "The President came to see us", days: 120 } });
      ctx.emit({ type: EXECUTIVE_EVENTS.visited, payload: { stateId: o.stateId } });
      break;
    }
    case "executive/dev_add_capital":
      if (Number.isFinite(o.amount)) state.capital += o.amount;
      break;
  }
  return state;
}
