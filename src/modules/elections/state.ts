// upcoming and past elections

import type { InitContext } from "../../core";
import { charactersApi } from "../characters";
import type { Party } from "../executive";

export interface StateResult {
  stateId: string;
  incumbentShare: number; // share for the president's party
  electoralVotes: number;
  winner: Party;
}

export interface ElectionResult {
  year: number;
  presidential: boolean;
  incumbentParty: Party;
  challenger?: string;
  states: StateResult[];
  incumbentEV: number;
  challengerEV: number;
  popularShare: number;
  houseAfter?: Record<string, number>;
  senateAfter?: Record<string, number>;
  day: number;
}

export interface ElectionsState {
  nextYear: number;
  challenger: { name: string; homeState: string };
  campaignStops: Record<string, number>; // stateId -> day of last stop
  results: ElectionResult[];
  pendingInauguration: { day: number; party: Party; name: string } | null;
  pauseRequestedDay?: number;
  termLimitYear: number; // first year a two-term president can't run (22nd amendment)
}

export function initElectionsState({ scenario, rng }: InitContext): ElectionsState {
  const year = scenario.startDate.year;
  const nextYear = year % 2 === 0 ? year : year + 1;
  return {
    nextYear,
    challenger: { name: `Governor ${charactersApi.name(rng)}`, homeState: rng.pick(["KS", "OH", "NY", "IL", "PA", "MI"]) },
    campaignStops: {},
    results: [],
    pendingInauguration: null,
    termLimitYear: 1951,
  };
}
