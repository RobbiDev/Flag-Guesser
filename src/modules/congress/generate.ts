// building the 74th congress: real leaders first, then generated members to
// fill every seat so the party totals come out right.

import { z } from "zod";
import type { InitContext, Rng } from "../../core";
import { charactersApi } from "../characters";
import { territoryApi } from "../territory";
import type { Chamber, CongressParty, CongressState, Member } from "./state";

const leaderSchema = z.object({
  name: z.string(),
  chamber: z.enum(["house", "senate"]),
  state: z.string(),
  party: z.enum(["D", "R", "P", "FL"]),
  ideology: z.number(),
  loyalty: z.number(),
  ambition: z.number(),
  age: z.number(),
  role: z.string().optional(),
  health: z.number().optional(),
});

const scenarioSchema = z.object({
  totals: z.object({
    house: z.object({ D: z.number(), R: z.number(), other: z.number() }),
    senate: z.object({ D: z.number(), R: z.number(), other: z.number() }),
  }),
  houseOthers: z.record(z.object({ party: z.enum(["P", "FL"]), seats: z.number() })),
  senateOthers: z.array(z.object({ state: z.string(), party: z.enum(["P", "FL"]) })),
  senateRepublicans: z.array(z.string()),
  leaders: z.array(leaderSchema),
  committees: z.array(z.object({ id: z.string(), name: z.string(), chamber: z.enum(["house", "senate"]), chairRole: z.string(), categories: z.array(z.string()) })),
});

// generated members lean with their party and a little with their state
export function memberIdeology(rng: Rng, party: CongressParty, lean: number, region: string): number {
  const base = party === "R" ? 0.45 : party === "D" ? (region === "south" ? 0.25 : -0.3) : -0.6;
  return Math.round(Math.max(-1, Math.min(1, base - lean * 0.1 + rng.normal(0, 0.22))) * 100) / 100;
}

export function newMember(rng: Rng, id: string, chamber: Chamber, stateId: string, party: CongressParty, lean: number, region: string, year: number): Member {
  const base = charactersApi.generate(rng, id, { ageMin: chamber === "senate" ? 42 : 34, ageMax: chamber === "senate" ? 72 : 66 });
  return {
    ...base,
    ideology: memberIdeology(rng, party, lean, region),
    loyalty: Math.round((party === "D" ? 0.45 + rng.next() * 0.45 : 0.05 + rng.next() * 0.35) * 100) / 100,
    chamber,
    stateId,
    party,
    grudges: 0,
    favors: 0,
    firstElected: year - rng.int(0, 14),
  };
}

export function initCongressState({ scenario, rng, game }: InitContext): CongressState {
  const data = scenarioSchema.parse(scenario.data.congress);
  const states = territoryApi.getStates(game).filter((s) => s.kind === "state");
  const year = scenario.startDate.year;
  const members: Record<string, Member> = {};
  const order: string[] = [];
  let next = 1;
  const add = (m: Member) => {
    members[m.id] = m;
    order.push(m.id);
  };

  // ---- house: work out how many seats each party gets in each state ----
  const houseParty: Record<string, Record<CongressParty, number>> = {};
  const fractions: Array<{ id: string; frac: number }> = [];
  let democrats = 0;
  for (const s of states) {
    const other = data.houseOthers[s.id];
    const free = s.houseSeats - (other?.seats ?? 0);
    const share = Math.max(0.05, Math.min(0.98, 0.5 + s.lean * 0.45));
    const exact = free * share;
    const d = Math.floor(exact);
    houseParty[s.id] = { D: d, R: free - d, P: other?.party === "P" ? other.seats : 0, FL: other?.party === "FL" ? other.seats : 0 };
    democrats += d;
    fractions.push({ id: s.id, frac: exact - d });
  }
  // largest remainder until the democratic total matches
  fractions.sort((a, b) => b.frac - a.frac || a.id.localeCompare(b.id));
  for (let i = 0; democrats < data.totals.house.D && i < fractions.length * 4; i++) {
    const pick = houseParty[fractions[i % fractions.length].id];
    if (pick.R > 0) {
      pick.R -= 1;
      pick.D += 1;
      democrats += 1;
    }
  }

  // ---- senate seats ----
  const senateParty: Record<string, CongressParty[]> = {};
  for (const s of states) senateParty[s.id] = [];
  for (const o of data.senateOthers) senateParty[o.state]?.push(o.party);
  for (const r of data.senateRepublicans) senateParty[r]?.push("R");
  for (const s of states) while (senateParty[s.id].length < 2) senateParty[s.id].push("D");

  // ---- real leaders take seats first ----
  const used: Record<string, Record<CongressParty, number>> = {};
  const senateUsed: Record<string, number> = {};
  for (const leader of data.leaders) {
    const s = states.find((x) => x.id === leader.state);
    if (!s) continue;
    const id = `m${next++}`;
    add({
      id, name: leader.name, age: leader.age, skill: 7, loyalty: leader.loyalty, ambition: leader.ambition,
      ideology: leader.ideology, traits: [], real: true, health: leader.health ?? 0.75,
      chamber: leader.chamber, stateId: leader.state, party: leader.party, ...(leader.role ? { role: leader.role } : {}),
      grudges: 0, favors: 0, firstElected: year - 10,
    });
    if (leader.chamber === "house") {
      used[leader.state] ??= { D: 0, R: 0, P: 0, FL: 0 };
      used[leader.state][leader.party] += 1;
    } else {
      const seats = senateParty[leader.state];
      const index = seats.indexOf(leader.party);
      if (index >= 0) seats.splice(index, 1);
      senateUsed[leader.state] = (senateUsed[leader.state] ?? 0) + 1;
    }
  }

  // ---- everyone else ----
  for (const s of states) {
    for (const party of ["D", "R", "P", "FL"] as CongressParty[]) {
      const count = houseParty[s.id][party] - (used[s.id]?.[party] ?? 0);
      for (let i = 0; i < count; i++) add(newMember(rng, `m${next++}`, "house", s.id, party, s.lean, s.region, year));
    }
    for (const party of senateParty[s.id]) add(newMember(rng, `m${next++}`, "senate", s.id, party, s.lean, s.region, year));
  }

  // senate classes: each state's two seats sit in different classes
  for (const s of states) {
    const senators = order.filter((id) => members[id].chamber === "senate" && members[id].stateId === s.id);
    const first = ((s.id.charCodeAt(0) + s.id.charCodeAt(1)) % 3) + 1;
    senators.forEach((id, i) => (members[id].senateClass = (((first - 1 + i) % 3) + 1) as 1 | 2 | 3));
  }

  // committee chairs: the named leader if there is one, otherwise the most senior majority member
  const committees = data.committees.map((c) => {
    const named = order.find((id) => members[id].role === c.chairRole && members[id].chamber === c.chamber);
    const fallback = order.find((id) => members[id].chamber === c.chamber && members[id].party === "D" && !members[id].role);
    const chairId = named ?? fallback ?? order[0];
    if (!named && fallback) members[fallback].role = c.chairRole;
    return { id: c.id, name: c.name, chamber: c.chamber, chairId, categories: c.categories };
  });

  return { members, order, committees, bills: [], confirmations: [], nextId: next, congressNumber: 74 };
}
