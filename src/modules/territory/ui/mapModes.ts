// the map modes territory owns: borders, states and terrain (infrastructure is in the development overlay)

import type { MapModeDef } from "../../../ui/contrib";
import { MUTED, fbm, scales } from "../../../render/geo";
import { hashString } from "../../../core";
import { territoryApi } from "../index";
import { politicalColor, usPolitical } from "../../../ui/mapkit";

export const politicalMode: MapModeDef = {
  key: "1", id: "political", name: "Political", terrain: true, short: "Borders", icon: "mflag",
  state: (_ctx, id) => usPolitical(id),
  country: (_ctx, _r, controller) => politicalColor(controller),
  legend: () => ({ swatches: [["United States", politicalColor("USA")], ["Canada", politicalColor("CAN")], ["Mexico", politicalColor("MEX")]] }),
  describeState: (ctx, id) => `${territoryApi.getState(ctx.game, id)?.capital ?? ""} is the capital`,
};

export const statesMode: MapModeDef = {
  key: "2", id: "states", name: "States", terrain: true, short: "States", icon: "mmap",
  state: (_ctx, id) => MUTED[(hashString(id) >>> 0) % MUTED.length],
  country: () => "#2c3138",
  legend: () => ({ note: "Each state in its own color. Merging or splitting states recolors here." }),
  describeState: (ctx, id) => {
    const s = territoryApi.getState(ctx.game, id);
    return s ? `${(s.population / 1e6).toFixed(1)} million people, ${s.houseSeats} House seats` : "";
  },
};

export const terrainMode: MapModeDef = {
  key: "E", id: "terrain", name: "Terrain", short: "Land", icon: "mmountain",
  county: (_ctx, c) => scales.terrain(c.elev),
  country: (_ctx, r) => scales.terrain(Math.max(0, Math.min(1, 0.35 + (fbm(r.lon / 8, r.lat / 8, 9) - 0.5) * 0.7))),
  legend: () => ({ bar: { scale: scales.terrain, lo: "Lowland", hi: "Mountains" } }),
  describeCounty: (_ctx, c) => (c.elev > 0.6 ? "Mountains" : c.elev > 0.35 ? "Hills" : "Plains"),
};
