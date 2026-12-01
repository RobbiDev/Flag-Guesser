// turning event effects (data) into requests other modules handle

import type { GameState, ModuleContext } from "../../core";
import { economyApi, type Good } from "../economy";
import { populationApi } from "../population";
import type { GroupId } from "../policy";
import { territoryApi } from "../territory";
import { diplomacyApi } from "../diplomacy";
import type { EventEffect } from "./data/schema";

export function applyEffects(ctx: ModuleContext, effects: EventEffect[], stateId: string | undefined, label: string, key: string, vars: Record<string, string> = {}) {
  effects.forEach((effect, index) => {
    const scopeState = effect.scope === "state" ? stateId : undefined;
    const sourceKey = `event:${key}:${index}`;
    const text = effect.label ?? label;
    const value = effect.value ?? 0;
    switch (effect.kind) {
      case "approval":
      case "radicalism":
      case "crime":
        if (effect.days) {
          ctx.emit({ type: "population/set_source", payload: { key: sourceKey, target: effect.kind, value, label: text, group: effect.group, stateId: scopeState, days: effect.days } });
        } else {
          ctx.emit({ type: "population/adjust", payload: { target: effect.kind, value, group: effect.group, stateId: scopeState } });
        }
        break;
      case "stability":
        ctx.emit({ type: "population/set_source", payload: { key: sourceKey, target: "radicalism", value: -value / 130, label: text, days: effect.days ?? 180 } });
        break;
      case "money":
        ctx.emit({ type: "economy/adjust_treasury", payload: { amount: value, label: text } });
        break;
      case "unemployment":
        ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", stateId: scopeState, value, days: effect.days ?? 90, source: sourceKey, label: text } });
        break;
      case "capacity":
        ctx.emit({ type: "economy/temp_modifier", payload: { target: "capacity", stateId: scopeState, good: effect.good, value, days: effect.days ?? 90, source: sourceKey, label: text } });
        break;
      case "slump":
        ctx.emit({ type: "economy/shock", payload: { slump: value } });
        break;
      case "capital":
        ctx.emit({ type: value >= 0 ? "executive/gain_capital" : "executive/spend_capital", payload: { amount: Math.abs(value), label: text } });
        break;
      case "law":
        ctx.emit({ type: "policy/enact", payload: { lawId: effect.lawId, level: effect.level, how: "event" } });
        break;
      case "bill":
        ctx.emit({ type: "congress/introduce_special", payload: { specialId: effect.specialId, title: text, days: effect.days ?? 10 } });
        break;
      case "infrastructure":
        if (scopeState) ctx.emit({ type: "territory/improve_infrastructure", payload: { stateId: scopeState, [effect.key ?? "roads"]: value } });
        break;
      case "population":
        if (scopeState) ctx.emit({ type: "territory/population_shift", payload: { stateId: scopeState, people: value } });
        break;
      case "secretary_died":
        ctx.emit({ type: "departments/secretary_died", payload: { deptId: effect.deptId } });
        break;
      case "member_died":
        ctx.emit({ type: "congress/member_died", payload: { role: effect.role } });
        break;
      case "opinion":
        ctx.emit({ type: "diplomacy/adjust_opinion", payload: { country: (effect.country ?? "").replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? name), value, label: text } });
        break;
      case "tension":
        ctx.emit({ type: "diplomacy/adjust_tension", payload: { value, label: text } });
        break;
      case "emit": {
        if (!effect.type) break;
        // string payload values can use {vars}, like "{deptId}"
        const payload: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(effect.payload ?? {})) payload[k] = typeof v === "string" ? v.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? name) : v;
        if (scopeState && payload.stateId === undefined) payload.stateId = scopeState;
        ctx.emit({ type: effect.type, payload });
        break;
      }
    }
  });
}

// a short readable line for an effect, shown under each option
export function describeEffect(game: GameState, effect: EventEffect, stateId?: string, vars: Record<string, string> = {}): string {
  const where = effect.scope === "state" && stateId ? ` in ${territoryApi.getStateName(game, stateId)}` : "";
  const v = effect.value ?? 0;
  const sign = v > 0 ? "+" : "";
  const group = effect.group ? populationApi.groupLabel(effect.group as GroupId) : "Everyone";
  switch (effect.kind) {
    case "approval": return `${group} approval ${sign}${v}${where}`;
    case "radicalism": return `${group} radicalism ${sign}${Math.round(v * 100)}${where}`;
    case "crime": return `Crime ${sign}${Math.round(v * 100)}${where}`;
    case "stability": return `Stability ${sign}${v}`;
    case "money": return `${v < 0 ? "Costs" : "Brings in"} $${Math.abs(v)}M`;
    case "unemployment": return `Unemployment ${sign}${(v * 100).toFixed(1)} pts${where}`;
    case "capacity": return `${economyApi.goodLabel((effect.good ?? "food") as Good)} output ${sign}${Math.round(v * 100)}%${where}`;
    case "slump": return v > 0 ? "Deepens the Depression" : "Eases the Depression";
    case "capital": return `Political capital ${sign}${v}`;
    case "law": return `Changes a law`;
    case "bill": return `Sends a bill to Congress`;
    case "infrastructure": return `${effect.key ?? "roads"} ${sign}${Math.round(v * 100)}${where}`;
    case "opinion": {
      // name the country: one choice can move several countries' opinions
      const id = (effect.country ?? "").replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
      const name = id ? diplomacyApi.getCountryName(game, id) : "";
      return `${name ? `${name}${name.endsWith("s") ? "'" : "'s"}` : "Their"} opinion of us ${sign}${v}`;
    }
    case "tension": return `World tension ${sign}${v}`;
    default: return "";
  }
}
