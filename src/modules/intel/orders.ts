import type { ModuleContext, Order } from "../../core";
import { diplomacyApi } from "../diplomacy";
import { runCovert } from "./actions";
import type { AgencyId, IntelState } from "./state";
import { foundOss, investigate } from "./tick";

export type IntelOrder =
  | { type: "intel/build_network"; country: string }
  | { type: "intel/stop_network"; country: string }
  | { type: "intel/covert"; action: string; country: string }
  | { type: "intel/set_budget"; agency: AgencyId; value: number }
  | { type: "intel/set_oversight"; agency: AgencyId; value: number }
  | { type: "intel/set_surveillance"; on: boolean }
  | { type: "intel/sweep" }
  | { type: "intel/found_oss" }
  | { type: "intel/investigate_plot"; plotId: string }
  | { type: "intel/dev_plant_mole"; country: string };

export function handleIntelOrder(intel: IntelState, order: Order, ctx: ModuleContext): IntelState {
  const o = order as IntelOrder;
  const day = ctx.game.meta.day;
  switch (o.type) {
    case "intel/build_network": {
      if (o.country === "USA" || !diplomacyApi.getCountry(ctx.game, o.country)) break;
      const existing = intel.networks[o.country];
      if (existing) existing.building = true;
      else intel.networks[o.country] = { country: o.country, strength: 0, building: true, exposure: 0 };
      break;
    }
    case "intel/stop_network":
      if (intel.networks[o.country]) intel.networks[o.country].building = false;
      break;
    case "intel/covert":
      runCovert(intel, o.action, o.country, ctx);
      break;
    case "intel/set_budget": {
      const agency = intel.agencies[o.agency];
      if (agency?.founded && Number.isFinite(o.value)) agency.budget = Math.max(1, Math.min(300, Math.round(o.value)));
      break;
    }
    case "intel/set_oversight": {
      const agency = intel.agencies[o.agency];
      if (agency && Number.isFinite(o.value)) agency.oversight = Math.max(0, Math.min(1, o.value));
      break;
    }
    case "intel/set_surveillance":
      intel.surveillance = !!o.on;
      break;
    case "intel/sweep": {
      // a big mole hunt: costs money and morale, finds people
      ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -5, label: "Counterintelligence sweep" } });
      for (const mole of intel.moles.filter((m) => !m.found)) {
        if (ctx.rng.chance(0.4 + intel.agencies.fbi.capability * 0.4)) {
          mole.found = true;
          ctx.emit({ type: "intel/mole_found", payload: { moleId: mole.id, country: mole.country, countryName: diplomacyApi.getCountryName(ctx.game, mole.country), agency: intel.agencies[mole.agency].name } });
        }
      }
      intel.log.push({ day, text: "Counterintelligence sweep" });
      break;
    }
    case "intel/found_oss":
      foundOss(intel, ctx);
      break;
    case "intel/investigate_plot":
      investigate(intel, o.plotId, ctx);
      break;
    case "intel/dev_plant_mole":
      intel.moles.push({ id: `mole_${intel.nextId++}`, country: o.country, agency: "fbi", since: day, found: false });
      break;
  }
  return intel;
}
