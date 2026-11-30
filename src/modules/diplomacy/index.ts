// diplomacy: every country, how it feels about us, treaties, wars, crises, trips

import type { GameModule } from "../../core";
import { extraMetrics } from "../events";
import { diplomacyApi } from "./api";
import { handleDiplomacyOrder } from "./orders";
import { initDiplomacyState, type DiplomacyState } from "./state";
import { onDiplomacyEvent, tickDiplomacy } from "./tick";

// numbers events can test
extraMetrics.tension = (game) => {
  const value = diplomacyApi.getTension(game);
  return { value, label: `World tension is at ${value.toFixed(0)}` };
};
extraMetrics.opinion = (game, country) => {
  const value = diplomacyApi.getOpinionOfUs(game, country);
  return { value, label: `${diplomacyApi.getCountryName(game, country)} feels ${value > 20 ? "warm" : value < -20 ? "hostile" : "cool"} toward us (${value.toFixed(0)})` };
};
extraMetrics.at_war = (game, country) => {
  const value = diplomacyApi.isAtWar(game, country || "USA") ? 1 : 0;
  return { value, label: `${diplomacyApi.getCountryName(game, country || "USA")} is ${value ? "at war" : "at peace"}` };
};
extraMetrics.independent = (game, country) => ({
  value: diplomacyApi.getController(game, country) === country ? 1 : 0,
  label: `${diplomacyApi.getCountryName(game, country)} is independent`,
});

export const diplomacyModule: GameModule<DiplomacyState> = {
  id: "diplomacy",
  dependsOn: ["clock", "departments", "executive", "policy", "tech"],
  initState: initDiplomacyState,
  handleOrder: handleDiplomacyOrder,
  tick: tickDiplomacy,
  onEvent: onDiplomacyEvent,
};

export { diplomacyApi };
export type { DiplomacyState, Country, Relation, Treaty, War, Crisis, Trip, Government, Personality } from "./state";
