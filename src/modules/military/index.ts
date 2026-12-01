// military: units, production, bases, armies, generals, fronts and peace deals

import type { GameModule } from "../../core";
import { militaryApi } from "./api";
import { handleMilitaryOrder } from "./orders";
import { initMilitaryState, type MilitaryState } from "./state";
import { onMilitaryEvent, tickMilitary } from "./tick";

export const militaryModule: GameModule<MilitaryState> = {
  id: "military",
  dependsOn: ["diplomacy", "economy", "territory", "policy", "departments", "clock", "tech"],
  initState: initMilitaryState,
  handleOrder: handleMilitaryOrder,
  tick: tickMilitary,
  onEvent: onMilitaryEvent,
};

export { militaryApi };
export type { MilitaryState, Unit, Base, Army, Front, General } from "./state";
export type { UnitType, Stance } from "./data/units";
export type { PeaceTerm, Demand } from "./orders";
