// regime: the road from democracy to dictatorship, one step at a time.
// every step costs something at home and abroad. going back is possible, but hard.

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { clockApi, CLOCK_EVENTS } from "../clock";
import { diplomacyApi } from "../diplomacy";
import { executiveApi } from "../executive";
import { populationApi } from "../population";
import { territoryApi } from "../territory";
import { buildPolicy, type BuilderInput } from "../policy";
import { STEPS, STEPS_BY_ID, type StepId } from "./data/steps";

export type GovernmentType = "democracy" | "emergency rule" | "dictatorship";

export interface RegimeState {
  steps: StepId[]; // taken, in order
  emergencyUntil: number | null; // day emergency powers lapse
  backlash: number; // 0 to 1, how angry the country is about it
  foreign: number; // 0 to 1, how angry the world is
  legitimacy: number; // 0 to 1
  restored: StepId[]; // steps you walked back (people remember)
  log: Array<{ day: number; text: string }>;
}

export type RegimeOrder =
  | { type: "regime/take_step"; step: StepId }
  | { type: "regime/restore"; step: StepId }
  | { type: "regime/decree_law"; lawId: string; level: string }
  | { type: "regime/decree_policy"; input: BuilderInput }
  | { type: "regime/decree_redraw"; request: Record<string, unknown> };

function has(state: RegimeState, step: StepId) {
  return state.steps.includes(step);
}

export function governmentType(state: RegimeState, day: number): GovernmentType {
  if (has(state, "self_coup")) return "dictatorship";
  if (has(state, "emergency_powers") && (state.emergencyUntil === null || day <= state.emergencyUntil)) return "emergency rule";
  return "democracy";
}

export function canDecree(state: RegimeState, day: number): boolean {
  return governmentType(state, day) !== "democracy" || has(state, "suspend_congress") || has(state, "dissolve_congress");
}

function democracies(game: GameState) {
  return diplomacyApi.getCountries(game).filter((c) => c.government === "democracy" && c.id !== "USA" && c.controller === c.id);
}

function takeStep(state: RegimeState, stepId: StepId, ctx: ModuleContext) {
  const step = STEPS_BY_ID[stepId];
  const day = ctx.game.meta.day;
  if (!step || has(state, stepId)) return;
  if (!step.requires.every((r) => has(state, r))) return;
  if (!executiveApi.canAfford(ctx.game, step.capital)) return;
  state.steps.push(stepId);
  ctx.emit({ type: "executive/spend_capital", payload: { amount: step.capital, label: step.label } });
  if (stepId === "emergency_powers") state.emergencyUntil = day + 180;
  if (stepId === "self_coup") state.emergencyUntil = null;
  state.backlash = Math.min(1, state.backlash + step.severity * 0.12);
  state.foreign = Math.min(1, state.foreign + step.severity * 0.1);
  state.legitimacy = Math.max(0, state.legitimacy - step.severity * 0.1);
  state.log.push({ day, text: step.label });
  // the people
  for (const effect of step.effects) ctx.emit({ type: "population/set_source", payload: { key: `regime:${stepId}:${effect.group ?? "all"}:${effect.target}`, target: effect.target, group: effect.group, value: effect.value, label: step.label } });
  // the world's democracies remember
  for (const c of democracies(ctx.game)) ctx.emit({ type: "diplomacy/adjust_opinion", payload: { country: c.id, value: -step.severity * 6, label: step.label } });
  // other modules hook in through these
  for (const effect of step.emits) ctx.emit({ type: effect.type, payload: effect.payload });
  ctx.emit({ type: "regime/step_taken", payload: { step: stepId, label: step.label, severity: step.severity } });
}

function restoreStep(state: RegimeState, stepId: StepId, ctx: ModuleContext) {
  const step = STEPS_BY_ID[stepId];
  if (!step || !has(state, stepId)) return;
  // you can only walk back the most recent step, and the country has to be calm enough to risk it
  if (state.steps[state.steps.length - 1] !== stepId) return;
  if (!executiveApi.canAfford(ctx.game, 25) || populationApi.getStability(ctx.game) < 35) return;
  state.steps = state.steps.filter((s) => s !== stepId);
  state.restored.push(stepId);
  ctx.emit({ type: "executive/spend_capital", payload: { amount: 25, label: `Restoring: ${step.label}` } });
  state.backlash = Math.max(0, state.backlash - step.severity * 0.06);
  state.foreign = Math.max(0, state.foreign - step.severity * 0.05);
  for (const effect of step.effects) ctx.emit({ type: "population/set_source", payload: { key: `regime:${stepId}:${effect.group ?? "all"}:${effect.target}`, target: effect.target, value: 0, label: "" } });
  for (const effect of step.undo) ctx.emit({ type: effect.type, payload: effect.payload });
  state.log.push({ day: ctx.game.meta.day, text: `Restored: ${step.label}` });
  ctx.emit({ type: "regime/step_restored", payload: { step: stepId, label: step.label } });
}

function tickRegime(state: RegimeState, ctx: ModuleContext): RegimeState {
  const day = ctx.game.meta.day;
  // emergency powers lapse unless renewed or made permanent
  if (state.emergencyUntil !== null && day === state.emergencyUntil && !has(state, "self_coup")) {
    ctx.emit({ type: "regime/emergency_lapsing", payload: {} });
  }
  if (state.emergencyUntil !== null && day > state.emergencyUntil && !has(state, "self_coup") && has(state, "emergency_powers")) {
    state.steps = state.steps.filter((s) => s !== "emergency_powers");
    state.log.push({ day, text: "Emergency powers lapsed" });
  }
  return state;
}

function onRegimeEvent(state: RegimeState, event: BusEvent, ctx: ModuleContext): RegimeState {
  if (event.type === "regime/renew_emergency" && has(state, "emergency_powers")) {
    state.emergencyUntil = ctx.game.meta.day + 180;
    state.backlash = Math.min(1, state.backlash + 0.05);
  }
  if (event.type !== CLOCK_EVENTS.newMonth) return state;
  const severity = state.steps.reduce((s, id) => s + STEPS_BY_ID[id].severity, 0);
  // backlash keeps simmering while the steps stand, and slowly cools when they don't
  state.backlash = Math.round(Math.max(0, Math.min(1, state.backlash + (severity > 0 ? 0.01 * severity : -0.02))) * 1000) / 1000;
  state.foreign = Math.round(Math.max(0, Math.min(1, state.foreign + (severity > 0 ? 0.008 * severity : -0.015))) * 1000) / 1000;
  ctx.emit({ type: "population/set_source", payload: { key: "regime:backlash", target: "radicalism", value: Math.round(state.backlash * 0.12 * 1000) / 1000, label: "Anger at the power grab" } });
  // democracies start sanctioning us once the world is angry enough
  ctx.emit({ type: "economy/set_import_availability", payload: { value: state.foreign > 0.5 ? 0.75 : state.foreign > 0.3 ? 0.9 : 1 } });
  if (state.backlash > 0.4 && ctx.rng.chance(state.backlash * 0.15)) {
    const stateId = ctx.rng.pick(populationStates(ctx.game));
    ctx.emit({ type: "regime/defiance", payload: { stateId, kind: ctx.rng.chance(0.3) ? "generals" : "governor" } });
  }
  return state;
}

function populationStates(game: GameState): string[] {
  const ids = territoryApi.getStateIds(game);
  return ids.length ? ids : ["NY"];
}

function handleRegimeOrder(state: RegimeState, order: Order, ctx: ModuleContext): RegimeState {
  const o = order as RegimeOrder;
  const day = ctx.game.meta.day;
  switch (o.type) {
    case "regime/take_step":
      takeStep(state, o.step, ctx);
      break;
    case "regime/restore":
      restoreStep(state, o.step, ctx);
      break;
    case "regime/decree_law":
      if (canDecree(state, day)) ctx.emit({ type: "policy/enact", payload: { lawId: o.lawId, level: o.level, how: "decree" } });
      break;
    case "regime/decree_policy": {
      if (!canDecree(state, day)) break;
      const built = buildPolicy(o.input);
      if (built) ctx.emit({ type: "policy/enact_custom", payload: { policy: { name: built.name, summary: built.summary, effects: built.effects }, how: "decree", courtRisk: 0 } });
      break;
    }
    case "regime/decree_redraw":
      if (canDecree(state, day)) ctx.emit({ type: "territory/apply_redraw", payload: { request: o.request, decree: true } });
      break;
  }
  return state;
}

function slice(game: GameState) {
  return readSlice<RegimeState>(game, "regime");
}

export const regimeModule: GameModule<RegimeState> = {
  id: "regime",
  dependsOn: ["population", "diplomacy", "executive", "clock", "policy", "territory"],
  initState: () => ({ steps: [], emergencyUntil: null, backlash: 0, foreign: 0, legitimacy: 1, restored: [], log: [] }),
  handleOrder: handleRegimeOrder,
  tick: tickRegime,
  onEvent: onRegimeEvent,
};

// with the regime module off, the us is a plain democracy
export const regimeApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getType: (game: GameState): GovernmentType => {
    const s = slice(game);
    return s ? governmentType(s, game.meta.day) : "democracy";
  },
  canDecree: (game: GameState) => {
    const s = slice(game);
    return s ? canDecree(s, game.meta.day) : false;
  },
  has: (game: GameState, step: StepId) => slice(game)?.steps.includes(step) ?? false,
  congressSuspended: (game: GameState) => {
    const s = slice(game);
    return !!s && (s.steps.includes("suspend_congress") || s.steps.includes("dissolve_congress"));
  },
  courtsIgnored: (game: GameState) => slice(game)?.steps.includes("ignore_courts") ?? false,
  electionsDelayed: (game: GameState) => {
    const s = slice(game);
    return !!s && (s.steps.includes("delay_elections") || s.steps.includes("self_coup"));
  },
  electionsRigged: (game: GameState) => slice(game)?.steps.includes("rig_elections") ?? false,
  isDictatorship: (game: GameState) => slice(game)?.steps.includes("self_coup") ?? false,
  getState: (game: GameState) => slice(game),
  emergencyDaysLeft: (game: GameState) => {
    const s = slice(game);
    return s?.emergencyUntil != null ? s.emergencyUntil - game.meta.day : null;
  },
  steps: STEPS,
  year: (game: GameState) => clockApi.getDate(game).year,
};

export type { StepId } from "./data/steps";
