// the military overlay: a quiet steel map over the land so the armies stand out. our ground is
// steel blue, allies a lighter blue, anyone we're fighting red, everyone else dim. every base shows.
// the theater module draws the divisions on top and takes orders while this overlay is on.

import type { MapModeDef } from "../../../ui/contrib";
import { shade } from "../../../render/geo";
import { hash } from "../../../render/geo";
import { militaryApi } from "../index";
import { theaterApi } from "../../theater";

const OURS = "#56677c", ALLY = "#4f6c8e", ENEMY = "#8c3d34", OTHER = "#4a4e55";

export const armyMode: MapModeDef = {
  key: "8", id: "military", name: "Military", short: "Army", icon: "mcastle", terrain: true,
  county: (_ctx, c) => shade(OURS, (hash(c.index, 2, 5) - 0.5) * 0.08),
  country: (ctx, _r, controller) => {
    if (controller === "USA") return OURS;
    if (theaterApi.atWar(ctx.game, "USA", controller)) return ENEMY;
    if (theaterApi.friends(ctx.game).has(controller)) return ALLY;
    return OTHER;
  },
  legend: () => ({ swatches: [["Ours", OURS], ["At war with", ENEMY], ["Army base", "#d8c27a"], ["Air base", "#7ab8d8"], ["Naval base", "#d88a7a"]], note: "Click a division or an army to select it, right click to send it." }),
  icons: (ctx) =>
    militaryApi.getBases(ctx.game).filter((b) => b.open).map((b) => ({ type: "base" as const, lon: b.lon, lat: b.lat, base: b.kind === "training" ? "army" as const : b.kind, label: b.name })),
  describeState: (ctx, id) => {
    const n = militaryApi.getBases(ctx.game).filter((b) => b.open && b.stateId === id).length;
    return n ? `${n} base${n > 1 ? "s" : ""}` : "No bases";
  },
};
