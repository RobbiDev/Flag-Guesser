// population: the 8 groups in every state, their approval and radicalism, and crime

import type { GameModule } from "../../core";
import { populationApi } from "./api";
import { POPULATION_EVENTS } from "./events";
import { approvalTarget } from "./model";
import { handlePopulationOrder, onPopulationEvent } from "./orders";
import { initPopulationState, type PopulationState } from "./state";
import { tickPopulation } from "./tick";
import { GROUP_IDS } from "../policy";

export const populationModule: GameModule<PopulationState> = {
  id: "population",
  dependsOn: ["territory", "economy", "policy"],
  initState: (ctx) => {
    const pop = initPopulationState(ctx);
    // start everyone at their target so day one isn't a landslide in either direction
    for (const stateId of Object.keys(pop.states)) {
      for (const id of GROUP_IDS) pop.states[stateId].groups[id].approval = Math.round(approvalTarget(ctx.game, pop, stateId, id).value * 100) / 100;
    }
    return pop;
  },
  handleOrder: handlePopulationOrder,
  tick: tickPopulation,
  onEvent: onPopulationEvent,
};

export { populationApi, POPULATION_EVENTS };
export { GROUPS } from "./data/groups";
export type { PopulationState, StatePeople, GroupState } from "./state";
