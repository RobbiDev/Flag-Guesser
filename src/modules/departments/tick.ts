// weekly: priorities push on the country. monthly: morale, corruption, briefings, grumbling.

import { clamp, type BusEvent, type ModuleContext } from "../../core";
import { charactersApi } from "../characters";
import { CLOCK_EVENTS } from "../clock";
import { ECONOMY_EVENTS } from "../economy";
import { POPULATION_EVENTS } from "../population";
import { DEPARTMENTS_BY_ID } from "./data/departments";
import { DEPARTMENTS_EVENTS } from "./events";
import { efficiency } from "./model";
import type { DepartmentsState } from "./state";

export function tickDepartments(state: DepartmentsState, ctx: ModuleContext): DepartmentsState {
  if (ctx.game.meta.day % 7 !== 3) return state;
  for (const id of state.order) {
    const dept = state.departments[id];
    const info = DEPARTMENTS_BY_ID[id];
    const eff = efficiency(ctx.game, dept).value;
    for (const priority of info.priorities) {
      const chosen = dept.priorities.includes(priority.id);
      priority.effects.forEach((effect, index) => {
        const key = `dept:${id}:${priority.id}:${index}`;
        if (effect.kind === "approval" || effect.kind === "crime") {
          ctx.emit({
            type: POPULATION_EVENTS.setSource,
            payload: {
              key,
              target: effect.kind,
              group: effect.kind === "approval" ? effect.group : undefined,
              value: chosen ? Math.round(effect.value * eff * 1.6 * 1000) / 1000 : 0,
              label: `${info.name}: ${priority.label}`,
            },
          });
        } else if (chosen && (effect.kind === "unemployment" || effect.kind === "growth" || effect.kind === "capacity")) {
          ctx.emit({
            type: ECONOMY_EVENTS.tempModifier,
            payload: {
              target: effect.kind,
              good: effect.kind === "capacity" ? effect.good : undefined,
              value: Math.round(effect.value * eff * 1.6 * 10000) / 10000,
              days: 7,
              source: key,
              label: `${info.name}: ${priority.label}`,
            },
          });
        }
      });
    }
  }
  return state;
}

export function onDepartmentsEvent(state: DepartmentsState, event: BusEvent, ctx: ModuleContext): DepartmentsState {
  const p = event.payload ?? {};
  if (event.type === CLOCK_EVENTS.newMonth) monthly(state, ctx);
  if (event.type === CLOCK_EVENTS.newYear) for (const id of state.order) state.departments[id].secretary.age += 1;
  if (event.type === DEPARTMENTS_EVENTS.secretaryDied || event.type === DEPARTMENTS_EVENTS.secretaryResigned) {
    const dept = state.departments[String(p.deptId)];
    if (dept && !dept.vacant) {
      dept.vacant = true;
      dept.morale = clamp(dept.morale - 0.1, 0, 1);
      ctx.emit({ type: DEPARTMENTS_EVENTS.secretaryChanged, payload: { deptId: dept.id, name: dept.secretary.name, how: event.type.endsWith("died") ? "died" : "resigned" } });
    }
  }
  if (event.type === DEPARTMENTS_EVENTS.adjustDepartment) {
    const dept = state.departments[String(p.deptId)];
    if (dept) {
      dept.morale = clamp(dept.morale + Number(p.morale ?? 0), 0, 1);
      dept.corruption = clamp(dept.corruption + Number(p.corruption ?? 0), 0, 1);
      dept.secretary.loyalty = clamp(dept.secretary.loyalty + Number(p.loyalty ?? 0), 0, 1);
    }
  }
  if (event.type === "congress/confirmation_result" && p.kind === "cabinet") {
    const dept = state.departments[String(p.deptId)];
    if (dept && dept.pendingConfirmation === p.candidateId) {
      const candidate = dept.candidates.find((c) => c.id === p.candidateId);
      dept.pendingConfirmation = null;
      if (p.confirmed && candidate) installSecretary(state, dept.id, candidate, ctx);
    }
  }
  return state;
}

export function installSecretary(state: DepartmentsState, deptId: string, candidate: DepartmentsState["departments"][string]["secretary"], ctx: ModuleContext) {
  const dept = state.departments[deptId];
  dept.secretary = candidate;
  dept.vacant = false;
  dept.candidates = [];
  dept.morale = clamp(dept.morale + 0.05, 0, 1);
  ctx.emit({ type: DEPARTMENTS_EVENTS.secretaryChanged, payload: { deptId, name: candidate.name, how: "appointed" } });
}

function monthly(state: DepartmentsState, ctx: ModuleContext) {
  for (const id of state.order) {
    const dept = state.departments[id];
    const eff = efficiency(ctx.game, dept);
    // morale follows how well things are going, corruption creeps up slowly
    dept.morale = round(clamp(dept.morale + (eff.value - 0.55) * 0.05 + ctx.rng.normal(0, 0.01), 0, 1));
    dept.corruption = round(clamp(dept.corruption + (dept.secretary.ambition - 0.6) * 0.004 + ctx.rng.normal(0, 0.004), 0, 1));
    if (dept.vacant) continue;
    // an ambitious, unhappy secretary starts making noise
    const grumpy = (1 - dept.secretary.loyalty) * dept.secretary.ambition * (1 - dept.morale);
    if (ctx.rng.chance(grumpy * 0.08)) {
      ctx.emit({ type: DEPARTMENTS_EVENTS.resignThreat, payload: { deptId: id, name: dept.secretary.name, reason: dept.morale < 0.4 ? "morale" : "ambition" } });
    }
    // old secretaries sometimes retire
    if (dept.secretary.age > 70 && ctx.rng.chance(0.01)) {
      ctx.emit({ type: DEPARTMENTS_EVENTS.secretaryResigned, payload: { deptId: id } });
    }
    if (ctx.rng.chance(0.25)) {
      state.briefings.push({ day: ctx.game.meta.day, deptId: id, text: briefingText(id, eff.value) });
    }
  }
  if (state.briefings.length > 30) state.briefings.splice(0, state.briefings.length - 30);
  for (const id of state.order) {
    if (state.departments[id].vacant && state.departments[id].candidates.length === 0) {
      state.departments[id].candidates = makeCandidates(state, ctx);
    }
  }
}

export function makeCandidates(state: DepartmentsState, ctx: ModuleContext) {
  return [0, 1, 2].map(() => charactersApi.generate(ctx.rng, `cand_${state.nextId++}`, { ageMin: 42, ageMax: 66 }));
}

function briefingText(deptId: string, eff: number): string {
  const name = DEPARTMENTS_BY_ID[deptId].name;
  if (eff < 0.4) return `${name} says it can't do the job on this budget. Staff are leaving.`;
  if (eff > 0.75) return `${name} reports its programs are running ahead of schedule.`;
  return `${name} reports steady work and asks for a modest raise next year.`;
}

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}
