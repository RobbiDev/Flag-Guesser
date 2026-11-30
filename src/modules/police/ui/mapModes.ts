// the crime and police map mode

import type { MapModeDef } from "../../../ui/contrib";
import { DIM_LAND, scales } from "../../../render/geo";
import { populationApi } from "../../population";
import { policeApi } from "../index";

export const crimeMode: MapModeDef = {
  key: "9", id: "crime", name: "Crime and police", short: "Crime", icon: "msiren",
  state: (ctx, id) => scales.crime((populationApi.getCrime(ctx.game, id) - 0.1) / 0.5),
  country: () => DIM_LAND,
  legend: () => ({ bar: { scale: scales.crime, lo: "Quiet", hi: "Mob country" } }),
  describeState: (ctx, id) => `Crime ${Math.round(populationApi.getCrime(ctx.game, id) * 100)}%, police strength ${Math.round(Math.min(1, policeApi.strength(ctx.game, id)) * 100)}%`,
};
