// how a member feels about a bill. pure function so the whip count, the vote
// and the ui all agree.

import { hashString, type GameState } from "../../core";
import { executiveApi } from "../executive";
import { GROUP_IDS, LAWS_BY_ID, type LawLevel } from "../policy";
import { populationApi } from "../population";
import { LAW_AXIS } from "./data/stances";
import { SPECIAL_BILLS_BY_ID } from "./data/specialBills";
import type { Bill, CongressState, Member, TradeKind } from "./state";

export const TRADE_INFO: Record<TradeKind, { label: string; support: number; capital: number; money: number; describe: string }> = {
  project: { label: "Home-state project", support: 0.22, capital: 0, money: 25, describe: "$25M for a post office, bridge or dam back home" },
  endorsement: { label: "Endorsement", support: 0.12, capital: 3, money: 0, describe: "You campaign for them in November" },
  appointment: { label: "Appointment", support: 0.28, capital: 6, money: 0, describe: "Their pick gets a federal judgeship or a postmaster job" },
  pressure: { label: "Pressure", support: 0.18, capital: 2, money: 0, describe: "Remind them who controls patronage. They won't forget." },
};

export type Position = "yes" | "no" | "undecided";

// how much a bill's direction moves: + is the liberal direction
export function billDirection(bill: Bill): number {
  if (bill.appropriation) return bill.appropriation.axis;
  if (bill.kind === "special") return SPECIAL_BILLS_BY_ID[bill.specialId ?? ""]?.axis ?? 0;
  const law = LAWS_BY_ID[bill.lawId ?? ""];
  if (!law) return 0;
  const from = law.levels.findIndex((l) => l.id === bill.fromLevel);
  const to = law.levels.findIndex((l) => l.id === bill.level);
  return (to - from) * (LAW_AXIS[law.id] ?? 0);
}

export function billControversy(bill: Bill): number {
  if (bill.appropriation) return bill.appropriation.controversy;
  if (bill.kind === "special") return SPECIAL_BILLS_BY_ID[bill.specialId ?? ""]?.controversy ?? 0.5;
  return LAWS_BY_ID[bill.lawId ?? ""]?.controversy ?? 0.5;
}

function approvalOf(level: LawLevel | undefined, group: string): number {
  return (level?.effects ?? []).filter((e) => e.target === "approval" && (!e.group || e.group === group)).reduce((s, e) => s + e.value, 0);
}

function unemploymentOf(level: LawLevel | undefined): number {
  return (level?.effects ?? []).filter((e) => e.target === "unemployment").reduce((s, e) => s + e.value, 0);
}

// would this bill make people back home happier? (in approval points)
export function homeStateEffect(game: GameState, bill: Bill, stateId: string): number {
  if (bill.kind !== "law") return 0;
  const law = LAWS_BY_ID[bill.lawId ?? ""];
  if (!law) return 0;
  const from = law.levels.find((l) => l.id === bill.fromLevel);
  const to = law.levels.find((l) => l.id === bill.level);
  const people = populationApi.getStatePeople(game, stateId);
  let total = 0;
  for (const group of GROUP_IDS) {
    const share = people?.groups[group].share ?? 1 / GROUP_IDS.length;
    total += share * (approvalOf(to, group) - approvalOf(from, group));
  }
  total -= (unemploymentOf(to) - unemploymentOf(from)) * 100 * 0.8;
  return total;
}

// the same member and bill always get the same personal quirk
function quirk(memberId: string, billId: string): number {
  return (hashString(`${memberId}:${billId}`) / 4294967296 - 0.5) * 0.18;
}

export interface SupportBreakdown {
  value: number;
  parts: Array<{ label: string; value: number }>;
}

export function memberSupport(game: GameState, _congress: CongressState, member: Member, bill: Bill): SupportBreakdown {
  const parts: Array<{ label: string; value: number }> = [];
  const direction = billDirection(bill);
  parts.push({ label: "Ideology", value: -member.ideology * direction * 0.3 });

  const presidentParty = executiveApi.getParty(game);
  const sameParty = member.party === presidentParty;
  if (bill.sponsor === "president") {
    parts.push({ label: sameParty ? "Party loyalty" : "Opposition party", value: sameParty ? 0.06 + member.loyalty * 0.16 : -0.1 + member.loyalty * 0.08 });
  } else {
    parts.push({ label: "Congress wrote it", value: 0.08 });
  }

  const home = homeStateEffect(game, bill, member.stateId);
  if (Math.abs(home) > 0.05) parts.push({ label: "Back home", value: Math.max(-0.2, Math.min(0.2, home / 18)) });

  if (bill.riders.some((r) => r.stateId === member.stateId)) parts.push({ label: "Spending for their state", value: 0.18 });
  if (bill.appropriation?.stateId === member.stateId) parts.push({ label: "The project is in their state", value: 0.25 });

  for (const trade of bill.trades[member.id] ?? []) parts.push({ label: TRADE_INFO[trade].label, value: TRADE_INFO[trade].support });

  if (member.grudges) parts.push({ label: "Grudges against you", value: -0.03 * member.grudges });
  if (member.favors) parts.push({ label: "Owes you", value: Math.min(0.1, 0.02 * member.favors) });

  parts.push({ label: "Controversy", value: -billControversy(bill) * 0.12 });
  const special = bill.kind === "special" ? SPECIAL_BILLS_BY_ID[bill.specialId ?? ""] : undefined;
  if (special?.partyPenalty) parts.push({ label: "Political earthquake", value: -special.partyPenalty });

  // a popular president drags votes along
  const approval = populationApi.isActive(game) ? populationApi.getApproval(game) : 50;
  if (bill.sponsor === "president") parts.push({ label: "Your approval", value: (approval - 50) / 250 });

  parts.push({ label: "Personal quirks", value: quirk(member.id, bill.id) });
  const value = Math.max(0, Math.min(1, 0.5 + parts.reduce((s, p) => s + p.value, 0)));
  return { value, parts };
}

export function position(support: number): Position {
  if (support >= 0.56) return "yes";
  if (support <= 0.44) return "no";
  return "undecided";
}

export interface WhipCount {
  yes: number;
  no: number;
  undecided: number;
  total: number;
  members: Array<{ id: string; support: number; position: Position }>;
}

export function whipCount(game: GameState, congress: CongressState, bill: Bill, chamber: "house" | "senate"): WhipCount {
  const result: WhipCount = { yes: 0, no: 0, undecided: 0, total: 0, members: [] };
  for (const id of congress.order) {
    const member = congress.members[id];
    if (member.chamber !== chamber) continue;
    const support = memberSupport(game, congress, member, bill).value;
    const p = position(support);
    result[p] += 1;
    result.total += 1;
    result.members.push({ id, support, position: p });
  }
  return result;
}
