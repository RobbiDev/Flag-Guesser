// executive: the president, the vp, political capital and pardons

import type { GameModule } from "../../core";
import { executiveApi } from "./api";
import { EXECUTIVE_EVENTS } from "./events";
import { handleExecutiveOrder } from "./orders";
import { initExecutiveState, type ExecutiveState } from "./state";
import { onExecutiveEvent, tickExecutive } from "./tick";

export const executiveModule: GameModule<ExecutiveState> = {
  id: "executive",
  dependsOn: ["clock", "population", "policy", "territory", "tech"],
  initState: initExecutiveState,
  handleOrder: handleExecutiveOrder,
  tick: tickExecutive,
  onEvent: onExecutiveEvent,
};

export { executiveApi, EXECUTIVE_EVENTS };
export { VISIT_COST, VISIT_COOLDOWN } from "./orders";
export type { ExecutiveState, Party, PardonRequest } from "./state";
