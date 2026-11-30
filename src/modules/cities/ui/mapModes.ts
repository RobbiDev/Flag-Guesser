// the cities map mode: circles sized by population

import type { MapModeDef } from "../../../ui/contrib";
import { shade } from "../../../render/geo";
import { citiesApi } from "../index";

export const citiesMode: MapModeDef = {
  key: "3", id: "cities", name: "Cities", short: "Cities", icon: "mcity", showCities: true,
  county: (ctx, c) => {
    // counties near a city glow a little, so the urban belts show
    let pull = 0;
    for (const city of citiesApi.getCities(ctx.game)) {
      const d = Math.hypot(c.lon - city.lon, c.lat - city.lat);
      if (d < 2.5) pull += Math.exp(-(d * d) / 0.8) * Math.sqrt(city.population / 1000) * 0.5;
    }
    return shade("#3c424b", Math.min(1, pull) * 0.5);
  },
  country: () => "#2a2f36",
  legend: () => ({ note: "Circle size is population. Zoom deep into a city to run it." }),
  icons: (ctx) =>
    citiesApi.getCities(ctx.game).map((c) => ({ type: "circle" as const, lon: c.lon, lat: c.lat, r: 4 + Math.sqrt(c.population / 1000) * 7, fill: "rgba(240,190,90,.35)", stroke: "rgba(255,220,140,.9)" })),
  describeState: (ctx, id) => {
    const list = citiesApi.getCitiesIn(ctx.game, id);
    return list.length ? `${list.length} cit${list.length > 1 ? "ies" : "y"}: ${list.map((c) => c.name).join(", ")}` : "No big cities";
  },
};
