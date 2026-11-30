// localgov: governors and mayors, and the blunt tools for when a state or
// city gets out of hand: curfews, martial law, the national guard.

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext, type Order } from "../../core";
import { charactersApi, type Character } from "../characters";
import { citiesApi } from "../cities";
import { CLOCK_EVENTS } from "../clock";
import { regimeApi } from "../regime";
import { territoryApi } from "../territory";

export type MeasureKind = "curfew" | "martial_law" | "national_guard" | "federal_police" | "city_takeover";

export const MEASURES: Record<MeasureKind, { label: string; crime: number; approval: number; radicalism: number; capital: number; description: string }> = {
  curfew: { label: "Curfew", crime: -0.04, approval: -4, radicalism: 0.02, capital: 3, description: "Everyone off the streets by ten." },
  national_guard: { label: "National Guard", crime: -0.05, approval: -2, radicalism: 0.02, capital: 4, description: "Soldiers on street corners." },
  federal_police: { label: "Federalize the state police", crime: -0.03, approval: -3, radicalism: 0.01, capital: 6, description: "The state's police answer to Washington now." },
  martial_law: { label: "Martial law", crime: -0.1, approval: -12, radicalism: 0.06, capital: 12, description: "The army runs the state. Courts closed, rights suspended." },
  city_takeover: { label: "Take over the city government", crime: -0.02, approval: -8, radicalism: 0.04, capital: 8, description: "The mayor is out. A federal administrator is in." },
};

export interface Governor extends Character {
  party: "D" | "R";
  cooperation: number; // 0 to 1, how willing to work with you
  appointed?: boolean;
}

export interface Measure {
  id: string;
  kind: MeasureKind;
  stateId: string;
  cityId?: string;
  startDay: number;
}

export interface LocalGovState {
  governors: Record<string, Governor>;
  mayors: Record<string, Character & { party: "D" | "R" }>;
  measures: Measure[];
  nextId: number;
}

export type LocalGovOrder =
  | { type: "localgov/work_with"; stateId: string }
  | { type: "localgov/fight"; stateId: string }
  | { type: "localgov/back_rival"; stateId: string }
  | { type: "localgov/replace_governor"; stateId: string }
  | { type: "localgov/impose"; kind: MeasureKind; stateId: string; cityId?: string }
  | { type: "localgov/lift"; measureId: string };

function newGovernor(ctx: ModuleContext, stateId: string, party: "D" | "R", appointed = false): Governor {
  const base = charactersApi.generate(ctx.rng, `gov_${stateId}_${ctx.game.meta.day}`, { ageMin: 42, ageMax: 66 });
  return { ...base, party, cooperation: appointed ? 0.9 : party === "D" ? 0.6 : 0.3, ...(appointed ? { appointed: true } : {}) };
}

function applyMeasure(measure: Measure, ctx: ModuleContext, on: boolean) {
  const info = MEASURES[measure.kind];
  const key = `localgov:${measure.id}`;
  ctx.emit({ type: "population/set_source", payload: { key: `${key}:crime`, target: "crime", stateId: measure.stateId, value: on ? info.crime : 0, label: info.label } });
  ctx.emit({ type: "population/set_source", payload: { key: `${key}:approval`, target: "approval", stateId: measure.stateId, value: on ? info.approval : 0, label: info.label } });
  ctx.emit({ type: "population/set_source", payload: { key: `${key}:radical`, target: "radicalism", stateId: measure.stateId, value: on ? info.radicalism : 0, label: info.label } });
}

function slice(game: GameState) {
  return readSlice<LocalGovState>(game, "localgov");
}

function handle(state: LocalGovState, order: Order, ctx: ModuleContext): LocalGovState {
  const o = order as LocalGovOrder;
  const gov = "stateId" in o ? state.governors[o.stateId] : undefined;
  switch (o.type) {
    case "localgov/work_with":
      if (!gov) break;
      gov.cooperation = Math.min(1, gov.cooperation + 0.15);
      ctx.emit({ type: "executive/spend_capital", payload: { amount: 3, label: `Working with Governor ${gov.name}` } });
      break;
    case "localgov/fight":
      if (!gov) break;
      gov.cooperation = Math.max(0, gov.cooperation - 0.25);
      ctx.emit({ type: "executive/gain_capital", payload: { amount: 1, label: `Picking a fight with Governor ${gov.name}` } });
      ctx.emit({ type: "population/set_source", payload: { key: `localgov:fight:${o.stateId}`, target: "approval", stateId: o.stateId, value: gov.party === "R" ? 1 : -2, label: "Feud with the governor", days: 180 } });
      break;
    case "localgov/back_rival":
      if (!gov) break;
      // pays off at the next election, if the voters go along
      gov.cooperation = Math.max(0, gov.cooperation - 0.3);
      gov.traits = [...gov.traits.filter((t) => t !== "challenged"), "challenged"];
      ctx.emit({ type: "executive/spend_capital", payload: { amount: 5, label: `Backing a rival in ${o.stateId}` } });
      break;
    case "localgov/replace_governor":
      // only a dictator can just remove a governor
      if (!gov || !regimeApi.isDictatorship(ctx.game)) break;
      state.governors[o.stateId] = newGovernor(ctx, o.stateId, "D", true);
      ctx.emit({ type: "population/set_source", payload: { key: `localgov:removed:${o.stateId}`, target: "radicalism", stateId: o.stateId, value: 0.05, label: "Their governor was removed", days: 540 } });
      break;
    case "localgov/impose": {
      const info = MEASURES[o.kind];
      if (!info || !territoryApi.getState(ctx.game, o.stateId)) break;
      if (state.measures.some((m) => m.kind === o.kind && m.stateId === o.stateId)) break;
      if (o.kind === "martial_law" && !regimeApi.canDecree(ctx.game) && (gov?.cooperation ?? 0) < 0.5) {
        ctx.emit({ type: "localgov/refused", payload: { stateId: o.stateId, governor: gov?.name ?? "", kind: o.kind } });
        break;
      }
      const measure: Measure = { id: `measure_${state.nextId++}`, kind: o.kind, stateId: o.stateId, ...(o.cityId ? { cityId: o.cityId } : {}), startDay: ctx.game.meta.day };
      state.measures.push(measure);
      ctx.emit({ type: "executive/spend_capital", payload: { amount: info.capital, label: info.label } });
      if (gov) gov.cooperation = Math.max(0, gov.cooperation - (o.kind === "federal_police" ? 0.3 : 0.1));
      applyMeasure(measure, ctx, true);
      ctx.emit({ type: "localgov/measure_imposed", payload: { kind: o.kind, label: info.label, stateId: o.stateId, stateName: territoryApi.getStateName(ctx.game, o.stateId) } });
      break;
    }
    case "localgov/lift": {
      const measure = state.measures.find((m) => m.id === o.measureId);
      if (!measure) break;
      state.measures = state.measures.filter((m) => m.id !== measure.id);
      applyMeasure(measure, ctx, false);
      break;
    }
  }
  return state;
}

export const localgovModule: GameModule<LocalGovState> = {
  id: "localgov",
  dependsOn: ["territory", "cities", "regime", "clock"],
  initState: ({ game, rng }) => {
    const governors: Record<string, Governor> = {};
    for (const s of territoryApi.getStates(game)) {
      const party: "D" | "R" = rng.chance(0.5 + s.lean * 0.45) ? "D" : "R";
      const base = charactersApi.generate(rng, `gov_${s.id}`, { ageMin: 42, ageMax: 66 });
      governors[s.id] = { ...base, party, cooperation: Math.round((party === "D" ? 0.5 + rng.next() * 0.35 : 0.2 + rng.next() * 0.3) * 100) / 100 };
    }
    const mayors: LocalGovState["mayors"] = {};
    for (const c of citiesApi.getCities(game)) mayors[c.id] = { ...charactersApi.generate(rng, `mayor_${c.id}`, { ageMin: 40, ageMax: 65 }), party: rng.chance(0.7) ? "D" : "R" };
    // a few real big-city mayors on day one // verify
    if (mayors.new_york) mayors.new_york = { ...mayors.new_york, name: "Fiorello La Guardia", party: "R", real: true };
    if (mayors.chicago) mayors.chicago = { ...mayors.chicago, name: "Edward J. Kelly", party: "D", real: true };
    return { governors, mayors, measures: [], nextId: 1 };
  },
  handleOrder: handle,
  onEvent: (state, event: BusEvent, ctx) => {
    const p = event.payload ?? {};
    if (event.type === "elections/held") {
      // governors face the voters too
      const shares = (p.democraticShare ?? {}) as Record<string, number>;
      for (const [stateId, gov] of Object.entries(state.governors)) {
        if (gov.appointed) continue;
        const d = shares[stateId] ?? 0.5;
        const challenged = gov.traits.includes("challenged");
        const keeps = (gov.party === "D" ? d : 1 - d) + (challenged ? -0.08 : 0.04) + ctx.rng.normal(0, 0.06) > 0.5;
        if (!keeps) state.governors[stateId] = newGovernor(ctx, stateId, gov.party === "D" ? "R" : "D");
      }
    }
    if (event.type === "territory/borders_changed") {
      if (p.kind === "merge") delete state.governors[String(p.from)];
      if (p.kind === "split") state.governors[String(p.newId)] = newGovernor(ctx, String(p.newId), ctx.rng.chance(0.5) ? "D" : "R");
    }
    if (event.type === "regime/defiance" && p.kind === "governor") {
      const gov = state.governors[String(p.stateId)];
      if (gov) gov.cooperation = Math.max(0, gov.cooperation - 0.3);
    }
    if (event.type === CLOCK_EVENTS.newYear) for (const g of Object.values(state.governors)) g.age += 1;
    return state;
  },
};

export const localgovApi = {
  isActive: (game: GameState) => slice(game) !== undefined,
  getGovernor: (game: GameState, stateId: string) => slice(game)?.governors[stateId],
  getMayor: (game: GameState, cityId: string) => slice(game)?.mayors[cityId],
  getMeasures: (game: GameState, stateId?: string) => (slice(game)?.measures ?? []).filter((m) => !stateId || m.stateId === stateId),
  measures: MEASURES,
};
