// how good our spies are, and who's spying on us

import type { GameState } from "../../core";
import { departmentsApi } from "../departments";
import type { Agency, IntelState } from "./state";

// foreign work: the oss, later the cia. before they exist, the fbi and the
// state department's attaches do a little of it
export function foreignAgency(intel: IntelState): Agency {
  if (intel.agencies.cia.founded) return intel.agencies.cia;
  if (intel.agencies.oss.founded) return intel.agencies.oss;
  return intel.agencies.fbi;
}

export function foreignCapability(intel: IntelState): number {
  const agency = foreignAgency(intel);
  return agency.id === "fbi" ? agency.capability * 0.45 : agency.capability;
}

export function counterintel(game: GameState, intel: IntelState): number {
  const fbi = intel.agencies.fbi;
  return Math.min(1, fbi.capability * 0.8 + departmentsApi.getBonus(game, "counterintel") + (intel.surveillance ? 0.2 : 0));
}

// what the budget and director make possible
export function capabilityTarget(agency: Agency): number {
  if (!agency.founded) return 0;
  return Math.min(0.95, 0.1 + agency.director.skill * 0.04 + Math.min(agency.budget, 120) / 160);
}

// how well we know a country, 0 to 1
export function knowledge(intel: IntelState, country: string): number {
  return intel.networks[country]?.strength ?? 0;
}
