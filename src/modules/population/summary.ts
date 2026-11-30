// rolling groups up into national numbers

import type { GameState, Modifier } from "../../core";
import { GROUP_IDS, policyApi, type GroupId } from "../policy";
import { territoryApi } from "../territory";
import type { PopulationState } from "./state";

function weightOf(game: GameState, stateId: string) {
  return territoryApi.isActive(game) ? territoryApi.getPopulation(game, stateId) : 1;
}

export function stateMood(pop: PopulationState, stateId: string): number {
  const people = pop.states[stateId];
  if (!people) return 50;
  let total = 0;
  for (const id of GROUP_IDS) total += people.groups[id].approval * people.groups[id].share;
  return total;
}

export function stateRadicalism(pop: PopulationState, stateId: string): number {
  const people = pop.states[stateId];
  if (!people) return 0;
  let total = 0;
  for (const id of GROUP_IDS) total += people.groups[id].radicalism * people.groups[id].share;
  return total;
}

export function nationalApproval(game: GameState, pop: PopulationState): number {
  let sum = 0;
  let weight = 0;
  for (const stateId of Object.keys(pop.states)) {
    const w = weightOf(game, stateId);
    sum += stateMood(pop, stateId) * w;
    weight += w;
  }
  return weight ? sum / weight : 50;
}

export function groupApproval(game: GameState, pop: PopulationState, group: GroupId): { approval: number; radicalism: number; people: number } {
  let approval = 0;
  let radicalism = 0;
  let people = 0;
  for (const stateId of Object.keys(pop.states)) {
    const g = pop.states[stateId].groups[group];
    const count = weightOf(game, stateId) * g.share;
    approval += g.approval * count;
    radicalism += g.radicalism * count;
    people += count;
  }
  return { approval: people ? approval / people : 50, radicalism: people ? radicalism / people : 0, people };
}

// stability, 0 to 100: radicals and crime drag it down
// stability starts at 100 and loses points to radicals and crime; laws can add or take some
export function explainStability(game: GameState, pop: PopulationState): { value: number; modifiers: Modifier[] } {
  let radical = 0;
  let crime = 0;
  let weight = 0;
  for (const stateId of Object.keys(pop.states)) {
    const w = weightOf(game, stateId);
    radical += stateRadicalism(pop, stateId) * w;
    crime += pop.states[stateId].crime * w;
    weight += w;
  }
  if (!weight) return { value: 60, modifiers: [] };
  const modifiers: Modifier[] = [
    { value: 100, source: "base", label: "A calm country" },
    { value: -(radical / weight) * 130, source: "population:radicalism", label: "Radicals" },
    { value: -Math.max(0, crime / weight - 0.2) * 60, source: "population:crime", label: "Crime" },
    ...policyApi.getEffects(game, "stability"),
  ];
  const value = Math.max(0, Math.min(100, modifiers.reduce((t, m) => t + m.value, 0)));
  return { value, modifiers };
}

export function nationalStability(game: GameState, pop: PopulationState): number {
  return explainStability(game, pop).value;
}
