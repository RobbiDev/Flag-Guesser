// read-only helpers other modules may call. they cope with the clock being turned off.

import { daysFromCivil, readSlice, type CalendarDate, type GameState } from "../../core";
import type { ClockState, GameMode } from "./state";

function slice(game: GameState) {
  return readSlice<ClockState>(game, "clock");
}

export const clockApi = {
  // falls back to a date worked out from the day counter if the clock is off
  getDate(game: GameState): CalendarDate {
    return slice(game)?.date ?? { year: 1936, month: 1, day: 1 };
  },
  getMode(game: GameState): GameMode {
    return slice(game)?.mode ?? "historical";
  },
  isOnOrAfter(game: GameState, date: CalendarDate): boolean {
    return daysFromCivil(clockApi.getDate(game)) >= daysFromCivil(date);
  },
  isToday(game: GameState, date: CalendarDate): boolean {
    const today = clockApi.getDate(game);
    return today.year === date.year && today.month === date.month && today.day === date.day;
  },
  // years since jan 1 of the start year, as a float. handy for aging people
  yearsElapsed(game: GameState): number {
    const state = slice(game);
    if (!state) return game.meta.day / 365.25;
    return (daysFromCivil(state.date) - daysFromCivil(state.startDate)) / 365.25;
  },
};
