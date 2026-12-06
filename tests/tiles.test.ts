// building on the county map

import { describe, expect, it } from "vitest";
import { runDays, step, type GameState } from "../src/core";
import { tilesApi } from "../src/modules/tiles";
import { theaterApi } from "../src/modules/theater";
import { economyApi } from "../src/modules/economy";
import { citiesApi } from "../src/modules/cities";
import { startGame } from "./helpers";

function county(game: GameState, name: string, state: string) {
  const g = theaterApi.graph(game)!;
  for (let i = 0; i < g.counties; i++) if (g.name[i] === name && g.state[i] === state) return i;
  return -1;
}

describe("tiles", () => {
  it("starts with the big cities in their counties and land around them", () => {
    const { game } = startGame(1);
    const cook = county(game, "Cook", "IL");
    expect(tilesApi.getTile(game, cook)?.cityId).toBe("chicago");
    expect(tilesApi.city(game, cook).level).toBe(4);
    // the slots are cook's hexes, less the ones a metropolis covers
    expect(tilesApi.hexCount(game, cook)).toBeGreaterThan(10);
    expect(tilesApi.slots(game, cook)).toBe(tilesApi.hexCount(game, cook) - tilesApi.footprintFor(4));
    expect(tilesApi.coastal(game, cook)).toBe(true);
    const manhattan = county(game, "New York", "NY");
    expect(tilesApi.city(game, manhattan).level).toBe(5);
    expect(Object.keys(tilesApi.getTiles(game)).length).toBeGreaterThan(40);
  });

  it("builds on the clock, charges the treasury, and grows the city", () => {
    const { registry, game: start } = startGame(2);
    let game = start;
    const cook = county(game, "Cook", "IL");
    const before = economyApi.getTreasury(game);
    game = step(game, registry, [{ type: "tiles/build", county: cook, kind: "suburb" }]);
    const site = tilesApi.getTile(game, cook)!.items.at(-1)!;
    expect(site.kind).toBe("suburb");
    expect(site.weeks).toBe(6);
    expect(economyApi.getTreasury(game)).toBeLessThan(before);
    game = runDays(game, registry, 50);
    const done = tilesApi.getTile(game, cook)!.items.find((b) => b.id === site.id)!;
    expect(done.weeks).toBe(0);
    expect(citiesApi.getCity(game, "chicago")!.bonus?.housing).toBe(25);
  });

  it("refuses what doesn't fit: no city, no water, not yet invented", () => {
    const { registry, game: start } = startGame(3);
    let game = start;
    // an empty inland province in texas
    const g = theaterApi.graph(game)!;
    let empty = -1;
    for (let i = 0; i < g.counties && empty < 0; i++) if (g.state[i] === "TX" && !g.coastal[i] && !tilesApi.getTile(game, i)) empty = i;
    expect(empty).toBeGreaterThanOrEqual(0);
    expect(tilesApi.whyNot(game, empty, "university")).toBe("Needs a town first");
    expect(tilesApi.whyNot(game, empty, "coastal_battery")).toBe("Needs water");
    // bases, airfields, defenses and farms need no town
    for (const kind of ["military", "airfield", "bunker", "farm"] as const) expect(tilesApi.whyNot(game, empty, kind)).toBe("");
        expect(tilesApi.whyNot(game, empty, "airport")).toBe("Unlocks in 1958");
    game = step(game, registry, [{ type: "tiles/build", county: empty, kind: "university" }]);
    expect(tilesApi.getTile(game, empty)).toBeUndefined();
    // found a town, then it can hold city buildings
    game = step(game, registry, [{ type: "tiles/found", county: empty }]);
    expect(tilesApi.city(game, empty).building).toBe(true);
    game = runDays(game, registry, 7 * 13);
    expect(tilesApi.city(game, empty).level).toBe(1);
    // a town covers one of its hexes
    expect(tilesApi.slots(game, empty)).toBe(tilesApi.hexCount(game, empty) - 1);
    expect(tilesApi.whyNot(game, empty, "university")).toBe("");
  });

  it("tears down over a few weeks", () => {
    const { registry, game: start } = startGame(4);
    let game = start;
    const cook = county(game, "Cook", "IL");
    const first = tilesApi.getTile(game, cook)!.items[0];
    game = step(game, registry, [{ type: "tiles/raze", county: cook, buildingId: first.id }]);
    expect(tilesApi.getTile(game, cook)!.items.find((b) => b.id === first.id)?.razing).toBe(2);
    game = runDays(game, registry, 21);
    expect(tilesApi.getTile(game, cook)!.items.find((b) => b.id === first.id)).toBeUndefined();
  });

  it("puts the war department's bases on their tiles, and takes them off when they close", () => {
    const { registry, game: start } = startGame(6);
    let game = start;
    const all = Object.values(tilesApi.getTiles(game)).flatMap((t) => t.items);
    const bragg = all.find((b) => b.baseId === "fort_bragg");
    expect(bragg?.kind).toBe("military");
    expect(all.find((b) => b.baseId === "langley")?.kind).toBe("airfield");
    expect(all.find((b) => b.baseId === "norfolk")?.kind).toBe("port");
    // bases can't be torn down from the tray
    const where = Number(Object.entries(tilesApi.getTiles(game)).find(([, t]) => t.items.some((b) => b.baseId === "fort_bragg"))![0]);
    game = step(game, registry, [{ type: "tiles/raze", county: where, buildingId: bragg!.id }]);
    expect(tilesApi.getTile(game, where)!.items.find((b) => b.id === bragg!.id)?.razing).toBeUndefined();
    game = step(game, registry, [{ type: "military/close_base", baseId: "fort_bragg" }]);
    game = runDays(game, registry, 8);
    expect(Object.values(tilesApi.getTiles(game)).flatMap((t) => t.items).some((b) => b.baseId === "fort_bragg")).toBe(false);
  });

  it("keeps state buildings to the state's slots and national ones to one for the country", () => {
    const { registry, game: start } = startGame(8);
    let game = start;
    // los angeles: a big county with room (with the 2x hexes chicago starts nearly full)
    const cook = county(game, "Los Angeles", "CA");
    expect(tilesApi.stateSlots(game, "CA")).toEqual({ used: 0, total: 3 });
    const before = tilesApi.used(game, cook);
    game = step(game, registry, [{ type: "tiles/build", county: cook, kind: "steel_mill" }, { type: "tiles/build", county: cook, kind: "research_lab" }, { type: "tiles/build", county: cook, kind: "steel_mill" }]);
    expect(tilesApi.stateSlots(game, "CA").used).toBe(3);
    expect(tilesApi.used(game, cook)).toBe(before + 3); // each stands on a hex of its own
    expect(tilesApi.whyNot(game, cook, "research_lab")).toBe("State slots full (3)");
    // one proving ground for the whole country
    game = step(game, registry, [{ type: "tiles/build", county: cook, kind: "proving_ground" }]);
    const manhattan = county(game, "New York", "NY");
    expect(tilesApi.whyNot(game, manhattan, "proving_ground")).toBe("Only 1 in the country");
    expect(tilesApi.whyNot(game, manhattan, "nuclear_center")).toBe("Unlocks in 1942");
  });

  it("a finished bunker line makes the province harder to take", () => {
    const { registry, game: start } = startGame(10);
    let game = start;
    const g = theaterApi.graph(game)!;
    let border = -1;
    for (let i = 0; i < g.counties && border < 0; i++) if (g.state[i] === "TX" && g.nb[i].some((n) => g.owner[n] === "MEX") && !tilesApi.getTile(game, i)) border = i;
    game = step(game, registry, [{ type: "tiles/build", county: border, kind: "bunker" }]);
    game = runDays(game, registry, 7 * 13);
    expect(theaterApi.forts(game, border)?.land).toBe(1);
  });

  it("fills every province with whole hexes, one building on each", () => {
    const { registry, game: start } = startGame(11);
    let game = start;
    const g = theaterApi.graph(game)!;
    // most provinces fit a handful or more; the hexes sit inside the province and don't overlap
    let some = 0;
    for (let i = 0; i < g.counties; i++) if (tilesApi.hexCount(game, i) >= 3) some++;
    expect(some / g.counties).toBeGreaterThan(0.9);
    const cook = county(game, "Cook", "IL");
    const spots = tilesApi.hexes(game, cook), r = tilesApi.hexSize(game);
    for (let a = 0; a < spots.length; a++) for (let b = a + 1; b < spots.length; b++) expect(Math.hypot(spots[a][0] - spots[b][0], spots[a][1] - spots[b][1])).toBeGreaterThan(r * 1.7);
    // every building has a hex of its own, and none sits under the city
    const hexesOf = (c: number) => tilesApi.getTile(game, c)!.items.map((b) => b.hex);
    expect(new Set(hexesOf(cook)).size).toBe(hexesOf(cook).length);
    const under = tilesApi.cityHexes(game, cook);
    expect(under).toHaveLength(tilesApi.footprintFor(4));
    for (const s of under) expect(hexesOf(s.county)).not.toContain(s.hex);
    // a building can go on a hex you pick, but not on one that's taken
    const pick = tilesApi.openHexes(game, cook).at(-1)!;
    game = step(game, registry, [{ type: "tiles/build", county: cook, kind: "park", hex: pick }]);
    expect(tilesApi.getTile(game, cook)!.items.at(-1)!.hex).toBe(pick);
    expect(tilesApi.whyNot(game, cook, "park", pick)).toBe("That spot is taken");
    // fill it up, then there's no room
    const orders = tilesApi.openHexes(game, cook).map(() => ({ type: "tiles/build", county: cook, kind: "park" }));
    game = step(game, registry, orders);
    expect(tilesApi.openHexes(game, cook)).toHaveLength(0);
    expect(tilesApi.whyNot(game, cook, "park")).toBe("No free spots");
    expect(tilesApi.used(game, cook)).toBe(tilesApi.slots(game, cook));
  });

  it("washington is too small for a hex, so it holds the provinces west and east of it", () => {
    const { game } = startGame(12);
    const dc = county(game, "District of Columbia", "MD");
    expect(tilesApi.hexCount(game, dc)).toBe(0);
    const held = tilesApi.cityCounties(game, dc);
    expect(held).toContain(county(game, "Fauquier", "VA"));
    expect(held).toContain(county(game, "Prince George's", "MD"));
    // the provinces it holds count as washington: city buildings can go up there
    const pg = county(game, "Prince George's", "MD");
    expect(tilesApi.city(game, pg).name).toBe("Washington");
    expect(tilesApi.homeOf(game, pg)).toBe(dc);
    expect(tilesApi.whyNot(game, pg, "hospital")).toBe("");
    expect(tilesApi.whyNot(game, dc, "hospital")).toBe("Too small for a building");
    // and the city covers hexes in them
    expect(tilesApi.cityHexes(game, dc).length).toBe(tilesApi.footprintFor(tilesApi.city(game, dc).level));
  });

  it("a city annexes the province next to it over a few weeks", () => {
    const { registry, game: start } = startGame(13);
    let game = start;
    const g = theaterApi.graph(game)!;
    const cook = county(game, "Cook", "IL");
    const next = g.nb[cook].find((n) => n < g.counties && !tilesApi.getTile(game, n)?.cityId && !tilesApi.getTile(game, n)?.town && tilesApi.getTile(game, n)?.annexedBy === undefined)!;
    expect(tilesApi.annexers(game, next)).toContain(cook);
    // not something far away
    const far = county(game, "Brooks", "TX");
    expect(tilesApi.whyNotAnnex(game, far, cook)).toBe("Not next to the city");
    expect(tilesApi.whyNotAnnex(game, county(game, "Wayne", "MI"), cook)).toBe("Has a town of its own");
    const before = economyApi.getTreasury(game);
    game = step(game, registry, [{ type: "tiles/annex", county: next, into: cook }]);
    expect(economyApi.getTreasury(game)).toBeLessThan(before);
    expect(tilesApi.getTile(game, next)?.annexing?.weeks).toBe(tilesApi.annex.weeks);
    expect(tilesApi.whyNot(game, next, "farm")).toBe("Being annexed");
    game = runDays(game, registry, 7 * (tilesApi.annex.weeks + 1));
    expect(tilesApi.getTile(game, next)?.annexedBy).toBe(cook);
    expect(tilesApi.city(game, next).name).toBe("Chicago");
    expect(tilesApi.cityCounties(game, cook)).toContain(next);
    expect(tilesApi.canFound(game, next)).toBe(false);
  });

  it("puts washington's embassy row on a hex of its own, and it can't be built or torn down", () => {
    const { registry, game: start } = startGame(14);
    let game = start;
    const dc = county(game, "District of Columbia", "MD");
    const rows = tilesApi.cityCounties(game, dc).flatMap((c) => tilesApi.getTile(game, c)!.items.filter((b) => b.kind === "embassy_row").map((b) => ({ c, b })));
    expect(rows).toHaveLength(1);
    const { c, b } = rows[0];
    expect(b.hex).toBeGreaterThanOrEqual(0);
    expect(tilesApi.embassyRowSpot(game)).toEqual(tilesApi.hexes(game, c)[b.hex!]);
    // its hex is taken like any building's
    expect(tilesApi.openHexes(game, c)).not.toContain(b.hex);
    expect(tilesApi.whyNot(game, c, "embassy_row")).toBe("Can't be built");
    expect(tilesApi.kinds).not.toContain("embassy_row");
    game = step(game, registry, [{ type: "tiles/raze", county: c, buildingId: b.id }]);
    expect(tilesApi.getTile(game, c)!.items.find((x) => x.id === b.id)?.razing).toBeUndefined();
  });

  it("buildings work together: an industrial zone next to rail gets more jobs, a suburb next to smoke fewer homes", () => {
    const { registry, game: start } = startGame(15);
    let game = start;
    const g = theaterApi.graph(game)!;
    // open land a long way from anything, with room for a little district
    let land = -1;
    for (let i = 0; i < g.counties && land < 0; i++) if (g.state[i] === "KS" && !tilesApi.getTile(game, i) && tilesApi.hexCount(game, i) >= 8) land = i;
    const spots = tilesApi.hexes(game, land), near = Math.sqrt(3) * tilesApi.hexSize(game) * 1.2;
    // two hexes side by side, and one far from both
    const a = 0, b = spots.findIndex((p, i) => i !== a && Math.hypot(p[0] - spots[a][0], p[1] - spots[a][1]) < near);
    expect(b).toBeGreaterThan(0);
    game = step(game, registry, [{ type: "tiles/build", county: land, kind: "military", hex: a }]);
    expect(tilesApi.bonus(game, land, b, "airfield").jobs).toBe(1);
    expect(tilesApi.bonus(game, land, b, "airfield").notes[0].why).toBe("An army base next door");
    const far = spots.findIndex((p) => Math.hypot(p[0] - spots[a][0], p[1] - spots[a][1]) > near * 2);
    if (far >= 0) expect(tilesApi.bonus(game, land, far, "airfield").jobs).toBe(0);
    // smoke next door costs a suburb homes (los angeles has the room for it with the 2x hexes)
    const cook = county(game, "Los Angeles", "CA");
    const ind = tilesApi.getTile(game, cook)!.items.find((x) => x.kind === "industry")!;
    const cs = tilesApi.hexes(game, cook);
    const by = tilesApi.openHexes(game, cook).find((h) => Math.hypot(cs[h][0] - cs[ind.hex!][0], cs[h][1] - cs[ind.hex!][1]) < near);
    if (by !== undefined) expect(tilesApi.bonus(game, cook, by, "suburb").notes.some((n) => n.bad)).toBe(true);
    // and the bonus counts once it stands: chicago gets the extra jobs
    const rail = tilesApi.openHexes(game, cook).find((h) => tilesApi.bonus(game, cook, h, "industry").jobs > 0)!;
    expect(rail).toBeDefined();
    const extra = tilesApi.bonus(game, cook, rail, "industry").jobs;
    game = step(game, registry, [{ type: "tiles/build", county: cook, kind: "industry", hex: rail }]);
    game = runDays(game, registry, 7 * 11);
    expect(citiesApi.getCity(game, "los_angeles")!.bonus?.jobs).toBeGreaterThanOrEqual(12 + extra);
  });
});
