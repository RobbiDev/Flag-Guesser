// population groups in every state: how many, how happy, how radical

import type { InitContext } from "../../core";
import { GROUP_IDS, type GroupId } from "../policy";
import { territoryApi } from "../territory";
import { economyApi } from "../economy";

export interface GroupState {
  share: number; // of the state's people
  approval: number; // 0 to 100
  radicalism: number; // 0 to 1
}

export interface StatePeople {
  groups: Record<GroupId, GroupState>;
  crime: number; // 0 to 1
}

// a standing push from another module (war weariness, a scandal, a base closing)
export interface PopulationSource {
  value: number;
  label: string;
  group?: GroupId;
  stateId?: string;
  untilDay?: number;
  target: "approval" | "radicalism" | "crime";
}

export interface PopulationState {
  states: Record<string, StatePeople>;
  sources: Record<string, PopulationSource>;
  history: Array<{ day: number; approval: number; stability: number }>;
  // the president's party. the 1936 coalition numbers assume a democrat; a
  // republican president flips state leans and softens the group biases.
  presidentParty: "D" | "R";
}

// rough shares of each group from how urban a state is and how many are out of work
export function groupShares(urban: number, unemployment: number): Record<GroupId, number> {
  const raw: Record<GroupId, number> = {
    industrial_workers: urban * 0.36 * (1 - unemployment),
    farmers: (1 - urban) * 0.48,
    business_owners: 0.04 + urban * 0.02,
    middle_class: 0.06 + urban * 0.22,
    youth: 0.12,
    veterans: 0.05,
    retirees: 0.08,
    unemployed: 0.42 * unemployment,
  };
  const total = GROUP_IDS.reduce((sum, id) => sum + raw[id], 0);
  return Object.fromEntries(GROUP_IDS.map((id) => [id, Math.round((raw[id] / total) * 10000) / 10000])) as Record<GroupId, number>;
}

export function initPopulationState({ game }: InitContext): PopulationState {
  const states: Record<string, StatePeople> = {};
  const ids = territoryApi.getStateIds(game);
  for (const id of ids.length ? ids : ["US"]) {
    const usState = territoryApi.getState(game, id);
    const shares = groupShares(usState?.urban ?? 0.56, economyApi.getStateUnemployment(game, id));
    const groups = {} as Record<GroupId, GroupState>;
    for (const groupId of GROUP_IDS) groups[groupId] = { share: shares[groupId], approval: 50, radicalism: 0.1 };
    states[id] = { groups, crime: 0.25 + (usState?.urban ?? 0.5) * 0.1 };
  }
  return { states, sources: {}, history: [], presidentParty: "D" };
}
