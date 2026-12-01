// choosing an option, playing a scene beat, or letting a scene auto-resolve

import type { ModuleContext, Order } from "../../core";
import { EVENTS_BY_ID } from "./data/events";
import { SCENES_BY_ID } from "./data/scenes";
import type { SceneDef } from "./data/schema";
import { applyEffects, } from "./effects";
import { fillText } from "./engine";
import type { EventInstance, EventsState } from "./state";

export type EventsOrder =
  | { type: "events/choose"; instanceId: string; optionId: string }
  | { type: "events/scene_choice"; instanceId: string; choiceIndex: number }
  | { type: "events/auto_resolve"; instanceId: string }
  | { type: "events/dev_fire"; eventId: string; stateId?: string };

function finish(state: EventsState, instance: EventInstance, ctx: ModuleContext) {
  instance.resolvedDay = ctx.game.meta.day;
  state.pending = state.pending.filter((p) => p.id !== instance.id);
  state.history.push(instance);
  if (state.history.length > 60) state.history.shift();
  ctx.emit({ type: "events/resolved", payload: { instanceId: instance.id, eventId: instance.eventId, option: instance.resolved ?? instance.outcome ?? "" } });
}

export function chooseOption(state: EventsState, instance: EventInstance, optionId: string, ctx: ModuleContext) {
  const def = EVENTS_BY_ID[instance.eventId];
  const option = def?.options.find((o) => o.id === optionId);
  if (!def || !option) return;
  instance.resolved = option.id;
  applyEffects(ctx, option.effects, instance.stateId, fillText(def.title, instance.vars), `${instance.id}:${option.id}`, instance.vars);
  if (option.next) {
    state.queued.push({
      eventId: option.next.eventId,
      day: ctx.game.meta.day + option.next.days,
      ...(instance.stateId ? { stateId: instance.stateId } : {}),
      vars: instance.vars,
      causes: [...instance.causes, { label: `You chose: ${fillText(option.label, instance.vars)}` }],
    });
  }
  finish(state, instance, ctx);
}

export function sceneOf(instance: EventInstance): SceneDef | undefined {
  const def = EVENTS_BY_ID[instance.eventId];
  return def?.scene ? SCENES_BY_ID[def.scene] : undefined;
}

function endScene(state: EventsState, instance: EventInstance, scene: SceneDef, score: number, ctx: ModuleContext) {
  const outcome = [...scene.outcomes].sort((a, b) => b.minScore - a.minScore).find((o) => score >= o.minScore) ?? scene.outcomes[scene.outcomes.length - 1];
  instance.outcome = outcome.label;
  instance.score = score;
  applyEffects(ctx, outcome.effects, instance.stateId, `${scene.title}: ${outcome.label}`, `${instance.id}:outcome`, instance.vars);
  finish(state, instance, ctx);
}

export function autoResolveScene(state: EventsState, instance: EventInstance, scene: SceneDef, ctx: ModuleContext) {
  // auto-resolve walks the "average" path and comes out a little worse than a careful player
  let score = instance.score ?? 0;
  let beat = scene.beats.find((b) => b.id === (instance.beat ?? scene.beats[0].id));
  while (beat) {
    const average = beat.choices.reduce((sum, c) => sum + c.score, 0) / beat.choices.length;
    score += average;
    const next = beat.choices[0].next;
    beat = next ? scene.beats.find((b) => b.id === next) : undefined;
  }
  endScene(state, instance, scene, Math.floor(score - 1), ctx);
}

export function handleEventsOrder(state: EventsState, order: Order, ctx: ModuleContext): EventsState {
  const o = order as EventsOrder;
  if (o.type === "events/dev_fire") {
    ctx.emit({ type: "events/force", payload: { eventId: o.eventId, stateId: o.stateId ?? "" } });
    return state;
  }
  const instance = state.pending.find((p) => p.id === o.instanceId);
  if (!instance) return state;
  const scene = sceneOf(instance);
  switch (o.type) {
    case "events/choose":
      if (!scene) chooseOption(state, instance, o.optionId, ctx);
      break;
    case "events/scene_choice": {
      if (!scene) break;
      const beat = scene.beats.find((b) => b.id === (instance.beat ?? scene.beats[0].id));
      const choice = beat?.choices[o.choiceIndex];
      if (!beat || !choice) break;
      instance.score = (instance.score ?? 0) + choice.score;
      instance.transcript = [...(instance.transcript ?? []), { speaker: beat.speaker, line: beat.line }, { speaker: "you", line: choice.label }];
      if (choice.reply) instance.transcript.push({ speaker: beat.speaker, line: choice.reply });
      applyEffects(ctx, choice.effects, instance.stateId, scene.title, `${instance.id}:${beat.id}`, instance.vars);
      if (choice.next) instance.beat = choice.next;
      else endScene(state, instance, scene, instance.score, ctx);
      break;
    }
    case "events/auto_resolve":
      if (scene) autoResolveScene(state, instance, scene, ctx);
      break;
  }
  return state;
}
