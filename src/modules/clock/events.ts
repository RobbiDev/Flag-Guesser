// events the clock puts on the bus. other modules listen for these instead of
// doing their own date math.

export const CLOCK_EVENTS = {
  newWeek: "clock/new_week", // every monday
  newMonth: "clock/new_month", // the 1st
  newYear: "clock/new_year", // jan 1
} as const;
