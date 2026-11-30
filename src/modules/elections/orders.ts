import type { ModuleContext, Order } from "../../core";
import { executiveApi } from "../executive";
import type { ElectionsState } from "./state";

export type ElectionsOrder = { type: "elections/campaign"; stateId: string };

export const CAMPAIGN_COST = 3;

export function handleElectionsOrder(state: ElectionsState, order: Order, ctx: ModuleContext): ElectionsState {
  const o = order as ElectionsOrder;
  if (o.type !== "elections/campaign") return state;
  if (state.campaignStops[o.stateId] !== undefined) return state;
  if (!executiveApi.canAfford(ctx.game, CAMPAIGN_COST)) return state;
  state.campaignStops[o.stateId] = ctx.game.meta.day;
  ctx.emit({ type: "executive/spend_capital", payload: { amount: CAMPAIGN_COST, label: `Campaign stop in ${o.stateId}` } });
  ctx.emit({ type: "population/set_source", payload: { key: `campaign:${o.stateId}`, target: "approval", stateId: o.stateId, value: 3, label: "The president came to town", days: 60 } });
  return state;
}
