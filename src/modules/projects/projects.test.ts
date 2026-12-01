import { describe, expect, it } from "vitest";
import { newGame, runDays, step } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { citiesApi } from "../cities";
import { congressApi } from "../congress";
import { economyApi } from "../economy";
import { techApi } from "../tech";
import { territoryApi } from "../territory";
import { projectsApi } from "./index";

const start = () => newGame(registry, buildScenario("1936"), 61);

describe("cities, projects and tech", () => {
  it("grows a city district by district", () => {
    let game = start();
    const detroit = citiesApi.getCity(game, "detroit")!;
    const empty = detroit.grid.map((k, i) => (k === "empty" ? i : -1)).filter((i) => i >= 0).slice(0, 6);
    game = step(game, registry, [
      ...empty.slice(0, 3).map((i) => ({ type: "cities/zone", cityId: "detroit", districtIndex: i, district: "residential" })),
      ...empty.slice(3, 6).map((i) => ({ type: "cities/zone", cityId: "detroit", districtIndex: i, district: "industrial" })),
      { type: "cities/service", cityId: "detroit", service: "schools", delta: 1 },
    ]);
    const after = citiesApi.getCity(game, "detroit")!;
    expect(citiesApi.stats(game, after).housing).toBeGreaterThan(citiesApi.stats(game, detroit).housing);
    expect(citiesApi.stats(game, after).jobs).toBeGreaterThan(citiesApi.stats(game, detroit).jobs);
    expect(citiesApi.growth(game, after).value).toBeGreaterThan(citiesApi.growth(game, detroit).value);
    const later = runDays(game, registry, 365);
    expect(citiesApi.getCity(later, "detroit")!.population).toBeGreaterThan(detroit.population);
  });

  it("congress funds a dam, it gets built, and the region gets power and jobs", () => {
    let game = step(start(), registry, [{ type: "projects/propose", templateId: "dam", stateId: "TN" }]);
    game = step(game, registry);
    const bill = congressApi.getBills(game).find((b) => b.appropriation);
    expect(bill).toBeDefined();
    game = step(game, registry, [{ type: "congress/dev_pass", billId: bill!.id }]);
    game = runDays(game, registry, 10);
    const project = projectsApi.getProjects(game)[0];
    expect(project.status).toBe("building");
    const powerBefore = territoryApi.getState(game, "TN")!.infrastructure.power;
    const jobsWhileBuilding = economyApi.explainUnemployment(game, "TN").modifiers.some((m) => m.source.startsWith("project:"));
    expect(jobsWhileBuilding).toBe(true);
    game = step(game, registry, [{ type: "projects/dev_finish", projectId: project.id }]);
    game = step(game, registry);
    expect(projectsApi.getProjects(game)[0].status).toBe("done");
    expect(territoryApi.getState(game, "TN")!.infrastructure.power).toBeGreaterThan(powerBefore + 0.2);
  });

  it("researches a tech", () => {
    let game = step(start(), registry, [{ type: "tech/set_budget", value: 200 }, { type: "tech/research", techId: "hybrid_corn", slot: 0 }]);
    for (let i = 0; i < 20 && !techApi.has(game, "hybrid_corn"); i++) game = runDays(game, registry, 15);
    expect(techApi.has(game, "hybrid_corn")).toBe(true);
    expect(techApi.techs.length).toBeGreaterThanOrEqual(30);
  });
});
