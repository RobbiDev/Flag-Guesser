// the intel map mode: how deep our networks reach

import type { MapModeDef } from "../../../ui/contrib";
import { scales } from "../../../render/geo";
import { intelApi } from "../index";

export const intelMode: MapModeDef = {
  key: "W", id: "intel", name: "Intel", short: "Intel", icon: "meye", world: true,
  county: () => "#2a2f36",
  country: (ctx, _r, controller) => scales.intel(intelApi.getNetwork(ctx.game, controller)?.strength ?? 0),
  legend: () => ({ bar: { scale: scales.intel, lo: "No network", hi: "Deep network" } }),
  describeCountry: (ctx, id) => `Network reach: ${Math.round((intelApi.getNetwork(ctx.game, id)?.strength ?? 0) * 100)}%`,
};
