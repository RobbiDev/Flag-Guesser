// the map modes territory owns: borders, states, infrastructure and terrain

import type { MapModeDef } from "../../../ui/contrib";
import { DIM_LAND, MUTED, fbm, scales } from "../../../render/geo";
import { hashString } from "../../../core";
import { territoryApi } from "../index";
import { citiesApi } from "../../cities";
import { politicalColor, usPolitical } from "../../../ui/mapkit";

const pct = (v: number) => `${Math.round(v * 100)}%`;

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

export const infraMode: MapModeDef = {
  key: "7", id: "infra", name: "Infrastructure", short: "Infra", icon: "mtrain",
  state: (ctx, id) => {
    const i = territoryApi.getState(ctx.game, id)?.infrastructure;
    return scales.infra(i ? (i.roads + i.rail + i.power) / 3 : 0);
  },
  country: () => DIM_LAND,
  legend: () => ({ bar: { scale: scales.infra, lo: "Dirt roads", hi: "Rail and power" }, note: "Dashed lines: the main rail links between big cities." }),
  icons: (ctx) => {
    // each city links to its two nearest neighbors, the trunk lines of the day
    const cities = citiesApi.getCities(ctx.game);
    const seen = new Set<string>();
    const lines = [];
    for (const c of cities) {
      const near = cities.filter((o) => o !== c).map((o) => ({ o, d: Math.hypot(o.lon - c.lon, o.lat - c.lat) })).filter((x) => x.d < 14).sort((a, b) => a.d - b.d).slice(0, 2);
      for (const { o } of near) {
        const key = [c.id, o.id].sort().join(":");
        if (seen.has(key)) continue;
        seen.add(key);
        lines.push({ type: "line" as const, from: [c.lon, c.lat] as [number, number], to: [o.lon, o.lat] as [number, number], color: "rgba(25,22,18,.85)", width: 2.4, dash: true });
      }
    }
    return lines;
  },
  describeState: (ctx, id) => {
    const i = territoryApi.getState(ctx.game, id)?.infrastructure;
    return i ? `Roads ${pct(i.roads)}, rail ${pct(i.rail)}, power ${pct(i.power)}` : "";
  },
};

export const terrainMode: MapModeDef = {
  key: "E", id: "terrain", name: "Terrain", short: "Land", icon: "mmountain",
  county: (_ctx, c) => scales.terrain(c.elev),
  country: (_ctx, r) => scales.terrain(Math.max(0, Math.min(1, 0.35 + (fbm(r.lon / 8, r.lat / 8, 9) - 0.5) * 0.7))),
  legend: () => ({ bar: { scale: scales.terrain, lo: "Lowland", hi: "Mountains" } }),
  describeCounty: (_ctx, c) => (c.elev > 0.6 ? "Mountains" : c.elev > 0.35 ? "Hills" : "Plains"),
};
