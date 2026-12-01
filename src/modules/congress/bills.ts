// moving bills through committee, the house, the senate and the president's desk

import type { ModuleContext } from "../../core";
import { LAWS_BY_ID, POLICY_EVENTS } from "../policy";
import { SPECIAL_BILLS_BY_ID } from "./data/specialBills";
import type { Bill, Chamber, CongressState } from "./state";
import { memberSupport } from "./votes";

export const CONGRESS_EVENTS = {
  billPassed: "congress/bill_passed", // payload: { billId, title, chamber }
  billFailed: "congress/bill_failed", // payload: { billId, title, reason }
  lawSigned: "congress/law_signed", // payload: { billId, lawId?, level?, fromLevel?, specialId? }
  billOnDesk: "congress/bill_on_desk",
  vetoOverridden: "congress/veto_overridden",
  confirmationResult: "congress/confirmation_result",
  compositionChanged: "congress/composition_changed",
  // requests
  requestConfirmation: "congress/request_confirmation",
  memberDied: "congress/member_died", // payload: { memberId } or { role }
} as const;

export function billCategory(bill: Bill): string {
  if (bill.appropriation) return "economy";
  if (bill.kind === "special") return "special";
  return LAWS_BY_ID[bill.lawId ?? ""]?.category ?? "economy";
}

export function committeesFor(congress: CongressState, bill: Bill, chamber: Chamber) {
  const category = billCategory(bill);
  return congress.committees.filter((c) => c.chamber === chamber && c.categories.includes(category));
}

// the toughest chair decides whether the bill gets out
export function chairGate(ctx: ModuleContext, congress: CongressState, bill: Bill, chamber: Chamber) {
  let lowest = 1;
  let name = "";
  for (const committee of committeesFor(congress, bill, chamber)) {
    const chair = congress.members[committee.chairId];
    if (!chair) continue;
    const support = memberSupport(ctx.game, congress, chair, bill).value;
    if (support < lowest) {
      lowest = support;
      name = `${chair.name} (${committee.name})`;
    }
  }
  return { support: lowest, name };
}

export function castVotes(ctx: ModuleContext, congress: CongressState, bill: Bill, chamber: Chamber, bonus = 0) {
  let yes = 0;
  let no = 0;
  let strongNo = 0;
  for (const id of congress.order) {
    const member = congress.members[id];
    if (member.chamber !== chamber) continue;
    const support = memberSupport(ctx.game, congress, member, bill).value + bonus;
    let vote: boolean;
    if (support >= 0.56) vote = true;
    else if (support <= 0.44) vote = false;
    else vote = ctx.rng.chance((support - 0.44) / 0.12);
    if (vote) yes += 1;
    else no += 1;
    if (support < 0.3) strongNo += 1;
  }
  return { yes, no, strongNo };
}

function log(bill: Bill, day: number, text: string) {
  bill.log.push(`Day ${day}: ${text}`);
}

function fail(ctx: ModuleContext, bill: Bill, reason: string) {
  bill.status = "dead";
  log(bill, ctx.game.meta.day, reason);
  ctx.emit({ type: CONGRESS_EVENTS.billFailed, payload: { billId: bill.id, title: bill.title, reason }, causes: [{ label: reason }] });
}

export function enact(ctx: ModuleContext, bill: Bill, how: string) {
  bill.status = "signed";
  log(bill, ctx.game.meta.day, how);
  if (bill.appropriation) {
    for (const effect of bill.appropriation.onEnact) ctx.emit({ type: effect.type, payload: effect.payload });
  } else if (bill.kind === "law") {
    ctx.emit({ type: POLICY_EVENTS.enact, payload: { lawId: bill.lawId, level: bill.level, how: "congress" } });
  } else {
    for (const effect of SPECIAL_BILLS_BY_ID[bill.specialId ?? ""]?.onEnact ?? []) ctx.emit({ type: effect.type, payload: effect.payload });
  }
  for (const rider of bill.riders) {
    ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -rider.amount, label: `Rider for ${rider.stateId}` } });
    ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", stateId: rider.stateId, value: -0.004, days: 240, source: `rider:${bill.id}`, label: "Federal project money" } });
    ctx.emit({ type: "population/set_source", payload: { key: `rider:${bill.id}:${rider.stateId}`, target: "approval", stateId: rider.stateId, value: 3, label: "Federal project money", days: 240 } });
  }
  ctx.emit({
    type: CONGRESS_EVENTS.lawSigned,
    payload: { billId: bill.id, title: bill.title, lawId: bill.lawId, level: bill.level, fromLevel: bill.fromLevel, specialId: bill.specialId, sponsor: bill.sponsor },
  });
}

// called every day for every live bill
export function advanceBill(ctx: ModuleContext, congress: CongressState, bill: Bill) {
  const day = ctx.game.meta.day;
  if (day < bill.stageDay) return;
  const senateSize = congress.order.filter((id) => congress.members[id].chamber === "senate").length;

  switch (bill.status) {
    case "committee": {
      const gate = chairGate(ctx, congress, bill, "house");
      if (gate.support < 0.33 && !bill.dischargeUsed) {
        if (day - bill.createdDay > 70) return fail(ctx, bill, `Died in committee. ${gate.name} never let it out.`);
        if (!bill.log.some((l) => l.includes("bottled"))) log(bill, day, `${gate.name} has it bottled up in committee. A discharge petition could force it out.`);
        bill.stageDay = day + 7;
        return;
      }
      bill.status = "house";
      bill.stageDay = day + (gate.support > 0.7 ? 4 : 10);
      log(bill, day, gate.support > 0.7 ? `${gate.name} fast-tracked it to the floor.` : "Reported out of committee.");
      return;
    }
    case "house": {
      const votes = castVotes(ctx, congress, bill, "house");
      bill.houseVote = { yes: votes.yes, no: votes.no };
      if (votes.yes <= votes.no) return fail(ctx, bill, `Failed in the House, ${votes.yes} to ${votes.no}.`);
      log(bill, day, `Passed the House, ${votes.yes} to ${votes.no}.`);
      ctx.emit({ type: CONGRESS_EVENTS.billPassed, payload: { billId: bill.id, title: bill.title, chamber: "house", yes: votes.yes, no: votes.no } });
      bill.status = "senate";
      bill.stageDay = day + 10;
      return;
    }
    case "senate": {
      const gate = chairGate(ctx, congress, bill, "senate");
      if (gate.support < 0.3 && !bill.dischargeUsed) {
        if (day - bill.createdDay > 120) return fail(ctx, bill, `Died in the Senate. ${gate.name} sat on it.`);
        if (!bill.log.some((l) => l.includes("Senate committee"))) log(bill, day, `${gate.name} is holding it in Senate committee.`);
        bill.stageDay = day + 7;
        return;
      }
      const votes = castVotes(ctx, congress, bill, "senate");
      const cloture = Math.ceil((senateSize * 2) / 3);
      // a determined third of the senate can talk a controversial bill to death
      if (votes.strongNo > senateSize - cloture && billControversyOf(bill) >= 0.5) {
        bill.senateVote = { yes: votes.yes, no: votes.no, cloture: { yes: votes.yes, needed: cloture } };
        if (votes.yes < cloture) return fail(ctx, bill, `Filibustered. Cloture got ${votes.yes} votes, it needed ${cloture}.`);
        log(bill, day, `Cloture invoked, ${votes.yes} votes. The filibuster is broken.`);
      }
      bill.senateVote = { ...(bill.senateVote ?? {}), yes: votes.yes, no: votes.no };
      // a tie goes to the vice president, who votes with the president
      const passes = votes.yes > votes.no || (votes.yes === votes.no && bill.sponsor === "president");
      if (!passes) return fail(ctx, bill, `Failed in the Senate, ${votes.yes} to ${votes.no}.`);
      log(bill, day, `Passed the Senate, ${votes.yes} to ${votes.no}.`);
      bill.status = "desk";
      // no stopping the clock: it waits on the desk under the congress badge (robby asked)
      ctx.emit({ type: CONGRESS_EVENTS.billOnDesk, payload: { billId: bill.id, title: bill.title, sponsor: bill.sponsor } });
      return;
    }
    case "override": {
      const house = castVotes(ctx, congress, bill, "house", 0.04);
      const senate = castVotes(ctx, congress, bill, "senate", 0.04);
      bill.overrideVote = { house: house.yes, senate: senate.yes };
      const houseOk = house.yes >= Math.ceil(((house.yes + house.no) * 2) / 3);
      const senateOk = senate.yes >= Math.ceil(((senate.yes + senate.no) * 2) / 3);
      if (houseOk && senateOk) {
        ctx.emit({ type: CONGRESS_EVENTS.vetoOverridden, payload: { billId: bill.id, title: bill.title } });
        enact(ctx, bill, `Veto overridden (House ${house.yes}, Senate ${senate.yes}).`);
      } else {
        bill.status = "vetoed";
        log(bill, day, `Override failed (House ${house.yes}, Senate ${senate.yes}). The veto stands.`);
      }
      return;
    }
  }
}

function billControversyOf(bill: Bill) {
  if (bill.appropriation) return bill.appropriation.controversy;
  if (bill.kind === "special") return SPECIAL_BILLS_BY_ID[bill.specialId ?? ""]?.controversy ?? 0.5;
  return LAWS_BY_ID[bill.lawId ?? ""]?.controversy ?? 0.5;
}
