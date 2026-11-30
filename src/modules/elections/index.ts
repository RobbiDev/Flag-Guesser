// elections: presidential every 4 years, congress every 2, state by state

import type { GameModule } from "../../core";
import { electionsApi } from "./api";
import { handleElectionsOrder } from "./orders";
import { initElectionsState, type ElectionsState } from "./state";
import { ELECTIONS_EVENTS, onElectionsEvent, tickElections } from "./tick";

export const electionsModule: GameModule<ElectionsState> = {
  id: "elections",
  dependsOn: ["population", "territory", "executive", "congress", "clock", "regime"],
  initState: initElectionsState,
  handleOrder: handleElectionsOrder,
  tick: tickElections,
  onEvent: onElectionsEvent,
};

export { electionsApi, ELECTIONS_EVENTS };
export type { ElectionsState, ElectionResult, StateResult } from "./state";
