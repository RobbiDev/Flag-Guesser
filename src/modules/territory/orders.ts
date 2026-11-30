// orders for the map itself. the big ones (merge, split, move counties) live in
// redraw.ts and need congress in a democracy, so they arrive as bus events too.

import type { ModuleContext, Order } from "../../core";
import type { TerritoryState } from "./state";
import { applyRedraw, type RedrawRequest } from "./redraw";

export type TerritoryOrder = { type: "territory/redraw"; request: RedrawRequest; decree?: boolean };

export function handleTerritoryOrder(state: TerritoryState, order: Order, ctx: ModuleContext): TerritoryState {
  const o = order as TerritoryOrder;
  if (o.type === "territory/redraw") return applyRedraw(state, o.request, ctx);
  return state;
}
