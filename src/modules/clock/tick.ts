// move the calendar forward one day and announce weeks, months and years

import { addDays, weekday, type ModuleContext } from "../../core";
import { CLOCK_EVENTS } from "./events";
import type { ClockState } from "./state";

export function tickClock(state: ClockState, ctx: ModuleContext): ClockState {
  state.date = addDays(state.date, 1);
  const { year, month, day } = state.date;
  if (weekday(state.date) === 1) ctx.emit({ type: CLOCK_EVENTS.newWeek, payload: { year, month, day } });
  if (day === 1) ctx.emit({ type: CLOCK_EVENTS.newMonth, payload: { year, month } });
  if (day === 1 && month === 1) ctx.emit({ type: CLOCK_EVENTS.newYear, payload: { year } });
  return state;
}
