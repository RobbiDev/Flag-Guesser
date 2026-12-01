// research slots, hoi style
import { describe, expect, it } from "vitest";
import { runDays, step } from "../src/core";
import { techApi } from "../src/modules/tech";
import { theaterApi } from "../src/modules/theater";
import { startGame } from "./helpers";

describe("research slots", () => {
  it("starts with three slots and works them at the same time", () => {
    const { registry, game: start } = startGame(3);
    let game = start;
    expect(techApi.slots(game).length).toBe(3);
    game = step(game, registry, [{ type: "tech/research", techId: "oil_cracking", slot: 1 }, { type: "tech/research", techId: "hybrid_corn" }]);
    expect(techApi.slots(game).map((s) => s.techId)).toEqual(["machine_tools", "oil_cracking", "hybrid_corn"]);
    game = runDays(game, registry, 10);
    expect(techApi.slots(game).every((s) => s.progress > 0)).toBe(true);
    // the same tech can't be in two slots
    game = step(game, registry, [{ type: "tech/research", techId: "oil_cracking", slot: 2 }]);
    expect(techApi.slots(game)[2].techId).toBe("hybrid_corn");
  });

  it("gains a slot for each research lab built", () => {
    const { registry, game: start } = startGame(4);
    let game = start;
    const g = theaterApi.graph(game)!;
    const cook = g.name.findIndex((n, i) => n === "Cook" && g.state[i] === "IL");
    game = step(game, registry, [{ type: "economy/dev_add_money", amount: 1000 }, { type: "tiles/build", county: cook, kind: "research_lab" }]);
    game = runDays(game, registry, 7 * 19);
    expect(techApi.slots(game).length).toBe(4);
  });
});
