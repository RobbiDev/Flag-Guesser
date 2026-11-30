// intel: the fbi, the oss, spy networks, covert action, moles and plots

import type { GameModule } from "../../core";
import { extraMetrics } from "../events";
import { intelApi } from "./api";
import { handleIntelOrder } from "./orders";
import { initIntelState, type IntelState } from "./state";
import { onIntelEvent, tickIntel } from "./tick";

extraMetrics.intel = (game, country) => {
  const value = intelApi.getKnowledge(game, country);
  return { value, label: `Our spy network in ${country} is at ${(value * 100).toFixed(0)}%` };
};

export const intelModule: GameModule<IntelState> = {
  id: "intel",
  dependsOn: ["diplomacy", "economy", "population", "policy", "departments", "clock", "military"],
  initState: initIntelState,
  handleOrder: handleIntelOrder,
  tick: tickIntel,
  onEvent: onIntelEvent,
};

export { intelApi };
export type { IntelState, Agency, Network, Mole, Plot, AgencyId } from "./state";
