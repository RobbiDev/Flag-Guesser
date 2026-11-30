// the jobs map mode: unemployment by state

import type { MapModeDef } from "../../../ui/contrib";
import { DIM_LAND, scales } from "../../../render/geo";
import { economyApi } from "../index";

export const jobsMode: MapModeDef = {
  key: "6", id: "economy", name: "Unemployment", short: "Jobs", icon: "mbriefcase",
  state: (ctx, id) => scales.unemployment((economyApi.getStateUnemployment(ctx.game, id) - 0.05) / 0.3),
  country: () => DIM_LAND,
  legend: () => ({ bar: { scale: scales.unemployment, lo: "5%", hi: "35%" } }),
  describeState: (ctx, id) => `Unemployment ${(economyApi.getStateUnemployment(ctx.game, id) * 100).toFixed(1)}%`,
};
