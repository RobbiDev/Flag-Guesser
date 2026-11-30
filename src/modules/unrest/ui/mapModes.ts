// the unrest map mode: how close each state is to revolt, and the perimeters around uprisings

import type { MapModeDef } from "../../../ui/contrib";
import { DIM_LAND, scales } from "../../../render/geo";
import { populationApi } from "../../population";
import { territoryApi } from "../../territory";
import { unrestApi } from "../index";

// radicalism of about 0.45 is where uprisings start, so that's the top of the scale
export const revoltRisk = (game: Parameters<typeof populationApi.getStateRadicalism>[0], id: string) => Math.min(1, populationApi.getStateRadicalism(game, id) / 0.45);

export const unrestMode: MapModeDef = {
  key: "4", id: "unrest", name: "Unrest", short: "Unrest", icon: "mflame",
  state: (ctx, id) => scales.unrest(revoltRisk(ctx.game, id)),
  country: () => DIM_LAND,
  legend: (ctx) => ({
    bar: { scale: scales.unrest, lo: "Calm", hi: "Revolt risk" },
    note: unrestApi.getActive(ctx.game).length ? "Dashed ring: an uprising, and the perimeter around it." : "No uprisings right now.",
  }),
  icons: (ctx) =>
    unrestApi.getActive(ctx.game).flatMap((r) => {
      const s = territoryApi.getState(ctx.game, territoryApi.resolve(ctx.game, r.stateId));
      if (!s) return [];
      return [{ type: "ring" as const, lon: s.centroid[0], lat: s.centroid[1], label: `${r.perimeter.active ? "PERIMETER" : "REVOLT"}: ${r.place.toUpperCase()}`, color: r.perimeter.active ? "#ffd24a" : "#ff6a4a" }];
    }),
  describeState: (ctx, id) => `Revolt risk ${Math.round(revoltRisk(ctx.game, id) * 100)}%`,
};
