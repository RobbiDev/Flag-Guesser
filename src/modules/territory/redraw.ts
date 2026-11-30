// redrawing the map: rename, move a capital, special zones, merge two states,
// split one, or move counties between them. merges and splits change senate
// and house seats; other modules listen for territory/borders_changed and fix
// their own per-state data.

import type { ModuleContext } from "../../core";
import { TERRITORY_EVENTS } from "./events";
import type { TerritoryState, UsState } from "./state";

export type RedrawRequest =
  | { kind: "rename"; stateId: string; name: string }
  | { kind: "move_capital"; stateId: string; capital: string }
  | { kind: "zone"; stateId: string; zone: "military_district" | "economic_zone" | null }
  | { kind: "merge"; stateId: string; other: string; name?: string }
  | { kind: "split"; stateId: string; name: string; share?: number }
  | { kind: "move_counties"; stateId: string; other: string; share: number };

function weighted(a: number, b: number, wa: number, wb: number) {
  return Math.round(((a * wa + b * wb) / Math.max(1, wa + wb)) * 1000) / 1000;
}

export function redrawValid(state: TerritoryState, request: RedrawRequest): boolean {
  const target = state.states[request.stateId];
  if (!target) return false;
  if (request.kind === "merge" || request.kind === "move_counties") {
    const other = state.states[request.other];
    if (!other || other.id === target.id) return false;
  }
  if (request.kind === "split" && (target.population < 400000 || target.houseSeats < 2)) return false;
  return true;
}

export function applyRedraw(state: TerritoryState, request: RedrawRequest, ctx: ModuleContext): TerritoryState {
  if (!redrawValid(state, request)) return state;
  const target = state.states[request.stateId];
  switch (request.kind) {
    case "rename":
      if (!request.name.trim()) return state;
      target.name = request.name.trim().slice(0, 40);
      break;
    case "move_capital":
      if (!request.capital.trim()) return state;
      target.capital = request.capital.trim().slice(0, 40);
      break;
    case "zone":
      if (request.zone) target.zone = request.zone;
      else delete target.zone;
      break;
    case "merge": {
      const other = state.states[request.other];
      const pa = target.population;
      const pb = other.population;
      target.name = request.name?.trim().slice(0, 40) || `${target.name}-${other.name}`;
      target.urban = weighted(target.urban, other.urban, pa, pb);
      target.lean = weighted(target.lean, other.lean, pa, pb);
      for (const key of ["roads", "rail", "power"] as const) target.infrastructure[key] = weighted(target.infrastructure[key], other.infrastructure[key], pa, pb);
      for (const [good, w] of Object.entries(other.specialties)) target.specialties[good] = Math.round(Math.max(target.specialties[good] ?? 0, w) * 100) / 100;
      target.population = pa + pb;
      target.houseSeats += other.houseSeats;
      // two states become one: two senate seats disappear
      target.senateSeats = target.kind === "territory" && other.kind === "territory" ? 0 : 2;
      if (other.kind === "state") target.kind = "state";
      target.neighbors = [...new Set([...target.neighbors, ...other.neighbors])].filter((n) => n !== target.id && n !== other.id);
      target.mergedFrom = [...(target.mergedFrom ?? []), other.id];
      for (const s of Object.values(state.states)) s.neighbors = [...new Set(s.neighbors.map((n) => (n === other.id ? target.id : n)))].filter((n) => n !== s.id);
      delete state.states[other.id];
      state.order = state.order.filter((id) => id !== other.id);
      state.merged[other.id] = target.id;
      for (const [from, into] of Object.entries(state.merged)) if (into === other.id) state.merged[from] = target.id;
      ctx.emit({ type: TERRITORY_EVENTS.bordersChanged, payload: { kind: "merge", into: target.id, from: other.id, name: target.name, weightInto: pa, weightFrom: pb } });
      return state;
    }
    case "split": {
      const share = Math.max(0.2, Math.min(0.6, request.share ?? 0.4));
      const newId = newStateId(state, target);
      const seats = Math.max(1, Math.round(target.houseSeats * share));
      const fresh: UsState = {
        ...target,
        id: newId,
        name: request.name.trim().slice(0, 40) || `West ${target.name}`,
        capital: `${request.name.trim().split(" ")[0] || "New"} City`,
        population: Math.round(target.population * share),
        houseSeats: seats,
        senateSeats: target.kind === "state" ? 2 : 0,
        neighbors: [target.id, ...target.neighbors],
        specialties: { ...target.specialties },
        infrastructure: { ...target.infrastructure },
        centroid: [target.centroid[0] - 1.2, target.centroid[1]],
        splitFrom: target.id,
      };
      delete fresh.mergedFrom;
      target.population -= fresh.population;
      target.houseSeats -= seats;
      target.neighbors = [...target.neighbors, newId];
      state.states[newId] = fresh;
      state.order.push(newId);
      ctx.emit({ type: TERRITORY_EVENTS.bordersChanged, payload: { kind: "split", from: target.id, newId, share, name: fresh.name, seats } });
      return state;
    }
    case "move_counties": {
      const other = state.states[request.other];
      const share = Math.max(0.05, Math.min(0.4, request.share));
      const people = Math.round(target.population * share);
      const seats = Math.min(target.houseSeats - 1, Math.round(target.houseSeats * share));
      target.population -= people;
      other.population += people;
      target.houseSeats -= Math.max(0, seats);
      other.houseSeats += Math.max(0, seats);
      ctx.emit({ type: TERRITORY_EVENTS.bordersChanged, payload: { kind: "move_counties", from: target.id, into: other.id, share, seats: Math.max(0, seats) } });
      return state;
    }
  }
  ctx.emit({ type: TERRITORY_EVENTS.bordersChanged, payload: { kind: request.kind, states: [request.stateId] } });
  return state;
}

function newStateId(state: TerritoryState, parent: UsState): string {
  for (let n = 2; n < 10; n++) {
    const id = `${parent.id}${n}`;
    if (!state.states[id]) return id;
  }
  return `${parent.id}X`;
}
