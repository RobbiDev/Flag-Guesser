// economy orders: the corporate tax, budget lines and difficulty.
// income tax and tariffs are laws (see the policy module).

import type { BusEvent, ModuleContext, Order } from "../../core";
import { GOODS, type Good } from "./data/goods";
import { ECONOMY_EVENTS } from "./events";
import { computeBudget } from "./model";
import type { Difficulty, EconomyState, TempModifier } from "./state";

export type EconomyOrder =
  | { type: "economy/set_tax"; tax: "corporate"; rate: number }
  | { type: "economy/set_spending"; line: string; value: number }
  | { type: "economy/set_difficulty"; difficulty: Difficulty }
  | { type: "economy/dev_add_money"; amount: number };

export function handleEconomyOrder(econ: EconomyState, order: Order, ctx: ModuleContext): EconomyState {
  const o = order as EconomyOrder;
  switch (o.type) {
    case "economy/set_tax":
      if (o.tax === "corporate" && Number.isFinite(o.rate)) econ.corporateTaxRate = Math.max(0, Math.min(0.6, o.rate));
      break;
    case "economy/set_spending":
      if (o.line in econ.baseSpending && Number.isFinite(o.value)) econ.baseSpending[o.line] = Math.max(0, Math.round(o.value));
      break;
    case "economy/set_difficulty":
      if (["easy", "normal", "hard"].includes(o.difficulty)) econ.difficulty = o.difficulty;
      if (o.difficulty === "easy") econ.treasury += 1500;
      break;
    case "economy/dev_add_money":
      if (Number.isFinite(o.amount)) econ.treasury += o.amount;
      break;
  }
  econ.budget = computeBudget(ctx.game, econ);
  return econ;
}

// a state was merged, split or lost counties: move jobs and factories with it
function redrawEconomy(econ: EconomyState, p: Record<string, unknown>) {
  const kind = String(p.kind);
  if (kind === "merge") {
    const into = econ.states[String(p.into)];
    const from = econ.states[String(p.from)];
    if (!into || !from) return;
    const total = into.laborForce + from.laborForce;
    into.unemployment = Math.round(((into.unemployment * into.laborForce + from.unemployment * from.laborForce) / Math.max(1, total)) * 100000) / 100000;
    into.laborForce = total;
    for (const good of GOODS) {
      into.capacity[good] = Math.round((into.capacity[good] + from.capacity[good]) * 1000) / 1000;
      into.production[good] = Math.round((into.production[good] + from.production[good]) * 1000) / 1000;
    }
    into.output += from.output;
    delete econ.states[String(p.from)];
  }
  if (kind === "split" || kind === "move_counties") {
    const parent = econ.states[String(p.from)];
    if (!parent) return;
    const share = Number(p.share ?? 0.3);
    const targetId = kind === "split" ? String(p.newId) : String(p.into);
    const target = econ.states[targetId] ?? { ...structuredClone(parent), laborForce: 0, output: 0, capacity: { ...parent.capacity }, production: { ...parent.production }, shortage: { ...parent.shortage } };
    if (!econ.states[targetId]) for (const good of GOODS) { target.capacity[good] = 0; target.production[good] = 0; }
    const moved = Math.round(parent.laborForce * share);
    target.unemployment = econ.states[targetId] ? Math.round(((target.unemployment * target.laborForce + parent.unemployment * moved) / Math.max(1, target.laborForce + moved)) * 100000) / 100000 : parent.unemployment;
    target.laborForce += moved;
    parent.laborForce -= moved;
    for (const good of GOODS) {
      const cap = parent.capacity[good] * share;
      target.capacity[good] = Math.round((target.capacity[good] + cap) * 1000) / 1000;
      parent.capacity[good] = Math.round((parent.capacity[good] - cap) * 1000) / 1000;
    }
    econ.states[targetId] = target;
  }
}

export function onEconomyEvent(econ: EconomyState, event: BusEvent, ctx: ModuleContext): EconomyState {
  const p = event.payload ?? {};
  const day = ctx.game.meta.day;
  switch (event.type) {
    case ECONOMY_EVENTS.adjustTreasury:
      econ.treasury += Number(p.amount ?? 0);
      break;
    case ECONOMY_EVENTS.tempModifier: {
      const modifier: TempModifier = {
        target: p.target as TempModifier["target"],
        stateId: p.stateId as string | undefined,
        good: p.good as Good | undefined,
        value: Number(p.value ?? 0),
        source: String(p.source ?? event.source),
        label: String(p.label ?? event.source),
        untilDay: day + Number(p.days ?? 30),
      };
      if (modifier.stateId === undefined) delete modifier.stateId;
      if (modifier.good === undefined) delete modifier.good;
      econ.tempModifiers.push(modifier);
      break;
    }
    case ECONOMY_EVENTS.setExternalLine: {
      const line = String(p.line);
      const value = Number(p.value ?? 0);
      if (value <= 0) delete econ.externalSpending[line];
      else econ.externalSpending[line] = { value: Math.round(value * 10) / 10, label: String(p.label ?? line) };
      econ.budget = computeBudget(ctx.game, econ);
      break;
    }
    case ECONOMY_EVENTS.addCapacity: {
      const local = econ.states[String(p.stateId)];
      const good = p.good as Good;
      if (local && GOODS.includes(good)) local.capacity[good] = Math.max(0, Math.round((local.capacity[good] + Number(p.amount ?? 0)) * 1000) / 1000);
      break;
    }
    case ECONOMY_EVENTS.shock:
      econ.slump = Math.max(0, econ.slump + Number(p.slump ?? 0));
      break;
    case ECONOMY_EVENTS.setExtraDemand: {
      const good = p.good as Good;
      if (GOODS.includes(good)) econ.extraDemand[good] = Math.max(0, Number(p.value ?? 0));
      break;
    }
    case "territory/borders_changed":
      redrawEconomy(econ, p);
      break;
    case ECONOMY_EVENTS.setImportAvailability:
      econ.importAvailability = Math.max(0, Math.min(1, Number(p.value ?? 1)));
      break;
  }
  return econ;
}
