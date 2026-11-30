// courts: the supreme court, its justices and its docket

import type { GameModule } from "../../core";
import { courtsApi } from "./api";
import { COURTS_EVENTS } from "./events";
import { handleCourtsOrder } from "./orders";
import { courtsScenarioSchema, initCourtsState, type CourtsState } from "./state";
import { onCourtsEvent, scheduleHistorical, tickCourts } from "./tick";
import { policyApi } from "../policy";

export const courtsModule: GameModule<CourtsState> = {
  id: "courts",
  dependsOn: ["policy", "population", "clock", "territory", "regime"],
  initState: (ctx) => {
    const courts = initCourtsState(ctx);
    const data = courtsScenarioSchema.parse(ctx.scenario.data.courts);
    const levels: Record<string, string> = {};
    for (const law of policyApi.getLaws()) levels[law.id] = policyApi.getLevelId(ctx.game, law.id) ?? law.levels[0].id;
    scheduleHistorical(courts, data.historicalCases, ctx.scenario.startDate, levels);
    return courts;
  },
  handleOrder: handleCourtsOrder,
  tick: tickCourts,
  onEvent: onCourtsEvent,
};

export { courtsApi, COURTS_EVENTS };
export type { CourtsState, Justice, Case } from "./state";
