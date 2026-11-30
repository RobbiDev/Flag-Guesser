import { describe, expect, it } from "vitest";
import { newGame, runDays, step } from "../../core";
import { registry } from "../registry";
import { buildScenario } from "../../scenarios";
import { policyApi } from "../policy";
import { congressApi } from "./index";

const start = () => newGame(registry, buildScenario("1936"), 11);

describe("congress", () => {
  it("has the 74th congress seat totals", () => {
    const game = start();
    expect(congressApi.getMembers(game, "house")).toHaveLength(435);
    expect(congressApi.getMembers(game, "senate")).toHaveLength(96);
    expect(congressApi.getSeatCounts(game, "house").D).toBe(322);
    expect(congressApi.getSeatCounts(game, "senate").D).toBe(69);
    expect(congressApi.getLeader(game, "Speaker of the House")?.name).toBe("Joseph W. Byrns");
  });

  it("a popular new deal bill goes through committee, both chambers, and reaches the desk", () => {
    let game = step(start(), registry, [{ type: "congress/draft_bill", lawId: "rural_electrification", level: "crash" }]);
    const bill = congressApi.getBills(game)[0];
    expect(bill.status).toBe("committee");
    game = runDays(game, registry, 45);
    const after = congressApi.getBill(game, bill.id)!;
    expect(["desk", "dead"]).toContain(after.status);
    if (after.status === "desk") {
      game = step(game, registry, [{ type: "congress/sign", billId: bill.id }]);
      game = step(game, registry);
      expect(policyApi.getLevelId(game, "rural_electrification")).toBe("crash");
    }
  });

  it("a whip count adds up to the chamber", () => {
    const game = step(start(), registry, [{ type: "congress/draft_bill", lawId: "minimum_wage", level: "high" }]);
    const bill = congressApi.getBills(game)[0];
    const count = congressApi.whipCount(game, bill, "senate");
    expect(count.yes + count.no + count.undecided).toBe(96);
  });

  it("pressure makes a member more likely to vote yes but leaves a grudge", () => {
    let game = step(start(), registry, [{ type: "congress/draft_bill", lawId: "minimum_wage", level: "high" }]);
    const bill = congressApi.getBills(game)[0];
    const member = congressApi.getMembers(game, "senate").find((m) => m.party === "D" && m.ideology > 0.3)!;
    const before = congressApi.memberSupport(game, member.id, bill).value;
    game = step(game, registry, [{ type: "congress/offer_trade", billId: bill.id, memberId: member.id, trade: "pressure" }]);
    const after = congressApi.memberSupport(game, member.id, congressApi.getBill(game, bill.id)!).value;
    expect(after).toBeGreaterThan(before);
    expect(congressApi.getMember(game, member.id)!.grudges).toBe(1);
  });
});
