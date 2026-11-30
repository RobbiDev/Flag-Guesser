// daily congress: bills move, confirmations get voted on, congress writes its own bills

import type { BusEvent, ModuleContext } from "../../core";
import { clockApi, CLOCK_EVENTS } from "../clock";
import { executiveApi } from "../executive";
import { LAWS, policyApi } from "../policy";
import { territoryApi } from "../territory";
import { regimeApi } from "../regime";
import { advanceBill, CONGRESS_EVENTS } from "./bills";
import { LAW_AXIS } from "./data/stances";
import { newMember } from "./generate";
import { newBill } from "./orders";
import type { CongressParty, CongressState, Member } from "./state";

const LIVE = ["committee", "house", "senate", "override"];

export function tickCongress(congress: CongressState, ctx: ModuleContext): CongressState {
  const day = ctx.game.meta.day;
  // a suspended congress doesn't meet
  if (regimeApi.congressSuspended(ctx.game)) return congress;
  for (const bill of congress.bills) if (LIVE.includes(bill.status)) advanceBill(ctx, congress, bill);

  // keep the list from growing forever
  const finished = congress.bills.filter((b) => !LIVE.includes(b.status) && b.status !== "desk");
  if (finished.length > 40) {
    const drop = new Set(finished.slice(0, finished.length - 40).map((b) => b.id));
    congress.bills = congress.bills.filter((b) => !drop.has(b.id));
  }

  for (const confirmation of [...congress.confirmations]) {
    if (confirmation.voteDay > day) continue;
    congress.confirmations = congress.confirmations.filter((c) => c.id !== confirmation.id);
    const party = executiveApi.getParty(ctx.game);
    let yes = 0;
    let no = 0;
    for (const id of congress.order) {
      const m = congress.members[id];
      if (m.chamber !== "senate") continue;
      const support = 0.55 + (m.party === party ? 0.15 : -0.1) - Math.abs(m.ideology - confirmation.ideology) * 0.3 + m.loyalty * 0.1;
      if (ctx.rng.chance(Math.max(0, Math.min(1, support)))) yes += 1;
      else no += 1;
    }
    ctx.emit({
      type: CONGRESS_EVENTS.confirmationResult,
      payload: { ...confirmation.payload, kind: confirmation.kind, name: confirmation.name, title: confirmation.title, confirmed: yes > no, yes, no },
    });
  }
  return congress;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

// now and then congress writes a bill of its own and sends it to your desk
function congressWritesBill(congress: CongressState, ctx: ModuleContext) {
  if (!policyApi.isActive(ctx.game) || !ctx.rng.chance(0.12)) return;
  const center = median(congress.order.map((id) => congress.members[id].ideology));
  const candidates = LAWS.filter((law) => (LAW_AXIS[law.id] ?? 0) !== 0 && !congress.bills.some((b) => b.lawId === law.id && LIVE.includes(b.status)));
  if (!candidates.length) return;
  const law = ctx.rng.pick(candidates);
  const index = policyApi.getLevelIndex(ctx.game, law.id);
  // congress pulls toward its own middle
  const step = -center * (LAW_AXIS[law.id] ?? 0) > 0 ? 1 : -1;
  const target = law.levels[index + step];
  if (!target) return;
  congress.bills.push(newBill(congress, ctx.game.meta.day, {
    kind: "law", lawId: law.id, level: target.id, fromLevel: law.levels[index].id, title: `${law.name}: ${target.label}`, sponsor: "congress",
  }));
}

export function onCongressEvent(congress: CongressState, event: BusEvent, ctx: ModuleContext): CongressState {
  const p = event.payload ?? {};
  const day = ctx.game.meta.day;
  switch (event.type) {
    case CLOCK_EVENTS.newMonth:
      congressWritesBill(congress, ctx);
      break;
    case CLOCK_EVENTS.newYear:
      for (const id of congress.order) congress.members[id].age += 1;
      break;
    case CONGRESS_EVENTS.requestConfirmation:
      congress.confirmations.push({
        id: `conf_${congress.nextId++}`,
        kind: String(p.kind),
        name: String(p.name),
        title: String(p.title ?? ""),
        ideology: Number(p.ideology ?? 0),
        payload: p,
        voteDay: day + 12,
      });
      break;
    case CONGRESS_EVENTS.memberDied: {
      const member = p.memberId ? congress.members[String(p.memberId)] : congress.order.map((id) => congress.members[id]).find((m) => m.role === p.role);
      if (member) replaceMember(congress, member, member.party, ctx, true);
      break;
    }
    case "congress/introduce_special": {
      // historical or event-driven bills that congress writes on its own
      const specialId = String(p.specialId);
      if (congress.bills.some((b) => b.specialId === specialId && LIVE.includes(b.status))) break;
      const bill = newBill(congress, day, { kind: "special", specialId, title: String(p.title ?? specialId), sponsor: "congress" });
      bill.stageDay = day + Number(p.days ?? 10);
      congress.bills.push(bill);
      break;
    }
    case "congress/request_appropriation": {
      const bill = newBill(congress, day, { kind: "special", specialId: "appropriation", title: String(p.title ?? "Appropriation"), sponsor: "president" });
      bill.appropriation = {
        amount: Number(p.amount ?? 0),
        ...(p.stateId ? { stateId: String(p.stateId) } : {}),
        axis: Number(p.axis ?? 0.5),
        controversy: Number(p.controversy ?? 0.4),
        onEnact: (p.onEnact as Array<{ type: string; payload: Record<string, unknown> }>) ?? [],
      };
      congress.bills.push(bill);
      break;
    }
    case "congress/adjust_loyalty":
      for (const id of congress.order) {
        const m = congress.members[id];
        if (m.stateId === p.stateId) m.loyalty = Math.max(0, Math.min(1, Math.round((m.loyalty + Number(p.value ?? 0)) * 100) / 100));
      }
      break;
    case "territory/borders_changed": {
      const kind = String(p.kind);
      const year = clockApi.getDate(ctx.game).year;
      if (kind === "merge") {
        const from = String(p.from);
        const into = String(p.into);
        // the merged-away state's senators lose their seats; its house members now represent the new state
        for (const id of [...congress.order]) {
          const m = congress.members[id];
          if (m.stateId !== from) continue;
          if (m.chamber === "senate") {
            congress.order = congress.order.filter((x) => x !== id);
            delete congress.members[id];
            for (const c of congress.committees) if (c.chairId === id) c.chairId = congress.order.find((x) => congress.members[x].chamber === "senate") ?? c.chairId;
          } else {
            m.stateId = into;
          }
        }
      }
      if (kind === "split" || kind === "move_counties") {
        const from = String(p.from);
        const to = kind === "split" ? String(p.newId) : String(p.into);
        const usState = territoryApi.getState(ctx.game, to);
        const house = congress.order.filter((id) => congress.members[id].chamber === "house" && congress.members[id].stateId === from && !congress.members[id].role);
        for (const id of house.slice(0, Number(p.seats ?? 0))) congress.members[id].stateId = to;
        if (kind === "split" && usState?.senateSeats) {
          for (let i = 0; i < 2; i++) {
            const party = ctx.rng.chance(0.5 + (usState.lean ?? 0) * 0.4) ? "D" : "R";
            const member = newMember(ctx.rng, `m${congress.nextId++}`, "senate", to, party, usState.lean, usState.region, year);
            member.senateClass = ((i + 1) as 1 | 2);
            congress.members[member.id] = member;
            congress.order.push(member.id);
          }
        }
      }
      ctx.emit({ type: CONGRESS_EVENTS.compositionChanged, payload: { reason: "redraw" } });
      break;
    }
    case "elections/held":
      holdElections(congress, ctx, p);
      break;
  }
  return congress;
}

function replaceMember(congress: CongressState, member: Member, party: CongressParty, ctx: ModuleContext, death: boolean) {
  const usState = territoryApi.getState(ctx.game, member.stateId);
  const fresh = newMember(ctx.rng, `m${congress.nextId++}`, member.chamber, member.stateId, party, usState?.lean ?? 0, usState?.region ?? "midwest", clockApi.getDate(ctx.game).year);
  if (member.senateClass) fresh.senateClass = member.senateClass;
  // leadership passes to the next in line, a fresh face takes the seat
  if (member.role) {
    if (member.role === "Speaker of the House") {
      const leader = congress.order.map((id) => congress.members[id]).find((m) => m.role === "House Majority Leader");
      if (leader) leader.role = "Speaker of the House";
    } else if (party === member.party) {
      fresh.role = member.role;
    }
  }
  const index = congress.order.indexOf(member.id);
  delete congress.members[member.id];
  congress.members[fresh.id] = fresh;
  congress.order[index] = fresh.id;
  for (const committee of congress.committees) {
    if (committee.chairId === member.id) {
      const heir = congress.order.find((id) => congress.members[id].chamber === committee.chamber && congress.members[id].party === executiveApi.getParty(ctx.game) && !congress.members[id].role);
      committee.chairId = heir ?? fresh.id;
      if (heir) congress.members[heir].role = `${committee.name} chair`;
    }
  }
  if (death) ctx.emit({ type: CONGRESS_EVENTS.compositionChanged, payload: { reason: "death", name: member.name, stateId: member.stateId } });
}

// elections: each seat up for grabs goes to whoever won that state's vote,
// with a little incumbent advantage
function holdElections(congress: CongressState, ctx: ModuleContext, p: Record<string, unknown>) {
  const shares = (p.democraticShare ?? {}) as Record<string, number>;
  const senateClass = Number(p.senateClass ?? 0);
  let flips = 0;
  for (const id of [...congress.order]) {
    const member = congress.members[id];
    const up = member.chamber === "house" || member.senateClass === senateClass;
    if (!up) continue;
    const dShare = shares[member.stateId] ?? 0.5;
    if (member.party === "P" || member.party === "FL") {
      if (ctx.rng.chance(0.25)) {
        replaceMember(congress, member, dShare > 0.5 ? "D" : "R", ctx, false);
        flips += 1;
      }
      continue;
    }
    const own = member.party === "D" ? dShare : 1 - dShare;
    // each seat gets its own local swing
    const keeps = own + 0.04 + ctx.rng.normal(0, 0.07) > 0.5;
    if (!keeps) {
      replaceMember(congress, member, member.party === "D" ? "R" : "D", ctx, false);
      flips += 1;
    } else if (member.age > 72 && ctx.rng.chance(0.3)) {
      // retired, same party holds the seat
      replaceMember(congress, member, member.party, ctx, false);
    }
  }
  congress.congressNumber += 1;
  ctx.emit({ type: CONGRESS_EVENTS.compositionChanged, payload: { reason: "election", flips } });
}
