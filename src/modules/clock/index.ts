// the clock module. this is the template every other module copies:
//   state.ts   the slice + initial state
//   orders.ts  orders it accepts
//   tick.ts    the daily update
//   api.ts     read-only functions for other modules
//   events.ts  events it emits
//   data/      content and zod schemas
//   ui/        react panels (imported through ui/index.ts only)

import type { GameModule } from "../../core";
import { clockApi } from "./api";
import { CLOCK_EVENTS } from "./events";
import { handleClockOrder } from "./orders";
import { initClockState, type ClockState } from "./state";
import { tickClock } from "./tick";

export const clockModule: GameModule<ClockState> = {
  id: "clock",
  dependsOn: [],
  initState: initClockState,
  handleOrder: handleClockOrder,
  tick: tickClock,
};

export { clockApi, CLOCK_EVENTS };
export type { ClockState, GameMode } from "./state";
export type { ClockOrder } from "./orders";
