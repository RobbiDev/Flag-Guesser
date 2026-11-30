// firing events: checking conditions, building the why chain, filling in names

import { daysFromCivil, type Cause, type ModuleContext } from "../../core";
import { charactersApi } from "../characters";
import { clockApi } from "../clock";
import { congressApi } from "../congress";
import { executiveApi } from "../executive";
import { territoryApi } from "../territory";
import { EVENTS, EVENTS_BY_ID } from "./data/events";
import type { EventCondition, EventDef } from "./data/schema";
import { readMetric } from "./metrics";
import type { EventsState } from "./state";

const COMPANIES: Record<string, string[]> = {
  steel: ["Allegheny Steel and Wire", "Keystone Iron Works", "Great Lakes Steel"],
  consumer_goods: ["Hollister Motor Company", "Durant-Wheeler Motors", "Starline Auto Body"],
  coal: ["Black Diamond Coal", "Consolidated Fuel", "Big Sandy Collieries"],
  machinery: ["Ridgeway Tool and Die", "Mercer Machine Works"],
  chemicals: ["Delmarva Chemical", "Northern Dye Works"],
  rubber: ["Summit Tire and Rubber"],
  timber: ["Cascade Timber", "Pine Ridge Lumber"],
  food: ["Prairie Grain Cooperative", "Midland Packing"],
  oil: ["Sooner Petroleum", "Gulf Plains Oil"],
};
const UNIONS: Record<string, string> = {
  steel: "the Steel Workers Organizing Committee",
  consumer_goods: "the United Auto Workers",
  coal: "the United Mine Workers",
  rubber: "the United Rubber Workers",
  timber: "the Timber Workers union",
  default: "the local labor federation",
};

export function conditionHolds(value: number, condition: EventCondition): boolean {
  if (Number.isNaN(value)) return false;
  switch (condition.op) {
    case ">": return value > condition.value;
    case "<": return value < condition.value;
    case ">=": return value >= condition.value;
    case "<=": return value <= condition.value;
    case "==": return value === condition.value;
  }
}

// every condition true? returns the why chain if so
export function checkConditions(ctx: ModuleContext, conditions: EventCondition[], stateId?: string): Cause[] | null {
  const causes: Cause[] = [];
  const deeper: Cause[] = [];
  for (const condition of conditions) {
    const reading = readMetric(ctx.game, condition.metric, stateId);
    if (!conditionHolds(reading.value, condition)) return null;
    causes.push({ label: reading.label });
    // the biggest pushes behind the first measurable condition go at the front of the chain
    if (!deeper.length && reading.explain?.length) {
      const top = [...reading.explain].filter((m) => Math.abs(m.value) > 0.001).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 2);
      for (const m of top) deeper.push({ label: m.label, detail: m.source });
    }
  }
  return [...deeper, ...causes];
}

function mainGood(ctx: ModuleContext, stateId?: string): string {
  const specialties = stateId ? territoryApi.getState(ctx.game, stateId)?.specialties ?? {} : {};
  let best = "default";
  let weight = 0;
  for (const [good, w] of Object.entries(specialties)) if (w > weight && good !== "food") { best = good; weight = w; }
  return best;
}

export function buildVars(ctx: ModuleContext, state: EventsState, stateId?: string, extra: Record<string, unknown> = {}): Record<string, string> {
  const vars: Record<string, string> = {};
  vars.leader = executiveApi.getLeaderName(ctx.game);
  vars.year = String(clockApi.getDate(ctx.game).year);
  if (stateId) {
    const s = territoryApi.getState(ctx.game, stateId);
    vars.state = s?.name ?? stateId;
    vars.capital = s?.capital ?? "the capital";
    vars.city = state.cityNames[stateId] ?? s?.capital ?? "town";
    const senators = congressApi.getMembers(ctx.game, "senate").filter((m) => m.stateId === stateId);
    vars.senator = senators.length ? `Senator ${ctx.rng.pick(senators).name}` : `Senator ${charactersApi.name(ctx.rng)}`;
    const good = mainGood(ctx, stateId);
    vars.company = ctx.rng.pick(COMPANIES[good] ?? COMPANIES.steel);
    vars.union = UNIONS[good] ?? UNIONS.default;
  }
  vars.person = charactersApi.name(ctx.rng);
  vars.person2 = charactersApi.name(ctx.rng);
  for (const [key, value] of Object.entries(extra)) if (typeof value === "string" || typeof value === "number") vars[key] = String(value);
  return vars;
}

export function fire(ctx: ModuleContext, state: EventsState, def: EventDef, stateId: string | undefined, causes: Cause[], extra: Record<string, unknown> = {}) {
  const vars = buildVars(ctx, state, stateId, extra);
  const instance = {
    id: `ev_${state.nextId++}`,
    eventId: def.id,
    day: ctx.game.meta.day,
    ...(stateId ? { stateId } : {}),
    vars,
    causes: [...causes, { label: fillText(def.title, vars) }],
  };
  state.pending.push(instance);
  // only important events stop the clock; the rest wait on the dispatch slips
  if (def.important) state.pauseRequestedDay = ctx.game.meta.day;
  // the story's first sentence goes along, so the news has real copy
  const text = fillText(def.text, vars);
  const summary = firstSentence(text);
  ctx.emit({ type: "events/fired", payload: { instanceId: instance.id, eventId: def.id, headline: fillText(def.headline, vars), summary, stateId: stateId ?? "", important: def.important } });
}

export function fillText(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? key);
}

// weekly: condition events, one roll per state (or the nation)
export function checkConditionEvents(ctx: ModuleContext, state: EventsState) {
  const day = ctx.game.meta.day;
  const month = clockApi.getDate(ctx.game).month;
  const stateIds = territoryApi.getStateIds(ctx.game);
  for (const def of EVENTS) {
    if (def.trigger.kind !== "condition") continue;
    const trigger = def.trigger;
    if (trigger.months && !trigger.months.includes(month)) continue;
    if ((state.cooldowns[def.id] ?? -1) > day) continue;
    const scopes = trigger.scope === "state" ? stateIds : [undefined];
    for (const stateId of scopes) {
      const key = stateId ? `${def.id}:${stateId}` : def.id;
      if ((state.cooldowns[key] ?? -1) > day) continue;
      const causes = checkConditions(ctx, trigger.conditions, stateId);
      if (!causes || !ctx.rng.chance(trigger.weekly)) continue;
      fire(ctx, state, def, stateId, causes);
      state.cooldowns[key] = day + trigger.cooldown;
      // the same event can't hit three states in a row
      state.cooldowns[def.id] = day + Math.max(14, Math.round(trigger.cooldown / 4));
      break;
    }
  }
}

export function checkDateEvents(ctx: ModuleContext, state: EventsState) {
  const today = clockApi.getDate(ctx.game);
  const todayNumber = daysFromCivil(today);
  for (const def of EVENTS) {
    if (def.trigger.kind !== "date") continue;
    const trigger = def.trigger;
    if (daysFromCivil(trigger.date) !== todayNumber || state.firedDates.includes(def.id)) continue;
    state.firedDates.push(def.id);
    const historical = clockApi.getMode(ctx.game) === "historical";
    const causes = checkConditions(ctx, trigger.conditions, trigger.stateId);
    if (!causes) continue;
    if (!historical && !ctx.rng.chance(trigger.dynamicChance)) continue;
    fire(ctx, state, def, trigger.stateId, [{ label: historical ? "History takes its course" : "It could have gone either way, it didn't" }, ...causes]);
  }
}

export function processQueue(ctx: ModuleContext, state: EventsState) {
  const day = ctx.game.meta.day;
  const due = state.queued.filter((q) => q.day <= day);
  state.queued = state.queued.filter((q) => q.day > day);
  for (const item of due) {
    const def = EVENTS_BY_ID[item.eventId];
    if (!def) continue;
    fire(ctx, state, def, item.stateId, item.causes, item.vars);
  }
}

// the first sentence, not fooled by "v." or "Mr." or "U.S."
const ABBREVIATIONS = /(?:^|\s)(?:v|vs|Mr|Mrs|Dr|St|Sen|Gov|Gen|Jr|Sr|No|U\.S|D\.C)\.$/;
export function firstSentence(text: string): string {
  const re = /[.!?](?=\s|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const upTo = text.slice(0, m.index + 1);
    if (!ABBREVIATIONS.test(upTo)) return upTo.trim();
  }
  return text.trim();
}
