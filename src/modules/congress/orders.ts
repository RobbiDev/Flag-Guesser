// what the president can do with congress: write bills, buy votes, sign, veto

import type { ModuleContext, Order } from "../../core";
import { executiveApi } from "../executive";
import { regimeApi } from "../regime";
import { LAWS_BY_ID, policyApi } from "../policy";
import { CONGRESS_EVENTS, enact } from "./bills";
import { SPECIAL_BILLS_BY_ID } from "./data/specialBills";
import type { Bill, CongressState, TradeKind } from "./state";
import { TRADE_INFO } from "./votes";

export type CongressOrder =
  | { type: "congress/draft_bill"; lawId: string; level: string | number }
  | { type: "congress/draft_special"; specialId: string }
  | { type: "congress/add_rider"; billId: string; stateId: string }
  | { type: "congress/offer_trade"; billId: string; memberId: string; trade: TradeKind }
  | { type: "congress/discharge"; billId: string }
  | { type: "congress/sign"; billId: string }
  | { type: "congress/veto"; billId: string }
  | { type: "congress/withdraw"; billId: string }
  | { type: "congress/dev_pass"; billId: string };

export const RIDER_COST = 30;

export function draftCost(controversy: number): number {
  return Math.round(4 + controversy * 14);
}

function spend(ctx: ModuleContext, amount: number, label: string) {
  if (amount > 0) ctx.emit({ type: "executive/spend_capital", payload: { amount, label } });
}

export function handleCongressOrder(congress: CongressState, order: Order, ctx: ModuleContext): CongressState {
  const o = order as CongressOrder;
  const day = ctx.game.meta.day;
  if (regimeApi.congressSuspended(ctx.game) && o.type !== "congress/dev_pass") return congress;
  const findBill = (id: string) => congress.bills.find((b) => b.id === id);

  switch (o.type) {
    case "congress/draft_bill": {
      const law = LAWS_BY_ID[o.lawId];
      if (!law) break;
      const level = typeof o.level === "number" ? law.levels[o.level]?.id : o.level;
      const fromLevel = policyApi.getLevelId(ctx.game, law.id);
      if (!level || level === fromLevel || !law.levels.some((l) => l.id === level)) break;
      // one live bill per law at a time
      if (congress.bills.some((b) => b.lawId === law.id && ["committee", "house", "senate", "desk"].includes(b.status))) break;
      const cost = draftCost(law.controversy);
      if (!executiveApi.canAfford(ctx.game, cost)) break;
      spend(ctx, cost, `Drafted: ${law.name}`);
      const target = law.levels.find((l) => l.id === level)!;
      congress.bills.push(newBill(congress, day, { kind: "law", lawId: law.id, level, fromLevel, title: `${law.name}: ${target.label}`, sponsor: "president" }));
      break;
    }
    case "congress/draft_special": {
      const special = SPECIAL_BILLS_BY_ID[o.specialId];
      if (!special || congress.bills.some((b) => b.specialId === special.id && ["committee", "house", "senate", "desk"].includes(b.status))) break;
      if (!executiveApi.canAfford(ctx.game, special.capitalCost)) break;
      spend(ctx, special.capitalCost, `Drafted: ${special.name}`);
      for (const effect of special.onDraft ?? []) ctx.emit({ type: effect.type, payload: effect.payload });
      congress.bills.push(newBill(congress, day, { kind: "special", specialId: special.id, title: special.name, sponsor: "president" }));
      break;
    }
    case "congress/add_rider": {
      const bill = findBill(o.billId);
      if (!bill || !["committee", "house", "senate"].includes(bill.status)) break;
      if (bill.riders.some((r) => r.stateId === o.stateId)) break;
      bill.riders.push({ stateId: o.stateId, amount: RIDER_COST });
      bill.log.push(`Day ${day}: Added $${RIDER_COST}M in spending for ${o.stateId}.`);
      break;
    }
    case "congress/offer_trade": {
      const bill = findBill(o.billId);
      const member = congress.members[o.memberId];
      const info = TRADE_INFO[o.trade];
      if (!bill || !member || !info || !["committee", "house", "senate", "override"].includes(bill.status)) break;
      const existing = bill.trades[member.id] ?? [];
      if (existing.includes(o.trade)) break;
      if (o.trade === "appointment" && Object.values(bill.trades).flat().filter((t) => t === "appointment").length >= 5) break;
      if (!executiveApi.canAfford(ctx.game, info.capital)) break;
      spend(ctx, info.capital, `${info.label} for ${member.name}`);
      if (info.money) ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -info.money, label: `Project for ${member.name}` } });
      bill.trades[member.id] = [...existing, o.trade];
      if (o.trade === "pressure") {
        member.grudges += 1;
        member.loyalty = Math.max(0, Math.round((member.loyalty - 0.04) * 100) / 100);
      } else {
        member.favors += 1;
      }
      break;
    }
    case "congress/discharge": {
      const bill = findBill(o.billId);
      if (!bill || bill.dischargeUsed || !["committee", "senate"].includes(bill.status)) break;
      if (!executiveApi.canAfford(ctx.game, 12)) break;
      spend(ctx, 12, `Discharge petition: ${bill.title}`);
      bill.dischargeUsed = true;
      bill.stageDay = day;
      bill.log.push(`Day ${day}: Discharge petition forces it out of committee.`);
      break;
    }
    case "congress/sign": {
      const bill = findBill(o.billId);
      if (bill?.status === "desk") enact(ctx, bill, "Signed into law.");
      break;
    }
    case "congress/veto": {
      const bill = findBill(o.billId);
      if (bill?.status !== "desk") break;
      bill.log.push(`Day ${day}: Vetoed.`);
      if (bill.sponsor === "congress") {
        bill.status = "override";
        bill.stageDay = day + 6;
      } else {
        bill.status = "vetoed";
      }
      break;
    }
    case "congress/withdraw": {
      const bill = findBill(o.billId);
      if (bill && ["committee", "house", "senate"].includes(bill.status)) {
        bill.status = "dead";
        bill.log.push(`Day ${day}: Withdrawn by the White House.`);
      }
      break;
    }
    case "congress/dev_pass": {
      const bill = findBill(o.billId);
      if (bill && ["committee", "house", "senate", "desk", "override"].includes(bill.status)) {
        enact(ctx, bill, "Passed by developer fiat.");
        ctx.emit({ type: CONGRESS_EVENTS.billPassed, payload: { billId: bill.id, title: bill.title, chamber: "both" } });
      }
      break;
    }
  }
  return congress;
}

export function newBill(congress: CongressState, day: number, fields: Pick<Bill, "kind" | "title" | "sponsor"> & Partial<Bill>): Bill {
  const bill: Bill = {
    id: `bill_${congress.nextId++}`,
    riders: [],
    trades: {},
    status: fields.sponsor === "congress" ? "committee" : "committee",
    stageDay: day + 10,
    createdDay: day,
    log: [`Day ${day}: ${fields.sponsor === "president" ? "Sent to Congress by the White House." : "Introduced in Congress."}`],
    ...fields,
  };
  return bill;
}
