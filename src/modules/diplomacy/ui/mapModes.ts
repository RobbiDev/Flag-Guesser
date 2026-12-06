// the diplomacy map modes: how each country sees us, and the world colored by alliance

import type { MapModeDef } from "../../../ui/contrib";
import { scales } from "../../../render/geo";
import { shade } from "../../../ui/mapkit";
import { diplomacyApi } from "../index";

const UNALIGNED = "#aaa491";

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

// hoi style: every alliance in its own color, everyone else a quiet neutral. a variant of the
// political map (the lens shows a Countries / Alliances switch), on its own key too
export const alliancesMode: MapModeDef = {
  key: "7", id: "alliances", name: "Alliances", short: "Alliances", icon: "mflag", terrain: true, variantOf: "political",
  state: (ctx) => diplomacyApi.getAllianceOf(ctx.game, "USA")?.color ?? UNALIGNED,
  country: (ctx, _r, controller) => {
    const a = diplomacyApi.getAllianceOf(ctx.game, controller);
    // the leader a shade darker, so you can see who runs each bloc
    return a ? (a.leader === controller ? shade(a.color, -0.12) : a.color) : UNALIGNED;
  },
  legend: (ctx) => {
    const mine = diplomacyApi.getAllianceOf(ctx.game, "USA");
    const list = diplomacyApi.getAlliances(ctx.game);
    return {
      swatches: [
        ...list.filter((a) => a === mine).map((a): [string, string] => [`${a.name} (ours)`, a.color]),
        ...list.filter((a) => a !== mine).map((a): [string, string] => [a.name, a.color]),
        ["Unaligned", UNALIGNED],
      ],
      note: mine ? undefined : "We are in no alliance.",
    };
  },
  describeState: (ctx) => diplomacyApi.getAllianceOf(ctx.game, "USA")?.name ?? "Unaligned",
  describeCountry: (ctx, id) => {
    const a = diplomacyApi.getAllianceOf(ctx.game, id);
    return a ? `${a.name}${a.leader === id ? ", leader" : ""}` : "Unaligned";
  },
};
