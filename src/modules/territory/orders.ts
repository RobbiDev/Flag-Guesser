// orders for the map itself. the big ones (merge, split, move counties) live in
// redraw.ts and need congress in a democracy, so they arrive as bus events too.

import type { ModuleContext, Order } from "../../core";
import type { TerritoryState } from "./state";
import { isActive } from "../../core";
import { populationApi } from "../population";
import { applyRedraw, redrawValid, type RedrawRequest } from "./redraw";

export type TerritoryOrder =
  | { type: "territory/redraw"; request: RedrawRequest }
  | { type: "territory/propose"; request: RedrawRequest };

const SMALL = new Set(["rename", "move_capital", "zone"]);

export function handleTerritoryOrder(state: TerritoryState, order: Order, ctx: ModuleContext): TerritoryState {
  const o = order as TerritoryOrder;
  // small changes the president can just do; this is also what decrees and the dev menu use
  if (o.type === "territory/redraw") return applyRedraw(state, o.request, ctx);
  if (o.type === "territory/propose") {
    if (!redrawValid(state, o.request)) return state;
    if (SMALL.has(o.request.kind) || !isActive(ctx.game, "congress")) return applyRedraw(state, o.request, ctx);
    // in a democracy, the states involved have to agree, and then congress
    const involved = [o.request.stateId, "other" in o.request ? o.request.other : null].filter((x): x is string => !!x);
    const unwilling = involved.filter((id) => populationApi.getStateMood(ctx.game, id) < 48);
    if (unwilling.length) {
      ctx.emit({ type: "territory/states_refuse", payload: { states: unwilling.join(", "), names: unwilling.map((id) => state.states[id]?.name ?? id).join(" and "), kind: o.request.kind } });
      return state;
    }
    const names = involved.map((id) => state.states[id]?.name ?? id).join(" and ");
    ctx.emit({
      type: "congress/request_appropriation",
      payload: { title: `${o.request.kind === "merge" ? "Union of" : o.request.kind === "split" ? "Division of" : "Boundary change for"} ${names}`, amount: 0, axis: 0, controversy: 0.7, onEnact: [{ type: "territory/apply_redraw", payload: { request: o.request } }] },
    });
  }
  return state;
}
