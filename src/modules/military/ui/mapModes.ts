// the army map mode: every base, by type

import type { MapModeDef } from "../../../ui/contrib";
import { DIM_LAND, shade } from "../../../render/geo";
import { hash } from "../../../render/geo";
import { militaryApi } from "../index";

export const armyMode: MapModeDef = {
  key: "8", id: "military", name: "Military", short: "Army", icon: "mcastle",
  county: (_ctx, c) => shade("#3c424b", (hash(c.index, 2, 5) - 0.5) * 0.12),
  country: () => DIM_LAND,
  legend: () => ({ swatches: [["Army base", "#d8c27a"], ["Air base", "#7ab8d8"], ["Naval base", "#d88a7a"]], note: "Training camps show as army bases." }),
  icons: (ctx) =>
    militaryApi.getBases(ctx.game).filter((b) => b.open).map((b) => ({ type: "base" as const, lon: b.lon, lat: b.lat, base: b.kind === "training" ? "army" as const : b.kind, label: b.name })),
  describeState: (ctx, id) => {
    const n = militaryApi.getBases(ctx.game).filter((b) => b.open && b.stateId === id).length;
    return n ? `${n} base${n > 1 ? "s" : ""}` : "No bases";
  },
};
