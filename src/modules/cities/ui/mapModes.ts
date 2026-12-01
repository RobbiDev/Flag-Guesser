// the development overlay: cities, buildings and infrastructure in one place. states are colored by
// their roads, rail and power, cities show as circles sized by population with the trunk rail lines
// between them, and zoomed in the county builder takes over (build mode lives in this overlay).

import type { MapModeDef } from "../../../ui/contrib";
import { scales } from "../../../render/geo";
import { citiesApi } from "../index";
import { territoryApi } from "../../territory";

const pct = (v: number) => `${Math.round(v * 100)}%`;

export const citiesMode: MapModeDef = {
  key: "3", id: "cities", name: "Development", short: "Develop", icon: "mcity", showCities: true, terrain: true,
  state: (ctx, id) => {
    const i = territoryApi.getState(ctx.game, id)?.infrastructure;
    return scales.infra(i ? (i.roads + i.rail + i.power) / 3 : 0);
  },
  country: () => "#3a3f46",
  legend: () => ({ bar: { scale: scales.infra, lo: "Dirt roads", hi: "Rail and power" }, note: "Circles are cities by population; dashed lines the main rail links. Click a province to build on it." }),
  icons: (ctx) => {
    const cities = citiesApi.getCities(ctx.game);
    // each city links to its two nearest neighbors, the trunk lines of the day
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
    const circles = cities.map((c) => ({ type: "circle" as const, lon: c.lon, lat: c.lat, r: 4 + Math.sqrt(c.population / 1000) * 7, fill: "rgba(240,190,90,.35)", stroke: "rgba(255,220,140,.9)" }));
    return [...lines, ...circles];
  },
  describeState: (ctx, id) => {
    const i = territoryApi.getState(ctx.game, id)?.infrastructure;
    const list = citiesApi.getCitiesIn(ctx.game, id);
    const infra = i ? `Roads ${pct(i.roads)}, rail ${pct(i.rail)}, power ${pct(i.power)}` : "";
    return [list.length ? `${list.map((c) => c.name).join(", ")}` : "", infra].filter(Boolean).join(". ");
  },
};
