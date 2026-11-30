// read-only population numbers with explanations

import { readSlice, type GameState } from "../../core";
import type { GroupId } from "../policy";
import { GROUPS, GROUPS_BY_ID } from "./data/groups";
import { approvalTarget, crimeTarget, radicalismTarget } from "./model";
import type { PopulationState, StatePeople } from "./state";
import { explainStability, groupApproval, nationalApproval, nationalStability, stateMood, stateRadicalism } from "./summary";

function slice(game: GameState) {
  return readSlice<PopulationState>(game, "population");
}

export const populationApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  groups: GROUPS,
  groupLabel: (id: GroupId) => GROUPS_BY_ID[id]?.label ?? id,
  getApproval(game: GameState): number {
    const pop = slice(game);
    return pop ? nationalApproval(game, pop) : 50;
  },
  getStability(game: GameState): number {
    const pop = slice(game);
    return pop ? nationalStability(game, pop) : 60;
  },
  getStatePeople(game: GameState, stateId: string): StatePeople | undefined {
    return slice(game)?.states[stateId];
  },
  explainStability(game: GameState) {
    const pop = slice(game);
    return pop ? explainStability(game, pop) : { value: 60, modifiers: [] };
  },
  getStateMood(game: GameState, stateId: string): number {
    const pop = slice(game);
    return pop ? stateMood(pop, stateId) : 50;
  },
  getStateRadicalism(game: GameState, stateId: string): number {
    const pop = slice(game);
    return pop ? stateRadicalism(pop, stateId) : 0;
  },
  getCrime: (game: GameState, stateId: string) => slice(game)?.states[stateId]?.crime ?? 0.3,
  getGroup(game: GameState, stateId: string, group: GroupId) {
    return slice(game)?.states[stateId]?.groups[group];
  },
  getGroupNational(game: GameState, group: GroupId) {
    const pop = slice(game);
    return pop ? groupApproval(game, pop, group) : { approval: 50, radicalism: 0, people: 0 };
  },
  explainApproval(game: GameState, stateId: string, group: GroupId) {
    const pop = slice(game);
    return pop ? approvalTarget(game, pop, stateId, group) : { value: 50, modifiers: [] };
  },
  explainRadicalism(game: GameState, stateId: string, group: GroupId) {
    const pop = slice(game);
    const current = pop?.states[stateId]?.groups[group]?.approval ?? 50;
    return pop ? radicalismTarget(game, pop, stateId, group, current) : { value: 0, modifiers: [] };
  },
  explainCrime(game: GameState, stateId: string) {
    const pop = slice(game);
    return pop ? crimeTarget(game, pop, stateId) : { value: 0, modifiers: [] };
  },
  getHistory: (game: GameState) => slice(game)?.history ?? [],
  getSources: (game: GameState) => slice(game)?.sources ?? {},
};
