// orders the clock accepts. speed and pause are ui-only (they don't change the
// game), so the only real order is switching between historical and dynamic mode.

import type { ModuleContext, Order } from "../../core";
import type { ClockState, GameMode } from "./state";

export type ClockOrder = { type: "clock/set_mode"; mode: GameMode };

export function handleClockOrder(state: ClockState, order: Order, _ctx: ModuleContext): ClockState {
  const clockOrder = order as ClockOrder;
  switch (clockOrder.type) {
    case "clock/set_mode":
      if (clockOrder.mode === "historical" || clockOrder.mode === "dynamic") state.mode = clockOrder.mode;
      return state;
    default:
      return state;
  }
}
