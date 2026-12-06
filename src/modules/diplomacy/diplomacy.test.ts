import { describe, expect, it } from "vitest";
import { newGame, runDays, step, type GameState } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { eventsApi } from "../events";
import { diplomacyApi } from "./index";

const start = () => newGame(registry, buildScenario("1936"), 31);

function answerAll(game: GameState): GameState {
  let current = game;
  for (let guard = 0; guard < 20; guard++) {
    const pending = eventsApi.getPending(current)[0];
    if (!pending) break;
    const scene = eventsApi.getScene(pending.eventId);
    current = scene
      ? step(current, registry, [{ type: "events/auto_resolve", instanceId: pending.id }])
      : step(current, registry, [{ type: "events/choose", instanceId: pending.id, optionId: eventsApi.getDef(pending.eventId).options[0].id }]);
  }
  return current;
}

describe("diplomacy", () => {
  it("every country on the map exists, with a leader and an opinion of us", () => {
    const game = start();
    const countries = diplomacyApi.getCountries(game);
    expect(countries.length).toBeGreaterThanOrEqual(70);
    for (const c of countries) expect(c.leader.name.length).toBeGreaterThan(2);
    expect(diplomacyApi.getAssembly(game).name).toBe("League of Nations");
  });

  it("can make a trade deal with the uk", () => {
    let game = start();
    for (let i = 0; i < 6 && !diplomacyApi.hasTreaty(game, "USA", "GBR", "trade_agreement"); i++) {
      game = step(game, registry, [{ type: "diplomacy/dev_influence", amount: 20 }, { type: "diplomacy/action", action: "trade_agreement", target: "GBR" }]);
      game = runDays(game, registry, 181);
    }
    expect(diplomacyApi.hasTreaty(game, "USA", "GBR", "trade_agreement")).toBe(true);
  });

  it("sanctioning japan hurts its economy and its opinion of us", () => {
    const game = start();
    const before = diplomacyApi.getCountry(game, "JPN")!.gdp;
    const opinion = diplomacyApi.getOpinionOfUs(game, "JPN");
    const after = step(game, registry, [{ type: "diplomacy/action", action: "sanctions", target: "JPN" }]);
    expect(diplomacyApi.getCountry(after, "JPN")!.gdp).toBeLessThan(before);
    expect(diplomacyApi.getOpinionOfUs(after, "JPN")).toBeLessThan(opinion);
    expect(diplomacyApi.getRelation(after, "JPN")!.sanctions).toBe(1);
  });

  it("germany pushes europe toward war on its own", () => {
    let game = start();
    for (let i = 0; i < 52 * 4; i++) game = answerAll(runDays(game, registry, 7));
    expect(diplomacyApi.getController(game, "AUS")).toBe("GER");
    expect(diplomacyApi.getTension(game)).toBeGreaterThan(50);
    const germanWars = [...diplomacyApi.getWars(game), ...diplomacyApi.getPastWars(game)].filter((w) => w.attackers.includes("GER"));
    expect(germanWars.length).toBeGreaterThan(0);
  });

  it("the allies answer when poland is attacked", () => {
    let game = start();
    game = step(game, registry, [{ type: "diplomacy/dev_tension", value: 60 }, { type: "diplomacy/dev_war", attacker: "GER", defender: "POL" }]);
    const war = diplomacyApi.getWars(game).find((w) => w.target === "POL")!;
    expect(war.defenders).toContain("GBR");
    expect(war.defenders).toContain("FRA");
  });
});

// a game where we lead an alliance and canada (who likes us) has been asked in
function withPact(extra: Parameters<typeof step>[2] = []) {
  let game = start();
  game = step(game, registry, [{ type: "diplomacy/dev_influence", amount: 100 }, { type: "diplomacy/found_alliance", name: "Pan-American Pact", color: "#3f8a6a" }]);
  game = step(game, registry, [{ type: "diplomacy/invite", country: "CAN" }, ...extra]);
  return game;
}
const ours = (game: GameState) => diplomacyApi.getAllianceOf(game, "USA")!;

describe("alliances", () => {
  it("the 1936 blocs are alliances run by their leaders, and alignment follows membership", () => {
    const game = start();
    const allies = diplomacyApi.getAlliance(game, "allies")!;
    expect(allies.leader).toBe("GBR");
    expect(allies.members).toContain("FRA");
    expect(diplomacyApi.getAlliance(game, "axis")!.leader).toBe("GER");
    expect(diplomacyApi.getAllianceOf(game, "MON")!.id).toBe("comintern");
    expect(diplomacyApi.getCountry(game, "FRA")!.alignment).toBe("allies");
    expect(diplomacyApi.getCountry(game, "BRA")!.alignment).toBe("none");
    expect(diplomacyApi.getAllianceOf(game, "USA")).toBeUndefined();
  });

  it("we can found an alliance and name it", () => {
    let game = start();
    const before = diplomacyApi.getInfluence(game);
    game = step(game, registry, [{ type: "diplomacy/dev_influence", amount: 100 }, { type: "diplomacy/found_alliance", name: "Pan-American Pact", color: "#3f8a6a" }]);
    const pact = ours(game);
    expect(pact.name).toBe("Pan-American Pact");
    expect(pact.leader).toBe("USA");
    expect(pact.members).toEqual(["USA"]);
    expect(diplomacyApi.getInfluence(game)).toBe(before + 100 - diplomacyApi.alliance.costs.found);
    expect(diplomacyApi.getCountry(game, "USA")!.alignment).toBe(pact.id);
  });

  it("a friend accepts an invitation, and the answer was known beforehand", () => {
    let game = start();
    game = step(game, registry, [{ type: "diplomacy/dev_influence", amount: 100 }, { type: "diplomacy/found_alliance", name: "Pact", color: "" }]);
    expect(diplomacyApi.wouldJoin(game, ours(game).id, "CAN").accept).toBe(true);
    game = step(game, registry, [{ type: "diplomacy/invite", country: "CAN" }]);
    expect(ours(game).members).toContain("CAN");
    expect(diplomacyApi.getCountry(game, "CAN")!.alignment).toBe(ours(game).id);
  });

  it("a country that does not like us refuses, and says why in plain words", () => {
    let game = withPact();
    const answer = diplomacyApi.wouldJoin(game, ours(game).id, "MEX");
    expect(answer.accept).toBe(false);
    expect(answer.reason).toMatch(/do not like us enough/);
    game = step(game, registry, [{ type: "diplomacy/invite", country: "MEX" }]);
    expect(ours(game).members).not.toContain("MEX");
    expect(ours(game).log.some((l) => l.text.includes("Mexico said no"))).toBe(true);
    // the leader of another bloc and a hostile regime give their own reasons
    expect(diplomacyApi.wouldJoin(game, ours(game).id, "GBR").reason).toMatch(/lead/);
    expect(diplomacyApi.wouldJoin(game, ours(game).id, "GER").accept).toBe(false);
    // asking again right away is not allowed
    expect(diplomacyApi.canInvite(game, "MEX")).toMatch(/wait/);
  });

  it("heavier demands make a country less likely to join", () => {
    let game = withPact();
    const light = diplomacyApi.wouldJoin(game, ours(game).id, "AST").score;
    game = step(game, registry, [{ type: "diplomacy/set_requirements", requirements: { army: 3, dues: 3, troops: true } }]);
    expect(diplomacyApi.wouldJoin(game, ours(game).id, "AST").score).toBeLessThan(light);
  });

  it("members are measured against what we ask, month by month, with a reason", () => {
    let game = withPact([{ type: "diplomacy/set_requirements", requirements: { army: 2, dues: 2 } }]);
    const army = diplomacyApi.getCountry(game, "CAN")!.army;
    game = runDays(game, registry, 95);
    const row = diplomacyApi.getCompliance(game, ours(game).id).find((r) => r.id === "CAN")!;
    const cell = (kind: string) => row.cells.find((c) => c.kind === kind)!;
    expect(cell("army").active).toBe(true);
    expect(cell("army").history.length).toBeGreaterThanOrEqual(3);
    expect(cell("army").score).toBeLessThan(1);
    expect(cell("army").why).toMatch(/under the pledge/);
    expect(cell("army").trend).toBe(1); // a willing member is building up
    expect(diplomacyApi.getCountry(game, "CAN")!.army).toBeGreaterThan(army);
    expect(cell("dues").why).toBe("paid in full");
    expect(row.paid).toBeGreaterThan(0);
    expect(ours(game).fund.some((v) => v > 0)).toBe(true);
    expect(cell("troops").active).toBe(false);
  });

  it("a named rival: a willing member cuts its ties", () => {
    let game = withPact([{ type: "diplomacy/set_requirements", requirements: { rival: "JPN" } }]);
    game = runDays(game, registry, 40);
    const row = diplomacyApi.getCompliance(game, ours(game).id).find((r) => r.id === "CAN")!;
    expect(row.cells.find((c) => c.kind === "embargo")!.why).toBe("no dealings with Japan");
  });

  it("strict demands on an unwilling member wear the tie thin until it walks out", () => {
    let game = withPact([{ type: "diplomacy/set_requirements", requirements: { army: 3, dues: 3, troops: true, rival: "GBR" } }, { type: "diplomacy/dev_opinion", country: "CAN", value: -90 }]);
    game = runDays(game, registry, 70);
    const row = diplomacyApi.getCompliance(game, ours(game).id).find((r) => r.id === "CAN")!;
    expect(row.strain).toBeGreaterThan(0);
    expect(row.cells.find((c) => c.kind === "dues")!.score).toBeLessThan(1);
    for (let i = 0; i < 30 && ours(game).members.includes("CAN"); i++) game = runDays(game, registry, 31);
    expect(ours(game).members).not.toContain("CAN");
    expect(ours(game).log.some((l) => l.text.includes("demands were too heavy"))).toBe(true);
  });

  it("the leader can warn, sanction and expel, each at a price", () => {
    let game = withPact();
    const opinion = diplomacyApi.getOpinionOfUs(game, "CAN");
    game = step(game, registry, [{ type: "diplomacy/lead_member", action: "warn", country: "CAN" }]);
    expect(diplomacyApi.getOpinionOfUs(game, "CAN")).toBeLessThan(opinion);
    expect(diplomacyApi.canLead(game, "warn", "CAN")).toMatch(/warned/);
    const gdp = diplomacyApi.getCountry(game, "CAN")!.gdp;
    game = step(game, registry, [{ type: "diplomacy/lead_member", action: "sanction", country: "CAN" }]);
    expect(diplomacyApi.getCountry(game, "CAN")!.gdp).toBeLessThan(gdp);
    const willing = diplomacyApi.getCompliance(game, ours(game).id)[0].willingness;
    expect(willing).toBeGreaterThan(0.5);
    const before = diplomacyApi.getOpinionOfUs(game, "CAN");
    game = step(game, registry, [{ type: "diplomacy/lead_member", action: "expel", country: "CAN" }]);
    expect(ours(game).members).toEqual(["USA"]);
    expect(diplomacyApi.getOpinionOfUs(game, "CAN")).toBeLessThan(before - 15);
    expect(diplomacyApi.getCountry(game, "CAN")!.alignment).toBe("none");
  });

  it("when a member is attacked the others join the war", () => {
    let game = withPact();
    game = step(game, registry, [{ type: "diplomacy/dev_tension", value: 60 }, { type: "diplomacy/dev_war", attacker: "JPN", defender: "USA" }]);
    const war = diplomacyApi.getWarsOf(game, "USA")[0];
    expect(war.defenders).toContain("CAN");
    expect(diplomacyApi.getDefenders(game, "CAN")).toContain("USA");
  });

  it("we can ask to join someone else's alliance, and leave it again", () => {
    let game = start();
    game = step(game, registry, [{ type: "diplomacy/dev_opinion", country: "GBR", value: 40 }]);
    expect(diplomacyApi.wouldJoin(game, "allies", "USA").accept).toBe(true);
    game = step(game, registry, [{ type: "diplomacy/ask_join", allianceId: "allies" }]);
    expect(diplomacyApi.getAllianceOf(game, "USA")!.id).toBe("allies");
    game = runDays(game, registry, 40);
    expect(diplomacyApi.getCompliance(game, "allies").some((r) => r.id === "USA")).toBe(true);
    game = step(game, registry, [{ type: "diplomacy/leave_alliance" }]);
    expect(diplomacyApi.getAllianceOf(game, "USA")).toBeUndefined();
    expect(diplomacyApi.getAlliance(game, "allies")!.leader).toBe("GBR");
  });

  it("an old save without alliances gets them from its alignments", () => {
    const game = start();
    const old = JSON.parse(JSON.stringify(game)) as GameState;
    const slice = old.modules.diplomacy as Record<string, unknown>;
    delete slice.alliances; delete slice.allianceOrder; delete slice.offers; delete slice.payDues;
    expect(diplomacyApi.getAlliances(old)).toEqual([]);
    const next = runDays(old, registry, 1);
    expect(diplomacyApi.getAlliance(next, "allies")!.members).toContain("FRA");
    expect(diplomacyApi.getAlliance(next, "axis")!.leader).toBe("GER");
  });

  it("the leader can call the allies into a war it started", () => {
    let game = withPact([{ type: "diplomacy/dev_opinion", country: "CAN", value: 40 }]);
    game = step(game, registry, [{ type: "diplomacy/declare_war", target: "MEX" }]);
    const war = diplomacyApi.getWarsOf(game, "USA")[0];
    expect(war.attackers).toEqual(["USA"]);
    const before = diplomacyApi.getInfluence(game);
    game = step(game, registry, [{ type: "diplomacy/call_allies", warId: war.id }]);
    expect(diplomacyApi.getInfluence(game)).toBe(before - diplomacyApi.alliance.costs.call);
    expect(diplomacyApi.getWarsOf(game, "USA")[0].attackers).toContain("CAN");
  });

  it("a country we make our puppet at the peace table joins our alliance", () => {
    let game = withPact();
    game = answerAll(step(game, registry, [{ type: "diplomacy/declare_war", target: "MEX" }]));
    const id = diplomacyApi.getWarsOf(game, "USA")[0].id;
    game = structuredClone(game);
    (game.modules.diplomacy as { wars: Array<{ id: string; score: number }> }).wars.find((w) => w.id === id)!.score = 100;
    game = answerAll(runDays(game, registry, 14));
    game = step(game, registry, [{ type: "military/peace", warId: id, demands: ["puppet"] }]);
    game = step(game, registry);
    expect(diplomacyApi.hasTreaty(game, "USA", "MEX", "puppet")).toBe(true);
    expect(ours(game).members).toContain("MEX");
    expect(diplomacyApi.getCountry(game, "MEX")!.alignment).toBe(ours(game).id);
    // and it does as it is told
    expect(diplomacyApi.getCompliance(game, ours(game).id).find((r) => r.id === "MEX")!.willingness).toBeGreaterThan(0.9);
  });
});
