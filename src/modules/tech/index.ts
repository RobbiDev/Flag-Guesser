// tech: research points from universities and money, one project at a time

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { citiesApi } from "../cities";
import { tilesApi } from "../tiles";
import { clockApi } from "../clock";
import { TECHS, TECHS_BY_ID, type Tech } from "./data/techs";

export interface TechState {
  researched: string[];
  current: string | null;
  progress: number; // points toward current
  budget: number; // millions a year for research
  stolen: number; // points from spies, used on the next tech
  log: Array<{ day: number; text: string }>;
}

export type TechOrder =
  | { type: "tech/research"; techId: string }
  | { type: "tech/set_budget"; value: number }
  | { type: "tech/dev_unlock"; techId: string };

// research points per day
export function researchRate(game: GameState, state: TechState): number {
  const universities = (citiesApi.isActive(game) ? citiesApi.universities(game) : 8) + (tilesApi.isActive(game) ? tilesApi.universities(game) : 0);
  const bonus = bonusOf(state, "research");
  return (0.15 + universities * 0.03 + state.budget / 300) * (1 + bonus);
}

// teching ahead of history costs more
export function techCost(game: GameState, tech: Tech): number {
  const year = clockApi.getDate(game).year;
  return Math.round(tech.cost * (1 + Math.max(0, tech.year - year) * 0.25));
}

function bonusOf(state: TechState, key: string): number {
  let total = 0;
  for (const id of state.researched) for (const e of TECHS_BY_ID[id]?.effects ?? []) if (e.kind === "bonus" && e.key === key) total += e.value;
  return total;
}

function finish(state: TechState, tech: Tech, ctx: ModuleContext) {
  state.researched.push(tech.id);
  state.current = null;
  state.progress = 0;
  state.log.push({ day: ctx.game.meta.day, text: `Researched ${tech.name}` });
  for (const effect of tech.effects) {
    if (effect.kind === "growth") ctx.emit({ type: "economy/temp_modifier", payload: { target: "growth", value: effect.value, days: 36500, source: `tech:${tech.id}`, label: tech.name } });
    if (effect.kind === "capacity") ctx.emit({ type: "economy/temp_modifier", payload: { target: "capacity", good: effect.good, value: effect.value, days: 36500, source: `tech:${tech.id}`, label: tech.name } });
    if (effect.kind === "approval") ctx.emit({ type: "population/set_source", payload: { key: `tech:${tech.id}`, target: "approval", group: effect.group, value: effect.value, label: tech.name } });
  }
  ctx.emit({ type: "tech/researched", payload: { techId: tech.id, name: tech.name } });
}

function tickTech(state: TechState, ctx: ModuleContext): TechState {
  if (!state.current) return state;
  const tech = TECHS_BY_ID[state.current];
  if (!tech) return state;
  state.progress = Math.round((state.progress + researchRate(ctx.game, state) + state.stolen) * 1000) / 1000;
  state.stolen = 0;
  if (state.progress >= techCost(ctx.game, tech)) finish(state, tech, ctx);
  if (ctx.game.meta.day % 30 === 0) ctx.emit({ type: "economy/set_external_line", payload: { line: "research", value: state.budget, label: "Federal research" } });
  return state;
}

function onTechEvent(state: TechState, event: BusEvent): TechState {
  // stolen blueprints: a head start on whatever we're working on next
  if (event.type === "tech/stolen") state.stolen += Number(event.payload?.amount ?? 0) * 60;
  return state;
}

export function available(state: TechState, tech: Tech): boolean {
  return !state.researched.includes(tech.id) && tech.requires.every((r) => state.researched.includes(r));
}

function handleTechOrder(state: TechState, order: Order, ctx: ModuleContext): TechState {
  const o = order as TechOrder;
  switch (o.type) {
    case "tech/research": {
      const tech = TECHS_BY_ID[o.techId];
      if (tech && available(state, tech) && state.current !== tech.id) {
        // switching keeps half of what you'd put in
        state.progress = Math.round(state.progress * 0.5 * 1000) / 1000;
        state.current = tech.id;
      }
      break;
    }
    case "tech/set_budget":
      if (Number.isFinite(o.value)) state.budget = Math.max(0, Math.min(500, Math.round(o.value)));
      break;
    case "tech/dev_unlock": {
      const tech = TECHS_BY_ID[o.techId];
      if (tech && !state.researched.includes(tech.id)) finish(state, tech, ctx);
      break;
    }
  }
  return state;
}

function slice(game: GameState) {
  return readSlice<TechState>(game, "tech");
}

export const techModule: GameModule<TechState> = {
  id: "tech",
  dependsOn: ["cities", "clock"],
  // the us already has carriers, monoplane fighters on the drawing board and network radio
  initState: () => ({ researched: ["carrier_doctrine", "network_radio", "hydroelectric"], current: "machine_tools", progress: 0, budget: 10, stolen: 0, log: [] }),
  handleOrder: handleTechOrder,
  tick: tickTech,
  onEvent: onTechEvent,
};

export const techApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  // with the tech module off, nothing is locked
  has: (game: GameState, id: string) => slice(game)?.researched.includes(id) ?? true,
  isUnlocked(game: GameState, key: string): boolean {
    const state = slice(game);
    if (!state) return true;
    const gate = TECHS.find((t) => t.effects.some((e) => e.kind === "unlock" && e.key === key));
    return !gate || state.researched.includes(gate.id);
  },
  getBonus(game: GameState, key: string): number {
    const state = slice(game);
    return state ? bonusOf(state, key) : 0;
  },
  getState: (game: GameState) => slice(game),
  rate: (game: GameState) => {
    const state = slice(game);
    return state ? researchRate(game, state) : 0;
  },
  cost: (game: GameState, tech: Tech) => techCost(game, tech),
  available: (game: GameState, tech: Tech) => {
    const state = slice(game);
    return state ? available(state, tech) : false;
  },
  techs: TECHS,
  byId: TECHS_BY_ID,
};

export type { Tech, Branch } from "./data/techs";
