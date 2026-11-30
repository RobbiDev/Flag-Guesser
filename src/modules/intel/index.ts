// intel: the fbi, the oss, spy networks, covert action, moles and plots

import type { GameModule } from "../../core";
import { intelApi } from "./api";
import { handleIntelOrder } from "./orders";
import { initIntelState, type IntelState } from "./state";
import { onIntelEvent, tickIntel } from "./tick";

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
