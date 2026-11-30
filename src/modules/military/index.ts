// military: units, production, bases, armies, generals, fronts and peace deals

import type { GameModule } from "../../core";
import { extraMetrics } from "../events";
import { militaryApi } from "./api";
import { handleMilitaryOrder } from "./orders";
import { initMilitaryState, type MilitaryState } from "./state";
import { onMilitaryEvent, tickMilitary } from "./tick";

extraMetrics.war_weariness = (game) => {
  const value = militaryApi.getWarWeariness(game);
  return { value, label: `War weariness is at ${(value * 100).toFixed(0)}%` };
};
extraMetrics.casualties = (game) => {
  const value = militaryApi.getCasualties(game);
  return { value, label: `${Math.round(value).toLocaleString("en-US")} Americans killed or wounded` };
};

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
export type { PeaceTerm } from "./orders";
