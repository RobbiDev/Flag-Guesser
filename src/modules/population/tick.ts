// daily drift of approval, radicalism and crime. group sizes update weekly.

import type { ModuleContext } from "../../core";
import { economyApi } from "../economy";
import { GROUP_IDS } from "../policy";
import { territoryApi } from "../territory";
import { POPULATION_EVENTS } from "./events";
import { approvalTarget, crimeTarget, forgetSources, radicalismTarget } from "./model";
import { groupShares, type PopulationState } from "./state";
import { nationalApproval, nationalStability } from "./summary";

export function tickPopulation(pop: PopulationState, ctx: ModuleContext): PopulationState {
  const game = ctx.game;
  const weekly = game.meta.day % 7 === 2;

  for (const stateId of Object.keys(pop.states)) {
    const people = pop.states[stateId];
    if (weekly) {
      const usState = territoryApi.getState(game, stateId);
      const shares = groupShares(usState?.urban ?? 0.56, economyApi.getStateUnemployment(game, stateId));
      for (const id of GROUP_IDS) people.groups[id].share = shares[id];
    }
    for (const id of GROUP_IDS) {
      const group = people.groups[id];
      const target = approvalTarget(game, pop, stateId, id).value;
      group.approval = round(group.approval + (target - group.approval) * 0.03);
      const radical = radicalismTarget(game, pop, stateId, id, group.approval).value;
      const before = group.radicalism;
      group.radicalism = round(group.radicalism + (radical - group.radicalism) * 0.01);
      if (before < 0.4 && group.radicalism >= 0.4) {
        ctx.emit({ type: POPULATION_EVENTS.groupRadicalized, payload: { stateId, group: id, approval: group.approval, radicalism: group.radicalism } });
      }
    }
    people.crime = round(people.crime + (crimeTarget(game, pop, stateId).value - people.crime) * 0.01);
  }

  // drop sources that ran out
  let dropped = false;
  for (const key of Object.keys(pop.sources)) {
    const until = pop.sources[key].untilDay;
    if (until !== undefined && until < game.meta.day) { delete pop.sources[key]; dropped = true; }
  }
  if (dropped) forgetSources(game);

  if (weekly) {
    pop.history.push({ day: game.meta.day, approval: round(nationalApproval(game, pop)), stability: round(nationalStability(game, pop)) });
    if (pop.history.length > 520) pop.history.shift();
  }
  return pop;
}

function round(value: number) {
  return Math.round(value * 10000) / 10000;
}
