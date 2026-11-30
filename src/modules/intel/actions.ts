// covert actions. every one can go wrong, and getting caught is a diplomatic incident.

import type { ModuleContext } from "../../core";
import { diplomacyApi } from "../diplomacy";
import type { IntelState } from "./state";

export interface CovertInfo {
  id: string;
  label: string;
  needs: number; // network strength
  cost: number; // millions
  exposure: number; // risk of getting caught
  description: string;
}

export const COVERT: CovertInfo[] = [
  { id: "propaganda", label: "Propaganda", needs: 0.2, cost: 5, exposure: 0.08, description: "Radio, newspapers and pamphlets. Shifts how their people see us." },
  { id: "fund_opposition", label: "Fund the opposition", needs: 0.3, cost: 12, exposure: 0.18, description: "Money for the other side. Weakens the government." },
  { id: "sabotage", label: "Sabotage", needs: 0.4, cost: 15, exposure: 0.3, description: "Hit factories, rail yards and depots." },
  { id: "steal_tech", label: "Steal technology", needs: 0.45, cost: 10, exposure: 0.22, description: "Blueprints, formulas, prototypes." },
];

export const COVERT_BY_ID: Record<string, CovertInfo> = Object.fromEntries(COVERT.map((c) => [c.id, c]));

export function exposeNetwork(intel: IntelState, country: string, reason: string, ctx: ModuleContext) {
  const network = intel.networks[country];
  if (network) {
    network.strength = Math.round(network.strength * 0.3 * 1000) / 1000;
    network.exposure = 0;
  }
  const name = diplomacyApi.getCountryName(ctx.game, country);
  intel.log.push({ day: ctx.game.meta.day, text: `Burned in ${name}: ${reason}` });
  ctx.emit({ type: "intel/exposed", payload: { country, countryName: name, reason, headline: `AMERICAN SPY RING EXPOSED IN ${name.toUpperCase()}` } });
}

export function runCovert(intel: IntelState, actionId: string, country: string, ctx: ModuleContext): void {
  const info = COVERT_BY_ID[actionId];
  const network = intel.networks[country];
  const target = diplomacyApi.getCountry(ctx.game, country);
  if (!info || !network || !target || network.strength < info.needs) return;
  ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -info.cost, label: "Classified" } });
  const success = ctx.rng.chance(Math.max(0.1, Math.min(0.9, 0.4 + network.strength * 0.5 - target.stability * 0.2)));
  const name = target.name;
  if (success) {
    switch (actionId) {
      case "propaganda":
        ctx.emit({ type: "diplomacy/adjust_opinion", payload: { country, value: 6, label: "Friendly voices on their radio" } });
        ctx.emit({ type: "diplomacy/country_change", payload: { country, stability: -0.02 } });
        break;
      case "fund_opposition":
        ctx.emit({ type: "diplomacy/country_change", payload: { country, stability: -0.08 } });
        break;
      case "sabotage":
        ctx.emit({ type: "diplomacy/country_change", payload: { country, gdpFactor: -0.02 } });
        ctx.emit({ type: "diplomacy/army_change", payload: { country, factor: -0.02 } });
        break;
      case "steal_tech":
        ctx.emit({ type: "tech/stolen", payload: { country, amount: 0.25 + network.strength * 0.3 } });
        break;
    }
    intel.log.push({ day: ctx.game.meta.day, text: `${info.label} in ${name} worked` });
  } else {
    intel.log.push({ day: ctx.game.meta.day, text: `${info.label} in ${name} fizzled` });
  }
  // the bolder the job, the likelier someone talks
  const caught = ctx.rng.chance(info.exposure * (success ? 1 : 1.6) * (1 - network.strength * 0.4));
  network.exposure = Math.min(1, network.exposure + info.exposure * 0.5);
  if (caught) exposeNetwork(intel, country, `${info.label.toLowerCase()} gone wrong`, ctx);
}
