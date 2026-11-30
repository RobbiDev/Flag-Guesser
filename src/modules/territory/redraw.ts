// redrawing the map: rename, move a capital, special zones. merge and split
// come in layer 9 (see MANDATE.md).

import type { ModuleContext } from "../../core";
import { TERRITORY_EVENTS } from "./events";
import type { TerritoryState } from "./state";

export type RedrawRequest =
  | { kind: "rename"; stateId: string; name: string }
  | { kind: "move_capital"; stateId: string; capital: string }
  | { kind: "zone"; stateId: string; zone: "military_district" | "economic_zone" | null };

export function applyRedraw(state: TerritoryState, request: RedrawRequest, ctx: ModuleContext): TerritoryState {
  const target = state.states[request.stateId];
  if (!target) return state;
  switch (request.kind) {
    case "rename":
      if (!request.name.trim()) return state;
      target.name = request.name.trim().slice(0, 40);
      break;
    case "move_capital":
      if (!request.capital.trim()) return state;
      target.capital = request.capital.trim().slice(0, 40);
      break;
    case "zone":
      if (request.zone) target.zone = request.zone;
      else delete target.zone;
      break;
  }
  ctx.emit({ type: TERRITORY_EVENTS.bordersChanged, payload: { kind: request.kind, states: [request.stateId] } });
  return state;
}
