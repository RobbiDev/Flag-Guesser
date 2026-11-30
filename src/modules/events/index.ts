// events: conditions, chains, scenes and the why chain behind every event

import type { BusEvent, GameModule, ModuleContext } from "../../core";
import { CLOCK_EVENTS } from "../clock";
import { z } from "zod";
import { EVENTS, EVENTS_BY_ID } from "./data/events";
import { SCENES, SCENES_BY_ID } from "./data/scenes";
import { checkConditionEvents, checkDateEvents, fillText, fire, processQueue } from "./engine";
import { describeEffect } from "./effects";
import { autoResolveScene, chooseOption, handleEventsOrder, sceneOf } from "./orders";
import { initEventsState, type EventsState } from "./state";
import { eventsApi } from "./api";

function tickEvents(state: EventsState, ctx: ModuleContext): EventsState {
  processQueue(ctx, state);
  checkDateEvents(ctx, state);
  if (ctx.game.meta.day % 7 === 4) checkConditionEvents(ctx, state);
  // nobody answered for a month: the staff decides
  for (const instance of [...state.pending]) {
    if (ctx.game.meta.day - instance.day < 30) continue;
    const scene = sceneOf(instance);
    if (scene) autoResolveScene(state, instance, scene, ctx);
    else chooseOption(state, instance, EVENTS_BY_ID[instance.eventId].options[0].id, ctx);
  }
  return state;
}

function matches(def: (typeof EVENTS)[number], event: BusEvent): boolean {
  if (def.trigger.kind !== "bus" || def.trigger.eventType !== event.type) return false;
  for (const [key, value] of Object.entries(def.trigger.match ?? {})) if (event.payload?.[key] !== value) return false;
  for (const [key, value] of Object.entries(def.trigger.except ?? {})) if (event.payload?.[key] === value) return false;
  return true;
}

function onEventsEvent(state: EventsState, event: BusEvent, ctx: ModuleContext): EventsState {
  if (event.type === CLOCK_EVENTS.newYear) state.major = 0;
  if (event.type === "territory/borders_changed" && event.payload?.kind === "split") {
    state.cityNames[String(event.payload.newId)] = `${String(event.payload.name).split(" ").pop()} City`;
  }
  if (event.type === "events/force") {
    const def = EVENTS_BY_ID[String(event.payload?.eventId)];
    const stateId = String(event.payload?.stateId ?? "") || (def?.trigger.kind === "condition" && def.trigger.scope === "state" ? "PA" : undefined);
    if (def) fire(ctx, state, def, stateId, [{ label: "The developer menu said so" }]);
    return state;
  }
  for (const def of EVENTS) {
    if (!matches(def, event)) continue;
    if (def.trigger.kind === "bus" && !ctx.rng.chance(def.trigger.chance)) continue;
    const payload = event.payload ?? {};
    const causes = [...(event.causes ?? []), { label: describeBus(event) }];
    const stateId = typeof payload.stateId === "string" && payload.stateId ? payload.stateId : undefined;
    fire(ctx, state, def, stateId, causes, payload);
    if (def.important) state.major += 1;
  }
  return state;
}

function describeBus(event: BusEvent): string {
  const p = event.payload ?? {};
  switch (event.type) {
    case "courts/law_struck": return `The Supreme Court ruled against the ${p.lawName ?? "law"}`;
    case "courts/law_upheld": return `The Supreme Court ruled for the ${p.lawName ?? "law"}`;
    case "elections/held": return `The ${p.year} election results came in`;
    case "departments/resign_threat": return `${p.name} has been unhappy for months (${p.reason === "morale" ? "low morale" : "ambition"})`;
    default: return event.type.replace("/", ": ").replace(/_/g, " ");
  }
}

export const eventsModule: GameModule<EventsState> = {
  id: "events",
  dependsOn: ["clock", "territory", "economy", "population", "policy", "executive", "congress", "departments", "diplomacy", "military", "intel"],
  initState: ({ scenario }) => initEventsState(z.object({ mainCity: z.record(z.string()) }).parse(scenario.data.events ?? { mainCity: {} }).mainCity),
  handleOrder: handleEventsOrder,
  tick: tickEvents,
  onEvent: onEventsEvent,
};

export { eventsApi, EVENTS, SCENES, SCENES_BY_ID, EVENTS_BY_ID, fillText, describeEffect };
export { extraMetrics } from "./metrics";
export type { EventsState, EventInstance } from "./state";
export type { EventDef, SceneDef, EventEffect } from "./data/schema";
