// population takes no player orders of its own: you move people through laws,
// money and events. it handles requests from other modules here.

import { clamp, type BusEvent, type ModuleContext, type Order } from "../../core";
import { GROUP_IDS, type GroupId } from "../policy";
import { POPULATION_EVENTS } from "./events";
import type { PopulationSource, PopulationState } from "./state";

export type PopulationOrder = { type: "population/dev_set_approval"; value: number };

export function handlePopulationOrder(pop: PopulationState, order: Order): PopulationState {
  const o = order as PopulationOrder;
  if (o.type === "population/dev_set_approval" && Number.isFinite(o.value)) {
    for (const people of Object.values(pop.states)) for (const id of GROUP_IDS) people.groups[id].approval = clamp(o.value, 0, 100);
  }
  return pop;
}

export function onPopulationEvent(pop: PopulationState, event: BusEvent, ctx: ModuleContext): PopulationState {
  const p = event.payload ?? {};
  if (event.type === "executive/president_changed") {
    const party = p.party === "R" ? "R" : "D";
    pop.presidentParty = party;
    // a new face gets a honeymoon
    pop.sources["executive:honeymoon"] = { target: "approval", value: 6, label: "New president's honeymoon", untilDay: ctx.game.meta.day + 120 };
  }
  if (event.type === POPULATION_EVENTS.setSource) {
    const key = String(p.key ?? event.source);
    const value = Number(p.value ?? 0);
    if (!value) {
      delete pop.sources[key];
      return pop;
    }
    const source: PopulationSource = {
      target: (p.target as PopulationSource["target"]) ?? "approval",
      value,
      label: String(p.label ?? key),
    };
    if (p.group && GROUP_IDS.includes(p.group as GroupId)) source.group = p.group as GroupId;
    if (p.stateId) source.stateId = String(p.stateId);
    if (p.days) source.untilDay = ctx.game.meta.day + Number(p.days);
    pop.sources[key] = source;
  }
  if (event.type === POPULATION_EVENTS.adjust) {
    const value = Number(p.value ?? 0);
    const target = String(p.target ?? "approval");
    for (const [stateId, people] of Object.entries(pop.states)) {
      if (p.stateId && p.stateId !== stateId) continue;
      if (target === "crime") {
        people.crime = clamp(people.crime + value, 0, 1);
        continue;
      }
      for (const id of GROUP_IDS) {
        if (p.group && p.group !== id) continue;
        const group = people.groups[id];
        if (target === "radicalism") group.radicalism = clamp(group.radicalism + value, 0, 1);
        else group.approval = clamp(group.approval + value, 0, 100);
      }
    }
  }
  return pop;
}
