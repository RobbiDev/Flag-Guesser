// the clock's slice of the game: today's date and the game mode

import type { CalendarDate, InitContext } from "../../core";
import { clockScenarioSchema } from "./data/schema";

export type GameMode = "historical" | "dynamic";

export interface ClockState {
  startDate: CalendarDate;
  date: CalendarDate;
  mode: GameMode;
}

export function initClockState({ scenario }: InitContext): ClockState {
  const data = clockScenarioSchema.parse(scenario.data.clock ?? {});
  return {
    startDate: { ...scenario.startDate },
    date: { ...scenario.startDate },
    mode: data.mode,
  };
}
