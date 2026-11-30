// territory: the us states as places. borders, seats, people count, infrastructure.

import type { BusEvent, GameModule } from "../../core";
import { clamp } from "../../core";
import { territoryApi } from "./api";
import { TERRITORY_EVENTS } from "./events";
import { handleTerritoryOrder } from "./orders";
import { initTerritoryState, type TerritoryState } from "./state";
import { tickTerritory } from "./tick";

function onTerritoryEvent(state: TerritoryState, event: BusEvent): TerritoryState {
  const payload = event.payload ?? {};
  if (event.type === TERRITORY_EVENTS.improveInfrastructure) {
    const target = state.states[payload.stateId as string];
    if (!target) return state;
    for (const key of ["roads", "rail", "power"] as const) {
      const delta = Number(payload[key] ?? 0);
      if (delta) target.infrastructure[key] = Math.round(clamp(target.infrastructure[key] + delta, 0, 1) * 1000) / 1000;
    }
  }
  if (event.type === TERRITORY_EVENTS.populationShift) {
    const target = state.states[payload.stateId as string];
    if (target) target.population = Math.max(1000, Math.round(target.population + Number(payload.people ?? 0)));
  }
  return state;
}

export const territoryModule: GameModule<TerritoryState> = {
  id: "territory",
  dependsOn: [],
  initState: initTerritoryState,
  handleOrder: handleTerritoryOrder,
  tick: tickTerritory,
  onEvent: onTerritoryEvent,
};

export { territoryApi, TERRITORY_EVENTS };
export type { TerritoryState, UsState, Infrastructure } from "./state";
export type { RedrawRequest } from "./redraw";
