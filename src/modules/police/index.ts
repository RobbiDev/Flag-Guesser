// police: federal, state and city forces. budget, training, equipment,
// corruption and a style that trades crime for anger.

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { charactersApi, type Character } from "../characters";
import { CLOCK_EVENTS } from "../clock";
import { populationApi } from "../population";
import { territoryApi } from "../territory";

export type PoliceStyle = "community" | "standard" | "tough" | "paramilitary";

export const STYLES: Record<PoliceStyle, { label: string; crime: number; radical: number; description: string }> = {
  community: { label: "Community", crime: 0.75, radical: -0.01, description: "Beat cops who know the neighborhood. Slow on crime, easy on tempers." },
  standard: { label: "Standard", crime: 1, radical: 0, description: "The usual." },
  tough: { label: "Tough", crime: 1.35, radical: 0.025, description: "Night sticks and no questions. Crime drops, tempers rise." },
  paramilitary: { label: "Paramilitary", crime: 1.7, radical: 0.06, description: "Armored cars and machine guns. Riots get crushed, and more of them start." },
};

export interface StateForce {
  budget: number; // 0 to 5
  corruption: number; // 0 to 1
  chief: Character;
}

export interface PoliceState {
  style: PoliceStyle;
  federal: { budget: number; training: number; equipment: number; corruption: number };
  states: Record<string, StateForce>;
}

export type PoliceOrder =
  | { type: "police/set_style"; style: PoliceStyle }
  | { type: "police/set_federal"; field: "budget" | "training" | "equipment"; value: number }
  | { type: "police/set_state_budget"; stateId: string; value: number }
  | { type: "police/purge"; stateId: string }
  | { type: "police/replace_chief"; stateId: string };

function strength(state: PoliceState, stateId: string, cityPolice: number): number {
  const local = state.states[stateId];
  if (!local) return 0;
  const federal = (Math.min(state.federal.budget, 120) / 120) * 0.3 + state.federal.training * 0.15 + state.federal.equipment * 0.15;
  return Math.max(0, (federal + local.budget * 0.12 + cityPolice * 0.05) * (1 - local.corruption * 0.8) * (1 - state.federal.corruption * 0.3));
}

function monthly(state: PoliceState, ctx: ModuleContext) {
  const game = ctx.game;
  const style = STYLES[state.style];
  let grants = state.federal.budget;
  for (const stateId of territoryApi.getStateIds(game)) {
    const local = (state.states[stateId] ??= { budget: 2, corruption: 0.15, chief: charactersApi.generate(ctx.rng, `chief_${stateId}`) });
    grants += local.budget * 2;
    const s = strength(state, stateId, 0);
    ctx.emit({ type: "population/set_source", payload: { key: `police:${stateId}`, target: "crime", stateId, value: Math.round(-s * 0.05 * style.crime * 1000) / 1000, label: `Police (${style.label.toLowerCase()})` } });
    for (const group of ["industrial_workers", "unemployed", "youth"] as const) {
      ctx.emit({ type: "population/set_source", payload: { key: `police:${stateId}:${group}`, target: "radicalism", group, stateId, value: style.radical, label: `${style.label} policing` } });
    }
    // underfunded departments go crooked, and the chief matters
    local.corruption = Math.round(Math.max(0, Math.min(1, local.corruption + (2 - local.budget) * 0.004 + (local.chief.ambition - 0.5) * 0.004 + ctx.rng.normal(0, 0.006))) * 1000) / 1000;
    if (local.corruption > 0.38 && ctx.rng.chance(0.03)) ctx.emit({ type: "police/scandal", payload: { stateId, chief: local.chief.name } });
    if (local.budget <= 1 && ctx.rng.chance(0.02)) ctx.emit({ type: "police/strike", payload: { stateId } });
    const urban = territoryApi.getState(game, stateId)?.urban ?? 0;
    const shootingRisk = (state.style === "paramilitary" ? 0.012 : state.style === "tough" ? 0.005 : 0.001) * urban;
    if (ctx.rng.chance(shootingRisk)) ctx.emit({ type: "police/shooting", payload: { stateId, radicalism: populationApi.getStateRadicalism(game, stateId) } });
  }
  ctx.emit({ type: "economy/set_external_line", payload: { line: "police_grants", value: Math.round(Math.max(0, grants - 100)), label: "Police (above 1936)" } });
}

function slice(game: GameState) {
  return readSlice<PoliceState>(game, "police");
}

export const policeModule: GameModule<PoliceState> = {
  id: "police",
  dependsOn: ["population", "territory", "clock"],
  initState: ({ game, rng }) => {
    const states: Record<string, StateForce> = {};
    for (const id of territoryApi.getStateIds(game)) states[id] = { budget: 2, corruption: Math.round((0.1 + rng.next() * 0.15) * 1000) / 1000, chief: charactersApi.generate(rng, `chief_${id}`, { ageMin: 44, ageMax: 64 }) };
    return { style: "standard", federal: { budget: 40, training: 0.5, equipment: 0.4, corruption: 0.05 }, states };
  },
  handleOrder: (state, order: Order, ctx) => {
    const o = order as PoliceOrder;
    switch (o.type) {
      case "police/set_style":
        if (STYLES[o.style]) state.style = o.style;
        break;
      case "police/set_federal":
        if (o.field === "budget" && Number.isFinite(o.value)) state.federal.budget = Math.max(0, Math.min(300, Math.round(o.value)));
        if ((o.field === "training" || o.field === "equipment") && Number.isFinite(o.value)) {
          const next = Math.max(0, Math.min(1, o.value));
          if (next > state.federal[o.field]) ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -Math.round((next - state.federal[o.field]) * 60), label: `Police ${o.field}` } });
          state.federal[o.field] = next;
        }
        break;
      case "police/set_state_budget":
        if (state.states[o.stateId] && Number.isFinite(o.value)) state.states[o.stateId].budget = Math.max(0, Math.min(5, Math.round(o.value)));
        break;
      case "police/purge": {
        const local = state.states[o.stateId];
        if (!local) break;
        local.corruption = Math.max(0, local.corruption - 0.2);
        ctx.emit({ type: "executive/spend_capital", payload: { amount: 3, label: "Police purge" } });
        ctx.emit({ type: "population/set_source", payload: { key: `police:purge:${o.stateId}`, target: "crime", stateId: o.stateId, value: 0.02, label: "Police shake-up", days: 90 } });
        break;
      }
      case "police/replace_chief":
        if (state.states[o.stateId]) state.states[o.stateId].chief = charactersApi.generate(ctx.rng, `chief_${o.stateId}_${ctx.game.meta.day}`, { ageMin: 40, ageMax: 60 });
        break;
    }
    return state;
  },
  onEvent: (state, event: BusEvent, ctx) => {
    if (event.type === CLOCK_EVENTS.newMonth) monthly(state, ctx);
    if (event.type === "territory/borders_changed" && event.payload?.kind === "merge") delete state.states[String(event.payload.from)];
    if (event.type === "police/purge_event" && event.payload?.stateId) {
      const local = state.states[String(event.payload.stateId)];
      if (local) {
        local.corruption = Math.max(0, local.corruption - 0.25);
        local.chief = charactersApi.generate(ctx.rng, `chief_${event.payload.stateId}_${ctx.game.meta.day}`, { ageMin: 40, ageMax: 60 });
      }
    }
    return state;
  },
};

export const policeApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getState: (game: GameState) => slice(game),
  getStyle: (game: GameState): PoliceStyle => slice(game)?.style ?? "standard",
  getStateForce: (game: GameState, stateId: string) => slice(game)?.states[stateId],
  strength: (game: GameState, stateId: string) => {
    const s = slice(game);
    return s ? strength(s, stateId, 0) : 0.3;
  },
  styles: STYLES,
};

