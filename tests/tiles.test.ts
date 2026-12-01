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
    expect(tilesApi.slots(game, cook)).toBe(11);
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
    expect(tilesApi.slots(game, empty)).toBe(5);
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
    const cook = county(game, "Cook", "IL");
    expect(tilesApi.stateSlots(game, "IL")).toEqual({ used: 0, total: 3 });
    const before = tilesApi.used(game, cook);
    game = step(game, registry, [{ type: "tiles/build", county: cook, kind: "steel_mill" }, { type: "tiles/build", county: cook, kind: "research_lab" }, { type: "tiles/build", county: cook, kind: "steel_mill" }]);
    expect(tilesApi.stateSlots(game, "IL").used).toBe(3);
    expect(tilesApi.used(game, cook)).toBe(before); // they don't use the county's slots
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
});
