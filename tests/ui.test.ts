// the ui contract from the handoff: what sits where, and that every map mode, field card and stat
// runs on a real game without throwing. no dom needed, the module ui hooks are plain functions.

import { describe, expect, it } from "vitest";
import { runDays } from "../src/core";
import { cardSources, fileTabs, mapModes, panels, topStats } from "../src/ui/registry";
import { territoryApi } from "../src/modules/territory";
import { diplomacyApi } from "../src/modules/diplomacy";
import { citiesApi } from "../src/modules/cities";
import { startGame } from "./helpers";
import type { County, Country } from "../src/render/ProvinceMap";

describe("ui layout", () => {
  it("puts cabinet, congress and court on the top bar and 11 overviews on the rail", () => {
    expect(panels.filter((p) => p.slot === "top").map((p) => p.name)).toEqual(["Cabinet", "Congress", "Court"]);
    expect(panels.filter((p) => p.slot === "rail").map((p) => p.name)).toEqual([
      "The people", "Laws", "Budget", "Public works", "Research", "Diplomacy", "Military", "Intelligence", "Police and control", "Elections", "Event log",
    ]);
  });

  it("has 12 map modes on their own keys (infrastructure is part of development)", () => {
    const main = mapModes.filter((m) => !m.variantOf);
    expect(main.map((m) => m.key)).toEqual(["1", "2", "3", "4", "5", "6", "8", "9", "0", "Q", "W", "E"]);
    expect(main.map((m) => m.short)).toEqual(["Borders", "States", "Develop", "Unrest", "Support", "Jobs", "Army", "Crime", "Votes", "Diplo", "Intel", "Land"]);
  });

  it("the political map has an alliances view on its own key, sharing its lens button", () => {
    const variants = mapModes.filter((m) => m.variantOf);
    expect(variants.map((m) => [m.id, m.key, m.variantOf])).toEqual([["alliances", "7", "political"]]);
    expect(new Set(mapModes.map((m) => m.key)).size).toBe(mapModes.length);
    const { game } = startGame(7);
    const ctx = { game, group: "farmers" };
    const mode = variants[0];
    const color = (id: string) => mode.country(ctx, { id } as never, id);
    // members share a color (the leader a shade darker), other blocs differ, the unaligned are neutral
    expect(color("FRA")).toBe(color("POL"));
    expect(color("FRA")).not.toBe(color("ITA"));
    expect(color("GBR")).not.toBe(color("FRA"));
    expect(color("BRA")).toBe(color("SWE"));
    expect(mode.legend(ctx).swatches!.map(([label]) => label)).toEqual(["The Allies", "The Axis", "The Comintern", "Unaligned"]);
    expect(mode.describeCountry!(ctx, "GBR")).toBe("The Allies, leader");
  });

  it("every mode, card and stat works on a real game, with no em dashes", () => {
    const { game, registry } = startGame(7);
    const later = runDays(game, registry, 40);
    const ctx = { game: later, group: "farmers" };
    const county = { kind: "county", index: 1, id: "17031", name: "Cook", state: "IL", lon: -87.7, lat: 41.8, elev: 0.1, pickId: 1, path: null } as unknown as County;
    const region = { kind: "country", index: 0, id: "r1", name: "Canada", owner: "CAN", lon: -100, lat: 60, pickId: 2, path: null, area: 100 } as unknown as Country;
    const text: string[] = [];
    for (const m of mapModes) {
      const color = m.county ? m.county(ctx, county, "IL") : m.state!(ctx, "IL");
      expect(color).toMatch(/^(#|rgb)/);
      expect(m.country(ctx, region, "CAN")).toMatch(/^(#|rgb)/);
      const legend = m.legend(ctx);
      text.push(legend.note ?? "", m.describeState?.(ctx, "IL") ?? "", m.describeCountry?.(ctx, "GER") ?? "");
      m.icons?.(ctx);
    }
    const ids = { state: territoryApi.getStateIds(later).slice(0, 5), country: diplomacyApi.getCountries(later).slice(0, 5).map((c) => c.id), city: citiesApi.getCities(later).slice(0, 3).map((c) => c.id) };
    for (const kind of ["state", "country", "city"] as const) {
      for (const id of ids[kind]) {
        const sources = cardSources.filter((s) => s.kind === kind);
        const header = sources.map((s) => s.header?.(later, id)).find(Boolean);
        expect(header, `${kind} ${id}`).toBeTruthy();
        const actions = sources.flatMap((s) => s.actions?.(later, id) ?? []);
        expect(actions.length).toBeGreaterThanOrEqual(kind === "city" ? 4 : 4);
        for (const a of actions) expect(a.disabled || a.order || a.ui, a.id).toBeTruthy();
        text.push(header!.title, header!.sub, ...actions.flatMap((a) => [a.label, a.hint]));
        for (const m of sources.flatMap((s) => s.meters?.(later, id) ?? [])) expect(Number.isFinite(m.value)).toBe(true);
      }
    }
    expect(fileTabs.some((t) => t.kind === "state") && fileTabs.some((t) => t.kind === "country") && fileTabs.some((t) => t.kind === "city")).toBe(true);
    for (const s of topStats(later)) { expect(Number.isFinite(s.num)).toBe(true); text.push(s.label, s.value); }
    for (const p of panels) text.push(p.lede(later));
    expect(text.join(" ")).not.toContain("—");
  });
});
