// the diplomacy map mode: how each country sees us

import type { MapModeDef } from "../../../ui/contrib";
import { scales } from "../../../render/geo";
import { diplomacyApi } from "../index";

export const diplomacyMode: MapModeDef = {
  key: "Q", id: "diplomacy", name: "Diplomacy", short: "Diplo", icon: "handshake", world: true,
  county: () => "#e8e2d0",
  country: (ctx, _r, controller) => (controller === "USA" ? "#e8e2d0" : scales.opinion((diplomacyApi.getOpinionOfUs(ctx.game, controller) + 100) / 200)),
  legend: () => ({ bar: { scale: scales.opinion, lo: "Hostile", hi: "Friendly" }, note: "How each country sees the United States." }),
  describeCountry: (ctx, id) => {
    if (id === "USA") return "United States";
    const o = Math.round(diplomacyApi.getOpinionOfUs(ctx.game, id));
    return `Opinion of the US: ${o > 0 ? "+" : ""}${o}`;
  },
};
