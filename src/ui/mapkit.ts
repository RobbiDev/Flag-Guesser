// small helpers map modes share: political colors, the dim land color, and the per-county wobble

import { hashString } from "../core";
import { DIM_LAND, MUTED, shade } from "../render/geo";

export { scales, shade, DIM_LAND } from "../render/geo";

export const US_BLUE = "#5e86ae";

const FIXED: Record<string, string> = {
  USA: US_BLUE, CAN: "#a15a52", MEX: "#5c8a63", GBR: "#9b4f4f", FRA: "#4f63a0", GER: "#5d6150", JPN: "#c8b27a",
  ITA: "#6f9a6a", SOV: "#8a3f3f", CHN: "#b8a05a", BRA: "#4f8a5a", ESP: "#c49a4a", AST: "#8f7b62", ARG: "#6c7d8f",
};

export function politicalColor(countryId: string): string {
  return FIXED[countryId] ?? MUTED[hashString(countryId) % MUTED.length];
}

// a stable small tint per state so the political map shows the states without lines
export function stateTint(stateId: string): number {
  return ((hashString(stateId) % 1000) / 1000 - 0.5) * 0.14;
}

export function dim(): string {
  return DIM_LAND;
}

export function usPolitical(stateId: string): string {
  return shade(US_BLUE, stateTint(stateId));
}
