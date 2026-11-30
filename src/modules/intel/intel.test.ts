import { describe, expect, it } from "vitest";
import { newGame, runDays, step, type GameState } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { eventsApi } from "../events";
import { intelApi } from "./index";

const start = () => newGame(registry, buildScenario("1936"), 51);

function allEvents(game: GameState) {
  return [...eventsApi.getPending(game), ...eventsApi.getHistory(game)].map((e) => e.eventId);
}

// tests may poke the slice directly to set up a situation quickly
function setNetworkStrength(game: GameState, country: string, strength: number) {
  (game.modules.intel as { networks: Record<string, { strength: number }> }).networks[country].strength = strength;
}

describe("intel", () => {
  it("builds a network in germany over time", () => {
    let game = step(start(), registry, [{ type: "intel/set_budget", agency: "fbi", value: 60 }, { type: "intel/build_network", country: "GER" }]);
    game = runDays(game, registry, 300);
    expect(intelApi.getNetwork(game, "GER")!.strength).toBeGreaterThan(0.1);
  });

  it("catches a mole at home", () => {
    let game = step(start(), registry, [{ type: "intel/dev_plant_mole", country: "GER" }]);
    for (let i = 0; i < 5 && intelApi.getMolesFound(game).length === 0; i++) game = step(game, registry, [{ type: "intel/sweep" }]);
    expect(intelApi.getMolesFound(game).length).toBeGreaterThan(0);
    game = step(game, registry);
    expect(allEvents(game)).toContain("mole_found");
  });

  it("gets burned when a risky operation goes wrong", () => {
    let game = step(start(), registry, [{ type: "intel/build_network", country: "GER" }]);
    setNetworkStrength(game, "GER", 0.6);
    for (let i = 0; i < 40 && !allEvents(game).includes("network_burned"); i++) {
      game = step(game, registry, [{ type: "intel/covert", action: "sabotage", country: "GER" }]);
      setNetworkStrength(game, "GER", Math.max(0.45, intelApi.getNetwork(game, "GER")!.strength));
    }
    game = step(game, registry);
    expect(allEvents(game)).toContain("network_burned");
  });
});
