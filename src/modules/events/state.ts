// events waiting for you, events that already happened, and cooldowns

import type { Cause } from "../../core";

export interface EventInstance {
  id: string;
  eventId: string;
  day: number;
  stateId?: string;
  vars: Record<string, string>;
  causes: Cause[];
  resolved?: string; // option id
  resolvedDay?: number;
  // scenes
  beat?: string;
  score?: number;
  transcript?: Array<{ speaker: string; line: string }>;
  outcome?: string;
}

export interface EventsState {
  pending: EventInstance[];
  history: EventInstance[];
  queued: Array<{ eventId: string; day: number; stateId?: string; vars: Record<string, string>; causes: Cause[] }>;
  cooldowns: Record<string, number>; // "eventId" or "eventId:stateId" -> day it can fire again
  firedDates: string[]; // date events that already fired
  nextId: number;
  pauseRequestedDay?: number;
  cityNames: Record<string, string>; // a city to name in each state's events
  major: number; // major events fired this year
}

export function initEventsState(cityNames: Record<string, string>): EventsState {
  return { pending: [], history: [], queued: [], cooldowns: {}, firedDates: [], nextId: 1, cityNames, major: 0 };
}
