// slow population growth. migration and disasters come in through events.

import type { ModuleContext } from "../../core";
import type { TerritoryState } from "./state";

// about 0.7% a year in the late 1930s // verify
const DAILY_GROWTH = 0.007 / 365;

export function tickTerritory(state: TerritoryState, ctx: ModuleContext): TerritoryState {
  // grow once a week to keep saves tidy
  if (ctx.game.meta.day % 7 !== 0) return state;
  for (const id of state.order) {
    const usState = state.states[id];
    usState.population = Math.round(usState.population * (1 + DAILY_GROWTH * 7));
  }
  return state;
}
