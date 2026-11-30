// the support map mode: how one group feels about you, state by state

import type { MapModeDef } from "../../../ui/contrib";
import { DIM_LAND, scales } from "../../../render/geo";
import type { GroupId } from "../../policy";
import { populationApi } from "../index";

export const supportMode: MapModeDef = {
  key: "5", id: "approval", name: "Support", short: "Support", icon: "thumb",
  state: (ctx, id) => {
    const g = populationApi.getGroup(ctx.game, id, ctx.group as GroupId);
    return scales.approval(((g?.approval ?? 50) - 20) / 60);
  },
  country: () => DIM_LAND,
  legend: () => ({ groupPicker: true, bar: { scale: scales.approval, lo: "Hates you", hi: "Loves you" } }),
  describeState: (ctx, id) => `${populationApi.groupLabel(ctx.group as GroupId)}: ${Math.round(populationApi.getGroup(ctx.game, id, ctx.group as GroupId)?.approval ?? 50)}% approve`,
};
