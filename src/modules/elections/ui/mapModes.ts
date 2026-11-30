// the votes map mode: who would win each state if the election were today

import type { MapModeDef } from "../../../ui/contrib";
import { DIM_LAND, scales } from "../../../render/geo";
import { executiveApi } from "../../executive";
import { electionsApi } from "../index";

// democratic share of the two-party vote
export function demShare(game: Parameters<typeof electionsApi.forecast>[0], id: string) {
  const share = electionsApi.forecast(game, id);
  return executiveApi.getParty(game) === "D" ? share : 1 - share;
}

export const votesMode: MapModeDef = {
  key: "0", id: "elections", name: "Elections", short: "Votes", icon: "mvote",
  state: (ctx, id) => scales.election((demShare(ctx.game, id) - 0.3) / 0.4),
  country: () => DIM_LAND,
  legend: (ctx) => {
    const next = electionsApi.getNextElection(ctx.game);
    return { bar: { scale: scales.election, lo: "Republican", hi: "Democrat" }, note: next ? `Forecast for ${next.year}, if it were held today.` : undefined };
  },
  describeState: (ctx, id) => {
    const d = demShare(ctx.game, id);
    return d >= 0.5 ? `D +${Math.round((d - 0.5) * 200)}` : `R +${Math.round((0.5 - d) * 200)}`;
  },
};
