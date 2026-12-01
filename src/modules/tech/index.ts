// tech: research slots, hoi style. each slot works on one tech at the national research rate;
// a country starts with a few slots and gains one for each research lab or national research center it builds

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { citiesApi } from "../cities";
import { tilesApi } from "../tiles";
import { clockApi } from "../clock";
import { TECHS, TECHS_BY_ID, type Tech } from "./data/techs";

export interface Slot { techId: string | null; progress: number }
export interface TechState {
  researched: string[];
  slots: Slot[]; // the research slots (their count follows baseSlots plus the facilities built)
  baseSlots: number; // slots the country starts with
  budget: number; // millions a year for research
  stolen: number; // points from spies, used on the next tech
  log: Array<{ day: number; text: string }>;
}

export type TechOrder =
  | { type: "tech/research"; techId: string; slot?: number }
  | { type: "tech/clear_slot"; slot: number }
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

export const MAX_SLOTS = 6;
// slots: what the country started with, plus one per research lab and national research center built
export function slotCount(game: GameState, state: TechState): number {
  return Math.min(MAX_SLOTS, state.baseSlots + (tilesApi.isActive(game) ? tilesApi.researchFacilities(game) : 0));
}
function fitSlots(game: GameState, state: TechState) {
  // saves from before slots: one slot with whatever was being researched
  const old = state as TechState & { current?: string | null; progress?: number };
  if (!state.slots) { state.slots = [{ techId: old.current ?? null, progress: old.progress ?? 0 }]; delete old.current; delete old.progress; }
  state.baseSlots ??= 3;
  const n = slotCount(game, state);
  while (state.slots.length < n) state.slots.push({ techId: null, progress: 0 });
  // lose a facility: the last slots go (their work is lost)
  if (state.slots.length > n) state.slots.length = n;
}

function finish(state: TechState, tech: Tech, ctx: ModuleContext) {
  state.researched.push(tech.id);
  for (const slot of state.slots) if (slot.techId === tech.id) { slot.techId = null; slot.progress = 0; }
  state.log.push({ day: ctx.game.meta.day, text: `Researched ${tech.name}` });
  for (const effect of tech.effects) {
    if (effect.kind === "growth") ctx.emit({ type: "economy/temp_modifier", payload: { target: "growth", value: effect.value, days: 36500, source: `tech:${tech.id}`, label: tech.name } });
    if (effect.kind === "capacity") ctx.emit({ type: "economy/temp_modifier", payload: { target: "capacity", good: effect.good, value: effect.value, days: 36500, source: `tech:${tech.id}`, label: tech.name } });
    if (effect.kind === "approval") ctx.emit({ type: "population/set_source", payload: { key: `tech:${tech.id}`, target: "approval", group: effect.group, value: effect.value, label: tech.name } });
  }
  ctx.emit({ type: "tech/researched", payload: { techId: tech.id, name: tech.name } });
}

function tickTech(state: TechState, ctx: ModuleContext): TechState {
  fitSlots(ctx.game, state);
  const rate = researchRate(ctx.game, state);
  for (const slot of state.slots) {
    const tech = slot.techId ? TECHS_BY_ID[slot.techId] : undefined;
    if (!tech) continue;
    // stolen blueprints go to the first slot that's working
    slot.progress = Math.round((slot.progress + rate + state.stolen) * 1000) / 1000;
    state.stolen = 0;
    if (slot.progress >= techCost(ctx.game, tech)) finish(state, tech, ctx);
  }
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
      fitSlots(ctx.game, state);
      const tech = TECHS_BY_ID[o.techId];
      if (!tech || !available(state, tech) || state.slots.some((s) => s.techId === tech.id)) break;
      // the slot asked for, or the first free one
      const i = o.slot !== undefined ? Number(o.slot) : state.slots.findIndex((s) => !s.techId);
      const slot = state.slots[i];
      if (!slot) break;
      // switching a slot keeps half of what was put in
      slot.progress = slot.techId ? Math.round(slot.progress * 0.5 * 1000) / 1000 : 0;
      slot.techId = tech.id;
      break;
    }
    case "tech/clear_slot": {
      const slot = state.slots[Number(o.slot)];
      if (slot) { slot.techId = null; slot.progress = 0; }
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
  // the us starts with three slots; carriers, network radio and big hydroelectric are done
  initState: ({ scenario }) => {
    const baseSlots = Number((scenario.data as Record<string, unknown>).researchSlots ?? 3);
    const slots: Slot[] = Array.from({ length: baseSlots }, () => ({ techId: null, progress: 0 }));
    slots[0].techId = "machine_tools";
    return { researched: ["carrier_doctrine", "network_radio", "hydroelectric"], slots, baseSlots, budget: 10, stolen: 0, log: [] };
  },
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
  // the slots, padded to what the country has right now (a new lab shows before the next day)
  slots(game: GameState): Slot[] {
    const state = slice(game);
    if (!state?.slots) return [];
    const n = slotCount(game, state), out = state.slots.slice(0, n);
    while (out.length < n) out.push({ techId: null, progress: 0 });
    return out;
  },
  maxSlots: MAX_SLOTS,
  // how many days a tech would take in a slot at today's rate
  daysLeft(game: GameState, tech: Tech, progress = 0) {
    const state = slice(game);
    const rate = state ? researchRate(game, state) : 0;
    return Math.max(1, Math.ceil((techCost(game, tech) - progress) / Math.max(0.01, rate)));
  },
  available: (game: GameState, tech: Tech) => {
    const state = slice(game);
    return state ? available(state, tech) : false;
  },
  techs: TECHS,
  byId: TECHS_BY_ID,
};

export type { Tech, Branch } from "./data/techs";
