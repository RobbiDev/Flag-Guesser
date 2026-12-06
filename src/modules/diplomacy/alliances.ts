// alliances: who stands with whom, what the leader asks of members, and how well each one keeps up.
// the three old blocs are alliances run by their ai leaders; the player can found one or join one.

import type { ModuleContext } from "../../core";
import { allianceOf, atWar, enterWar, hasTreaty, opinionBetween, power, remember, setMemory } from "./model";
import { freshRecord, ideologyOpinion, type Alliance, type DiplomacyState, type Level, type MemberRecord, type RequirementKind, type Requirements } from "./state";

export const REQUIREMENT_KINDS: RequirementKind[] = ["army", "dues", "troops", "embargo"];
export const ARMY_RATE = [0, 3, 6, 12]; // thousand soldiers per billion of economy
export const DUES_RATE = [0, 0.005, 0.01, 0.02]; // share of the economy a year
export const LEVEL_NAMES = ["None", "Light", "Standard", "Heavy"];
export const COSTS = { found: 25, invite: 15, sanction: 10, call: 10 };
export const COLORS = ["#c9a13f", "#3f8a6a", "#7a5aa8", "#c46a3a", "#3f8a9a"];
export const JOIN_BAR = 35; // the score a country needs to say yes
const PACTS = ["trade_agreement", "non_aggression", "defensive_alliance", "military_access"];
const GOV_WORD: Record<string, string> = { democracy: "democracy", fascist: "fascist state", communist: "communist state", monarchy: "monarchy", authoritarian: "strongman regime", colony: "dominion" };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const nameOf = (state: DiplomacyState, id: string) => state.countries[id]?.name ?? id;

// how heavy the demands are, 0 to 1
export function strictness(req: Requirements): number {
  return (req.army / 3) * 0.3 + (req.dues / 3) * 0.3 + (req.troops ? 0.2 : 0) + (req.rival ? 0.2 : 0);
}

export function isActive(req: Requirements, kind: RequirementKind): boolean {
  if (kind === "army") return req.army > 0;
  if (kind === "dues") return req.dues > 0;
  if (kind === "troops") return req.troops;
  return !!req.rival;
}

function note(alliance: Alliance, day: number, text: string) {
  alliance.log.push({ day, text });
  if (alliance.log.length > 24) alliance.log.shift();
}

// alignment is the old name for this. keep it in step so old code and old saves still read right
export function syncAlignment(state: DiplomacyState) {
  for (const c of Object.values(state.countries)) c.alignment = allianceOf(state, c.id)?.id ?? "none";
}

// old saves have no alliances: build them from the alignment strings they do have
export function ensureAlliances(state: DiplomacyState, day: number) {
  if (state.alliances) return;
  state.alliances = {};
  state.allianceOrder = [];
  state.offers = [];
  state.payDues = true;
  const ours = new Set(state.treaties.filter((t) => t.kind === "puppet" && t.a === "USA").map((t) => t.b));
  const groups: Record<string, string[]> = {};
  for (const c of Object.values(state.countries)) {
    // our puppets were tagged "allies" by the old peace table. they are ours, not britain's
    if (!c.alignment || c.alignment === "none" || c.controller !== c.id || c.id === "USA" || ours.has(c.id)) continue;
    (groups[c.alignment] ??= []).push(c.id);
  }
  const BLOCS: Record<string, [string, string, string]> = { allies: ["The Allies", "GBR", "#4a6fa8"], axis: ["The Axis", "GER", "#45483f"], comintern: ["The Comintern", "SOV", "#a13c33"] };
  for (const [id, members] of Object.entries(groups)) {
    const [name, wanted, color] = BLOCS[id] ?? [id, members[0], "#7a6a8a"];
    const leader = members.includes(wanted) ? wanted : [...members].sort((x, y) => state.countries[y].gdp - state.countries[x].gdp)[0];
    const records: Record<string, MemberRecord> = {};
    for (const m of members) if (m !== leader) records[m] = freshRecord(day);
    state.alliances[id] = { id, name, leader, members: [leader, ...members.filter((m) => m !== leader)], founded: 0, color, requirements: { army: 1, dues: 0, troops: state.countries[leader].leader.personality === "aggressive", rival: null }, records, former: {}, fund: [], log: [] };
    state.allianceOrder.push(id);
  }
  syncAlignment(state);
}

// ---------- joining and leaving ----------

export function moveToAlliance(state: DiplomacyState, allianceId: string, country: string, ctx: ModuleContext, how = "joined", whyLeft = "it went over to another alliance"): boolean {
  const alliance = state.alliances[allianceId];
  const c = state.countries[country];
  if (!alliance || !c || c.controller !== country || alliance.members.includes(country)) return false;
  const day = ctx.game.meta.day;
  if (allianceOf(state, country)) leaveAlliance(state, country, ctx, whyLeft);
  alliance.members.push(country);
  alliance.records[country] = freshRecord(day);
  delete alliance.former[country];
  state.offers = state.offers.filter((o) => !(country === "USA" && o.allianceId === allianceId));
  syncAlignment(state);
  note(alliance, day, `${c.name} ${how}.`);
  if (alliance.leader === "USA" && state.us[country]) remember(state.us[country], "Allied with us", 15, day);
  if (country === "USA" && state.us[alliance.leader]) remember(state.us[alliance.leader], "We joined their alliance", 15, day);
  ctx.emit({ type: "diplomacy/alliance_joined", payload: { allianceId, name: alliance.name, country, countryName: c.name } });
  return true;
}

export function leaveAlliance(state: DiplomacyState, country: string, ctx: ModuleContext, why: string, expelled = false) {
  const alliance = allianceOf(state, country);
  if (!alliance) return;
  const day = ctx.game.meta.day;
  alliance.members = alliance.members.filter((m) => m !== country);
  delete alliance.records[country];
  alliance.former[country] = day;
  note(alliance, day, `${nameOf(state, country)} ${expelled ? "was thrown out" : "left"}: ${why}.`);
  ctx.emit({ type: "diplomacy/alliance_left", payload: { allianceId: alliance.id, name: alliance.name, country, countryName: nameOf(state, country), why, expelled } });
  if (!alliance.members.length) {
    delete state.alliances[alliance.id];
    state.allianceOrder = state.allianceOrder.filter((id) => id !== alliance.id);
    state.offers = state.offers.filter((o) => o.allianceId !== alliance.id);
  } else if (alliance.leader === country) {
    // the strongest one left takes the chair
    alliance.leader = [...alliance.members].sort((x, y) => power(state.countries[y]) - power(state.countries[x]))[0];
    alliance.members = [alliance.leader, ...alliance.members.filter((m) => m !== alliance.leader)];
    delete alliance.records[alliance.leader];
    note(alliance, day, `${nameOf(state, alliance.leader)} now leads.`);
  }
  if (alliance.requirements.rival && !state.countries[alliance.requirements.rival]) alliance.requirements.rival = null;
  syncAlignment(state);
}

export function foundAlliance(state: DiplomacyState, name: string, color: string, ctx: ModuleContext): Alliance | null {
  if (allianceOf(state, "USA") || state.influence < COSTS.found) return null;
  const day = ctx.game.meta.day;
  const clean = name.replace(/[^\p{L}\p{N} .'&-]/gu, "").trim().slice(0, 32) || "The American Pact";
  const id = `alliance_${state.nextId++}`;
  const alliance: Alliance = { id, name: clean, leader: "USA", members: ["USA"], founded: day, color: COLORS.includes(color) ? color : COLORS[0], requirements: { army: 0, dues: 0, troops: false, rival: null }, records: {}, former: {}, fund: [], log: [] };
  state.alliances[id] = alliance;
  state.allianceOrder.unshift(id);
  state.influence -= COSTS.found;
  note(alliance, day, "Founded by the United States.");
  // countries we already run come in with us
  for (const t of state.treaties) if (t.kind === "puppet" && t.a === "USA") moveToAlliance(state, id, t.b, ctx, "came in with us");
  syncAlignment(state);
  ctx.emit({ type: "diplomacy/alliance_founded", payload: { allianceId: id, name: clean } });
  ctx.emit({ type: "population/set_source", payload: { key: "alliance:founded", target: "approval", group: "youth", value: -4, label: "Entangling alliances", days: 365 } });
  return alliance;
}

// ---------- would they join? ----------

export interface JoinFactor { key: string; label: string; value: number }
export interface JoinAnswer { accept: boolean; score: number; need: number; factors: JoinFactor[]; reason: string }

function puppetMaster(state: DiplomacyState, id: string): string | undefined {
  return state.treaties.find((t) => t.kind === "puppet" && t.b === id)?.a;
}

// how scared a country is of its neighbors and of the times, 0 to 40
export function fear(state: DiplomacyState, id: string, alliance?: Alliance): number {
  const c = state.countries[id];
  if (!c) return 0;
  let value = Math.min(20, state.tension / 5);
  const mine = power(c);
  const bully = c.neighbors.some((n) => {
    const o = state.countries[n];
    if (!o || o.controller !== n || alliance?.members.includes(n)) return false;
    return power(o) > mine && (o.leader.personality === "aggressive" || ideologyOpinion(o.government, c.government) <= -20);
  });
  if (bully) value += 12;
  if (state.crises.some((x) => x.target === id) || state.wars.some((w) => w.defenders.includes(id))) value += 15;
  return Math.min(40, Math.round(value));
}

export function joinAnswer(state: DiplomacyState, alliance: Alliance, candidate: string, day: number): JoinAnswer {
  const c = state.countries[candidate];
  const leader = state.countries[alliance.leader];
  const no = (reason: string): JoinAnswer => ({ accept: false, score: 0, need: JOIN_BAR, factors: [], reason });
  if (!c || !leader) return no("Not possible.");
  const us = alliance.leader === "USA";
  const whom = us ? "us" : leader.name;
  if (c.controller !== candidate) return no(`${c.name} is not its own country any more.`);
  if (alliance.members.includes(candidate)) return no("Already a member.");
  const master = puppetMaster(state, candidate);
  if (master && master !== alliance.leader) return no(`${nameOf(state, master)} answers for them.`);
  const enemy = alliance.members.find((m) => state.wars.some((w) => (w.attackers.includes(m) && w.defenders.includes(candidate)) || (w.defenders.includes(m) && w.attackers.includes(candidate))));
  if (enemy) return no(`They are at war with ${nameOf(state, enemy)}.`);
  const current = allianceOf(state, candidate);
  if (current && current.leader === candidate && current.members.length > 1) return no(`They lead ${current.name}.`);
  if (us && !state.us[candidate]?.embassy) return no("We have no embassy there. Open one first.");

  const opinion = opinionBetween(state, alliance.leader, candidate, day);
  const rel = state.us[us ? candidate : alliance.leader];
  const usInvolved = us || candidate === "USA";
  const ideology = ideologyOpinion(leader.government, c.government);
  const dread = fear(state, candidate, alliance);
  const factors: JoinFactor[] = [
    { key: "opinion", label: opinion >= 0 ? `They like ${whom}` : `They dislike ${whom}`, value: opinion * 0.5 },
    { key: "ideology", label: ideology >= 0 ? "Governments alike" : "Governments at odds", value: ideology * 0.6 },
    { key: "fear", label: "Afraid of what is coming", value: dread },
  ];
  if (usInvolved && rel) factors.push({ key: "trust", label: rel.trust >= 50 ? "They trust our word" : "They doubt our word", value: (rel.trust - 50) * 0.3 });
  if (candidate === "USA") factors.push({ key: "weight", label: "They want our weight", value: 10 });
  else if (!us && c.neighbors.some((n) => alliance.members.includes(n)) && power(leader) > power(c) * 4) factors.push({ key: "shadow", label: `In ${leader.name}'s shadow`, value: 10 });
  const strict = strictness(alliance.requirements);
  if (strict > 0) factors.push({ key: "demands", label: "What the alliance asks", value: -strict * 35 });
  // careful governments keep out of other people's quarrels until someone is at their own door
  const cornered = state.crises.some((x) => x.target === candidate) || state.wars.some((w) => w.defenders.includes(candidate));
  if (candidate !== "USA" && c.leader.personality === "cautious" && !cornered) factors.push({ key: "neutral", label: "Would rather stay neutral", value: us ? (state.tension < 50 ? -8 : -1) : -15 });
  if (current) factors.push({ key: "other", label: `Would have to leave ${current.name}`, value: -45 });
  const left = alliance.former[candidate];
  if (left !== undefined && day - left < 730) factors.push({ key: "grudge", label: "Left not long ago", value: -30 });
  // someone we run does as it is told
  if (master === alliance.leader) factors.push({ key: "puppet", label: "We run their government", value: 100 });

  for (const f of factors) f.value = Math.round(f.value);
  for (let i = factors.length - 1; i >= 0; i--) if (factors[i].value === 0) factors.splice(i, 1);
  const score = factors.reduce((t, f) => t + f.value, 0);
  const accept = score >= JOIN_BAR;
  let reason = "They would join.";
  if (!accept) {
    // if the demands alone are what tips it, say so. otherwise name the biggest thing against us
    const demands = factors.find((f) => f.key === "demands");
    const worst = demands && score - demands.value >= JOIN_BAR ? demands : [...factors].filter((f) => f.key !== "demands").sort((a, b) => a.value - b.value)[0];
    const short = JOIN_BAR - score;
    const said: Record<string, string> = {
      opinion: `They dislike ${whom} (opinion ${Math.round(opinion)}).`,
      ideology: `A ${GOV_WORD[leader.government]} and a ${GOV_WORD[c.government]} make poor partners.`,
      trust: "They do not trust our word.",
      demands: "The alliance asks too much of its members.",
      neutral: "They would rather stay neutral.",
      other: `They would have to leave ${current?.name ?? "their alliance"}.`,
      grudge: "They left this alliance not long ago.",
    };
    reason = worst && worst.value <= -8 && said[worst.key] ? said[worst.key] : `They do not like ${whom} enough yet (opinion ${Math.round(opinion)}, about ${Math.round(Math.min(100, opinion + short * 2))} would do).`;
  }
  return { accept, score, need: JOIN_BAR, factors, reason };
}

// we ask a country into our alliance
export function invite(state: DiplomacyState, country: string, ctx: ModuleContext): JoinAnswer | null {
  const alliance = allianceOf(state, "USA");
  if (!alliance || alliance.leader !== "USA" || state.influence < COSTS.invite || !state.countries[country]) return null;
  const day = ctx.game.meta.day;
  const rel = state.us[country];
  if (rel && rel.lastAction.invite !== undefined && day - rel.lastAction.invite < 90) return null;
  state.influence -= COSTS.invite;
  if (rel) rel.lastAction.invite = day;
  const answer = joinAnswer(state, alliance, country, day);
  if (answer.accept) moveToAlliance(state, alliance.id, country, ctx);
  else {
    note(alliance, day, `${nameOf(state, country)} said no. ${answer.reason}`);
    ctx.emit({ type: "diplomacy/alliance_refused", payload: { allianceId: alliance.id, country, countryName: nameOf(state, country), reason: answer.reason } });
  }
  return answer;
}

// ---------- the monthly round: who keeps up ----------

// how willing a member is to do what the leader asks this month, 0 to 1
export function willingness(state: DiplomacyState, alliance: Alliance, member: string, day: number): number {
  const c = state.countries[member];
  const rec = alliance.records[member];
  if (!c || !rec) return 0;
  if (puppetMaster(state, member) === alliance.leader) return 0.95;
  let w = 0.55 + opinionBetween(state, alliance.leader, member, day) / 160 + (c.stability - 0.6) * 0.4 - strictness(alliance.requirements) * 0.35 - rec.strain / 200;
  if (atWar(state, member) || state.tension > 60) w += 0.12; // danger concentrates the mind
  if (rec.warnedDay !== undefined && day - rec.warnedDay < 180) w += 0.15;
  if (rec.sanctionedDay !== undefined && day - rec.sanctionedDay < 365) w += 0.25;
  return clamp01(w);
}

// the wars members are expected in: any where a member was attacked, and any the leader started
export function allianceWars(state: DiplomacyState, alliance: Alliance) {
  return state.wars.filter((w) => w.attackers.includes(alliance.leader) || w.defenders.some((d) => alliance.members.includes(d)));
}

function sideFor(alliance: Alliance, war: { attackers: string[]; defenders: string[] }): "attackers" | "defenders" {
  return war.defenders.some((d) => alliance.members.includes(d)) ? "defenders" : "attackers";
}

function dealsWith(state: DiplomacyState, member: string, rival: string, rec: MemberRecord): "pact" | "trade" | null {
  if (state.wars.some((w) => (w.attackers.includes(member) && w.defenders.includes(rival)) || (w.defenders.includes(member) && w.attackers.includes(rival)))) return null;
  if (PACTS.some((kind) => hasTreaty(state, member, rival, kind))) return "pact";
  if (member === "USA") return (state.us[rival]?.sanctions ?? 0) === 0 ? "trade" : null;
  return rec.cutRival === rival ? null : "trade";
}

function push(rec: MemberRecord, kind: RequirementKind, score: number, why: string) {
  rec.history[kind].push(Math.round(clamp01(score) * 100) / 100);
  if (rec.history[kind].length > 12) rec.history[kind].shift();
  rec.why[kind] = why;
}

// the newest score across the requirements in force, 0 to 1 (1 when nothing is asked)
export function overall(alliance: Alliance, member: string): number {
  const rec = alliance.records[member];
  if (!rec) return 1;
  const scores = REQUIREMENT_KINDS.filter((k) => isActive(alliance.requirements, k) && rec.history[k].length).map((k) => rec.history[k][rec.history[k].length - 1]);
  return scores.length ? scores.reduce((t, v) => t + v, 0) / scores.length : 1;
}

function checkMember(state: DiplomacyState, alliance: Alliance, member: string, ctx: ModuleContext): number {
  const day = ctx.game.meta.day;
  const c = state.countries[member];
  const rec = alliance.records[member];
  const req = alliance.requirements;
  const player = member === "USA";
  const w = willingness(state, alliance, member, day);
  let paid = 0;

  if (req.army > 0) {
    const pledge = Math.max(1, c.gdp * ARMY_RATE[req.army]);
    // a willing member raises men toward the pledge. we decide our own army
    if (c.army < pledge && !player && w > 0.4) c.army = Math.min(pledge, Math.round(c.army + Math.max(c.army * 0.05, pledge * 0.03) * w));
    const short = Math.round((1 - c.army / pledge) * 100);
    push(rec, "army", c.army / pledge, short <= 0 ? "army meets the pledge" : `army ${short}% under the pledge${!player && w <= 0.4 ? ", not building" : ""}`);
  }

  if (req.dues > 0) {
    const owed = (c.gdp * 1000 * DUES_RATE[req.dues]) / 12;
    let share = w >= 0.7 ? 1 : w >= 0.5 ? 0.5 : w >= 0.35 ? 0.25 : 0;
    let why = share === 1 ? "paid in full" : share === 0.5 ? "paid half" : share > 0 ? "paid a quarter" : "paid nothing";
    if (!player && c.stability < 0.35 && share > 0.25) { share = 0.25; why = "too shaky at home to pay more than a quarter"; }
    if (player) { share = state.payDues ? 1 : 0; why = share ? "paid in full" : "we are not paying"; }
    paid = Math.round(owed * share * 10) / 10;
    rec.paid = Math.round((rec.paid + paid) * 10) / 10;
    if (player && paid > 0) ctx.emit({ type: "economy/adjust_treasury", payload: { amount: -Math.round(paid), label: `Dues to ${alliance.name}` } });
    push(rec, "dues", share, why);
  }

  if (req.troops) {
    const wars = allianceWars(state, alliance);
    if (!wars.length) push(rec, "troops", 1, "nothing asked while the alliance is at peace");
    else {
      let inside = 0;
      let missing = "";
      for (const war of wars) {
        const side = sideFor(alliance, war);
        if (war.attackers.includes(member) || war.defenders.includes(member)) { inside++; continue; }
        // defending a friend comes easier than joining someone's attack
        if (!player && ctx.rng.chance(w * (side === "defenders" ? 0.5 : 0.15))) { enterWar(state, war.id, member, side, ctx); inside++; } else missing = war.name;
      }
      push(rec, "troops", inside / wars.length, missing ? `has not joined the ${missing}` : wars.length > 1 ? "fighting in every war" : `fighting in the ${wars[0].name}`);
    }
  }

  if (req.rival && state.countries[req.rival]) {
    const rival = nameOf(state, req.rival);
    let deal = dealsWith(state, member, req.rival, rec);
    // cutting off a big neighbor is a lot to ask
    const scared = c.neighbors.includes(req.rival) && power(state.countries[req.rival]) > power(c) * 2;
    if (deal && !player && w > (scared ? 0.7 : 0.5)) {
      state.treaties = state.treaties.filter((t) => !(PACTS.includes(t.kind) && ((t.a === member && t.b === req.rival) || (t.a === req.rival && t.b === member))));
      if (rec.cutRival !== req.rival) c.gdp = Math.round(c.gdp * 0.99 * 1000) / 1000;
      rec.cutRival = req.rival;
      deal = null;
    }
    push(rec, "embargo", deal ? 0 : 1, deal === "pact" ? `has a pact with ${rival}` : deal === "trade" ? `trading with ${rival}` : `no dealings with ${rival}`);
  }

  // heavy demands on someone who does not want to be here wear the tie thin. light ones mend it
  const strict = strictness(req);
  rec.strain = Math.max(0, Math.min(100, Math.round((rec.strain + (strict * 1.2 - w) * 12) * 10) / 10));
  if (alliance.leader === "USA" && state.us[member]) setMemory(state.us[member], "Our alliance asks a lot of them", rec.strain >= 8 ? -rec.strain / 4 : 0, day);
  return paid;
}

// an ai leader keeps its own house: tightens up when war is near, leans on laggards, asks friends in
function leadAlliance(state: DiplomacyState, alliance: Alliance, ctx: ModuleContext) {
  const day = ctx.game.meta.day;
  const leader = state.countries[alliance.leader];
  const req = alliance.requirements;
  if ((state.tension > 60 || atWar(state, alliance.leader)) && !req.troops) {
    req.troops = true;
    req.army = Math.max(req.army, 2) as Level;
    note(alliance, day, `${leader.name} asks more of its members: the times are dangerous.`);
  }
  for (const member of alliance.members.filter((m) => m !== alliance.leader)) {
    const rec = alliance.records[member];
    const score = overall(alliance, member);
    if (score >= 0.4 || day - rec.joinedDay < 180) continue;
    if (rec.warnedDay === undefined || day - rec.warnedDay > 365) {
      rec.warnedDay = day;
      note(alliance, day, `${leader.name} warned ${nameOf(state, member)} to keep its promises.`);
      if (member === "USA") {
        if (state.us[alliance.leader]) remember(state.us[alliance.leader], "We fall short in their alliance", -6, day);
        ctx.emit({ type: "diplomacy/alliance_warning", payload: { allianceId: alliance.id, name: alliance.name, leader: alliance.leader, leaderName: leader.name } });
      }
    } else if (day - rec.warnedDay > 180 && score < 0.3 && ctx.rng.chance(0.25)) {
      if (member === "USA" && state.us[alliance.leader]) remember(state.us[alliance.leader], "Thrown out of their alliance", -15, day);
      leaveAlliance(state, member, ctx, "it did not keep its promises", true);
    }
  }
  // asking someone in: never in calm years, and only countries next door to a member
  if (state.tension < 45 || !ctx.rng.chance(0.02 + state.tension / 800)) return;
  let best: string | null = null;
  let bestScore = JOIN_BAR + 8;
  for (const id of state.order) {
    const c = state.countries[id];
    if (id === "USA" || c.major || c.controller !== id || allianceOf(state, id) || c.government === "colony") continue;
    if (c.army < 10 || !c.neighbors.some((n) => alliance.members.includes(n))) continue;
    const answer = joinAnswer(state, alliance, id, day);
    if (answer.accept && answer.score > bestScore) { best = id; bestScore = answer.score; }
  }
  if (best) moveToAlliance(state, alliance.id, best, ctx);
}

export function monthlyAlliances(state: DiplomacyState, ctx: ModuleContext) {
  const day = ctx.game.meta.day;
  for (const id of [...state.allianceOrder]) {
    const alliance = state.alliances[id];
    if (!alliance) continue;
    // anyone swallowed by a neighbor is gone
    for (const m of [...alliance.members]) if (state.countries[m]?.controller !== m) leaveAlliance(state, m, ctx, "it is no longer its own country");
    if (!state.alliances[id]) continue;
    if (alliance.requirements.rival && (alliance.members.includes(alliance.requirements.rival) || state.countries[alliance.requirements.rival]?.controller !== alliance.requirements.rival)) alliance.requirements.rival = null;

    let fund = 0;
    for (const member of alliance.members) if (member !== alliance.leader) fund += checkMember(state, alliance, member, ctx);
    alliance.fund.push(Math.round(fund));
    if (alliance.fund.length > 12) alliance.fund.shift();
    if (fund >= 1) {
      // the common fund goes to the leader: our treasury, or an ai leader's army
      if (alliance.leader === "USA") ctx.emit({ type: "economy/adjust_treasury", payload: { amount: Math.round(fund), label: `Dues from ${alliance.name}` } });
      else state.countries[alliance.leader].army = Math.round(state.countries[alliance.leader].army + fund / 20);
    }

    // members who have had enough walk out. so do ones whose new rulers can't stand the leader
    for (const member of alliance.members.filter((m) => m !== alliance.leader)) {
      const rec = alliance.records[member];
      const leader = state.countries[alliance.leader];
      if (member === "USA" || puppetMaster(state, member) === alliance.leader) continue;
      if (rec.strain >= 85) {
        if (alliance.leader === "USA" && state.us[member]) { setMemory(state.us[member], "Our alliance asks a lot of them", 0, day); remember(state.us[member], "Walked out of our alliance", -10, day); }
        leaveAlliance(state, member, ctx, "the demands were too heavy");
      } else if (ideologyOpinion(leader.government, state.countries[member].government) <= -20 && opinionBetween(state, alliance.leader, member, day) < 20) {
        leaveAlliance(state, member, ctx, "its new government wants no part of it");
      }
    }
    if (state.alliances[id] && alliance.leader !== "USA") leadAlliance(state, alliance, ctx);
  }

  // an alliance that likes us asks us in once the world looks dangerous
  if (!allianceOf(state, "USA")) {
    for (const id of state.allianceOrder) {
      const alliance = state.alliances[id];
      if (alliance.leader === "USA" || state.offers.some((o) => o.allianceId === id)) continue;
      const last = state.us[alliance.leader]?.lastAction.offer;
      if (last !== undefined && day - last < 365) continue;
      if ((state.tension > 60 || atWar(state, alliance.leader)) && joinAnswer(state, alliance, "USA", day).accept && opinionBetween(state, alliance.leader, "USA", day) >= 40) {
        state.offers.push({ allianceId: id, day });
        state.us[alliance.leader].lastAction.offer = day;
        ctx.emit({ type: "diplomacy/alliance_offer", payload: { allianceId: id, name: alliance.name, leader: alliance.leader, leaderName: nameOf(state, alliance.leader) } });
      }
    }
  }
  state.offers = state.offers.filter((o) => state.alliances[o.allianceId] && day - o.day < 180);
}

// ---------- what a leader can do about a member who is behind ----------

export const LEADER_ACTIONS = {
  warn: { label: "Warn", cost: "Free", effect: "They try harder for six months.", price: "Costs a little goodwill." },
  sanction: { label: "Sanction", cost: `${COSTS.sanction} influence`, effect: "They try much harder for a year.", price: "Their economy shrinks 3% and they resent it." },
  expel: { label: "Expel", cost: "Free", effect: "They are out for good.", price: "They will not forgive it. Loyal members take note." },
} as const;
export type LeaderAction = keyof typeof LEADER_ACTIONS;

export function canLead(state: DiplomacyState, action: LeaderAction, member: string, day: number): string | null {
  const alliance = allianceOf(state, "USA");
  const rec = alliance?.records[member];
  if (!alliance || alliance.leader !== "USA" || !rec) return "not a member of our alliance";
  if (action === "warn" && rec.warnedDay !== undefined && day - rec.warnedDay < 180) return `warned ${day - rec.warnedDay} days ago`;
  if (action === "sanction" && rec.sanctionedDay !== undefined && day - rec.sanctionedDay < 365) return "already under sanction";
  if (action === "sanction" && state.influence < COSTS.sanction) return `needs ${COSTS.sanction} influence`;
  return null;
}

export function leadMember(state: DiplomacyState, action: LeaderAction, member: string, ctx: ModuleContext) {
  const day = ctx.game.meta.day;
  if (canLead(state, action, member, day)) return;
  const alliance = allianceOf(state, "USA")!;
  const rec = alliance.records[member];
  const rel = state.us[member];
  const c = state.countries[member];
  if (action === "warn") {
    rec.warnedDay = day;
    rec.strain = Math.min(100, rec.strain + 5);
    if (rel) remember(rel, "Warned over alliance duties", -4, day);
    note(alliance, day, `We warned ${c.name}.`);
  } else if (action === "sanction") {
    state.influence -= COSTS.sanction;
    rec.sanctionedDay = day;
    rec.strain = Math.min(100, rec.strain + 15);
    c.gdp = Math.round(c.gdp * 0.97 * 1000) / 1000;
    if (rel) remember(rel, "Sanctioned by our alliance", -12, day);
    note(alliance, day, `We sanctioned ${c.name}.`);
  } else {
    // throwing out a member who was keeping its word frightens the rest
    const unfair = overall(alliance, member) >= 0.6;
    if (rel) { setMemory(rel, "Our alliance asks a lot of them", 0, day); remember(rel, "Thrown out of our alliance", -25, day); rel.trust = Math.max(0, rel.trust - 10); }
    leaveAlliance(state, member, ctx, unfair ? "we threw out a member in good standing" : "it did not keep its promises", true);
    if (unfair) for (const other of Object.values(alliance.records)) other.strain = Math.min(100, other.strain + 10);
  }
}

// the leader calls everyone into a war right now, instead of waiting for them to make up their minds
export function callAllies(state: DiplomacyState, warId: string, ctx: ModuleContext) {
  const alliance = allianceOf(state, "USA");
  const war = state.wars.find((w) => w.id === warId);
  if (!alliance || alliance.leader !== "USA" || !war || state.influence < COSTS.call) return;
  const side = war.attackers.includes("USA") ? "attackers" : war.defenders.includes("USA") ? "defenders" : null;
  if (!side) return;
  const day = ctx.game.meta.day;
  state.influence -= COSTS.call;
  for (const member of alliance.members) {
    if (member === "USA" || war.attackers.includes(member) || war.defenders.includes(member)) continue;
    const w = willingness(state, alliance, member, day) + (side === "defenders" ? 0.25 : 0);
    if (ctx.rng.chance(clamp01(w))) { enterWar(state, war.id, member, side, ctx); note(alliance, day, `${nameOf(state, member)} answered the call to the ${war.name}.`); }
    else { alliance.records[member].strain = Math.min(100, alliance.records[member].strain + 6); note(alliance, day, `${nameOf(state, member)} stayed out of the ${war.name}.`); }
  }
}

export function setRequirements(state: DiplomacyState, next: Partial<Requirements>, ctx: ModuleContext) {
  const alliance = allianceOf(state, "USA");
  if (!alliance || alliance.leader !== "USA") return;
  const req = alliance.requirements;
  const level = (v: unknown, old: Level): Level => (v === 0 || v === 1 || v === 2 || v === 3 ? v : old);
  req.army = level(next.army, req.army);
  req.dues = level(next.dues, req.dues);
  if (typeof next.troops === "boolean") req.troops = next.troops;
  if (next.rival === null) req.rival = null;
  else if (typeof next.rival === "string" && state.countries[next.rival] && next.rival !== "USA" && !alliance.members.includes(next.rival)) req.rival = next.rival;
  note(alliance, ctx.game.meta.day, "We changed what the alliance asks.");
  if (alliance.log.length > 1 && alliance.log[alliance.log.length - 2].text === "We changed what the alliance asks.") alliance.log.splice(alliance.log.length - 2, 1);
}
