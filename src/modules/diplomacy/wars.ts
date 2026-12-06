// wars and crises between countries. fights between ai countries are abstract:
// raw power decides which way the war score drifts.

import { isActive, type ModuleContext } from "../../core";
import { adjustTension } from "./actions";
import { leaveAlliance, moveToAlliance } from "./alliances";
import { allianceOf, alliesOf, enterWar, fightingAlongside, guarantorsOf, pactAlliesOf, power, sameAlliance } from "./model";
import type { Crisis, DiplomacyState, War } from "./state";

export function declareWar(state: DiplomacyState, attacker: string, defender: string, goal: War["goal"], ctx: ModuleContext, label?: string): War | null {
  const a = state.countries[attacker];
  const d = state.countries[defender];
  if (!a || !d || a.controller !== attacker || d.controller !== defender) return null;
  // already fighting them as part of a bigger war
  const existing = state.wars.find((w) => (w.attackers.includes(attacker) && w.defenders.includes(defender)) || (w.attackers.includes(defender) && w.defenders.includes(attacker)));
  if (existing) {
    existing.target = defender;
    existing.goal = goal === "annex" && d.major ? "puppet" : goal;
    return existing;
  }
  if (state.wars.some((w) => (w.attackers.includes(attacker) && w.defenders.includes(defender)) || (w.attackers.includes(defender) && w.defenders.includes(attacker)))) return null;
  const day = ctx.game.meta.day;
  // turning on a fellow member breaks the alliance for whoever did it (a leader throws the victim out instead)
  if (sameAlliance(state, attacker, defender)) {
    const alliance = allianceOf(state, attacker)!;
    if (alliance.leader === attacker) leaveAlliance(state, defender, ctx, `${a.name} turned on it`, true);
    else leaveAlliance(state, attacker, ctx, `it attacked ${d.name}`);
    if (attacker === "USA") for (const m of alliance.members) if (state.us[m]) state.us[m].trust = Math.max(0, state.us[m].trust - 15);
  }
  const defenders = [defender];
  for (const ally of [...new Set([...alliesOf(state, defender), ...guarantorsOf(state, defender)])]) {
    if (ally === "USA" || ally === attacker || defenders.includes(ally)) continue;
    if (state.countries[ally]?.controller !== ally || fightingAlongside(state, ally, attacker)) continue;
    // cautious allies sometimes find a reason to stay home when the world is calm
    if (state.countries[ally].leader.personality === "cautious" && state.tension < 45 && ctx.rng.chance(0.5)) continue;
    defenders.push(ally);
  }
  const war: War = { id: `war_${state.nextId++}`, name: label ?? `${a.name}-${d.name} War`, attackers: [attacker], defenders, target: defender, goal, startDay: day, score: 0 };
  state.wars.push(war);
  adjustTension(state, 12, `${a.name} attacked ${d.name}`, day);
  state.pauseRequestedDay = day;
  ctx.emit({ type: "diplomacy/war_declared", payload: { warId: war.id, attacker, defender, attackerName: a.name, defenderName: d.name, joined: defenders.slice(1).join(",") } });
  // league members don't like aggressors
  for (const id of Object.keys(state.aiOpinion)) {
    if (id !== attacker && state.assembly.members.includes(id)) state.aiOpinion[id][attacker] = (state.aiOpinion[id][attacker] ?? 0) - 15;
  }
  if (state.assembly.members.includes(attacker)) state.assembly.members = state.assembly.members.filter((m) => m !== attacker);
  if (attacker !== "USA" && (alliesOf(state, defender).includes("USA") || guarantorsOf(state, defender).includes("USA"))) {
    ctx.emit({ type: "diplomacy/ally_attacked", payload: { warId: war.id, country: defender, countryName: d.name, attacker, attackerName: a.name } });
  }
  return war;
}

export function joinWar(state: DiplomacyState, warId: string, country: string, side: "attackers" | "defenders", ctx: ModuleContext) {
  enterWar(state, warId, country, side, ctx);
}

export function annex(state: DiplomacyState, annexer: string, target: string, ctx: ModuleContext) {
  const t = state.countries[target];
  if (!t || !state.countries[annexer]) return;
  // anything the target controlled goes with it
  for (const c of Object.values(state.countries)) if (c.controller === target) c.controller = annexer;
  t.controller = annexer;
  state.countries[annexer].gdp = Math.round((state.countries[annexer].gdp + t.gdp * 0.6) * 100) / 100;
  t.army = 0;
  state.treaties = state.treaties.filter((tr) => tr.a !== target && tr.b !== target);
  leaveAlliance(state, target, ctx, `swallowed by ${state.countries[annexer].name}`);
  state.assembly.members = state.assembly.members.filter((m) => m !== target);
  for (const war of state.wars) {
    war.attackers = war.attackers.filter((x) => x !== target);
    war.defenders = war.defenders.filter((x) => x !== target);
  }
  adjustTension(state, 8, `${state.countries[annexer].name} swallowed ${t.name}`, ctx.game.meta.day);
  ctx.emit({ type: "diplomacy/annexed", payload: { annexer, target, annexerName: state.countries[annexer].name, targetName: t.name } });
}

function endWar(state: DiplomacyState, war: War, winner: "attackers" | "defenders" | "none", ctx: ModuleContext) {
  // the target fell, but its allies fight on if they still can
  if (winner === "attackers") {
    if (war.goal === "annex") annex(state, war.attackers[0], war.target, ctx);
    const remaining = war.defenders.filter((id) => id !== war.target && state.countries[id]?.controller === id);
    if (remaining.length && sidePower(state, remaining) > sidePower(state, war.attackers) * 0.3) {
      const next = remaining.sort((x, y) => sidePower(state, [y]) - sidePower(state, [x]))[0];
      ctx.emit({ type: "diplomacy/peace", payload: { warId: war.id, a: war.attackers[0], b: war.target, aName: state.countries[war.attackers[0]]?.name ?? "", bName: state.countries[war.target]?.name ?? "", winner, continues: true } });
      war.defenders = remaining;
      war.target = next;
      war.goal = state.countries[next].major ? "puppet" : "annex";
      war.score = 0;
      return;
    }
    if (war.goal === "annex") war.goal = "territory"; // already annexed above
  }
  state.wars = state.wars.filter((w) => w.id !== war.id);
  state.pastWars.push(war);
  if (state.pastWars.length > 20) state.pastWars.shift();
  const lead = war.attackers[0];
  if (winner === "attackers" && lead) {
    if (war.goal === "annex") annex(state, lead, war.target, ctx);
    else {
      const t = state.countries[war.target];
      if (t) {
        t.gdp = Math.round(t.gdp * 0.8 * 100) / 100;
        t.stability = Math.max(0, t.stability - 0.2);
        // a country beaten into a puppet follows its new master into his alliance
        const bloc = allianceOf(state, lead);
        if (war.goal === "puppet" && lead !== "USA") {
          if (!state.treaties.some((x) => x.kind === "puppet" && x.b === t.id)) state.treaties.push({ id: `treaty_${state.nextId++}`, kind: "puppet", a: lead, b: t.id, startDay: ctx.game.meta.day });
          if (bloc) moveToAlliance(state, bloc.id, t.id, ctx, "was brought in by force", `it was beaten and answers to ${state.countries[lead].name} now`);
          else leaveAlliance(state, t.id, ctx, `it was beaten and answers to ${state.countries[lead].name} now`);
        }
      }
    }
  }
  adjustTension(state, winner === "none" ? -8 : -4, `${war.name} ended`, ctx.game.meta.day);
  ctx.emit({
    type: "diplomacy/peace",
    payload: { warId: war.id, a: lead ?? "", b: war.target, aName: state.countries[lead]?.name ?? "", bName: state.countries[war.target]?.name ?? "", winner },
  });
}

export function sidePower(state: DiplomacyState, ids: string[]) {
  return ids.reduce((sum, id) => sum + (state.countries[id]?.controller === id ? power(state.countries[id]) : 0), 0);
}

export function weeklyWars(state: DiplomacyState, ctx: ModuleContext) {
  const militaryHandlesUs = isActive(ctx.game, "military");
  for (const war of [...state.wars]) {
    const usInvolved = war.attackers.includes("USA") || war.defenders.includes("USA");
    if (!(usInvolved && militaryHandlesUs)) {
      const a = sidePower(state, war.attackers);
      const d = sidePower(state, war.defenders) * 1.15; // defending is easier
      const swing = a + d > 0 ? ((a - d) / (a + d)) * 9 : 0;
      war.score = Math.max(-100, Math.min(100, Math.round((war.score + swing + ctx.rng.normal(0, 2.5)) * 10) / 10));
    }
    // war grinds armies down
    for (const id of [...war.attackers, ...war.defenders]) {
      const c = state.countries[id];
      if (c && id !== "USA") c.army = Math.max(1, Math.round(c.army * 0.997));
    }
    // beaten by us: no automatic peace, they surrender and the player writes the terms (robby asked)
    const usWins = usInvolved && militaryHandlesUs && (war.attackers.includes("USA") ? war.score >= 100 : war.score <= -100);
    if (!state.countries[war.target] || state.countries[war.target].controller !== war.target) endWar(state, war, "attackers", ctx);
    else if (usWins || war.capitulated) {
      if (!war.capitulated) {
        war.capitulated = true;
        const enemy = war.attackers.includes("USA") ? war.target : war.attackers[0];
        ctx.emit({ type: "diplomacy/capitulated", payload: { warId: war.id, country: enemy, countryName: state.countries[enemy]?.name ?? enemy } });
      }
    } else if (war.score >= 100) endWar(state, war, "attackers", ctx);
    else if (war.score <= -100) endWar(state, war, "defenders", ctx);
    else if (ctx.game.meta.day - war.startDay > 365 * 5 && Math.abs(war.score) < 30) endWar(state, war, "none", ctx);
  }

  // civil wars burn for a couple of years, then someone wins
  for (const c of Object.values(state.countries)) {
    if (!c.civilWar) continue;
    c.civilWar.progress += (c.civilWar.rebels === "fascist" ? 1.2 : 0.9) + ctx.rng.normal(0, 0.6);
    c.stability = Math.max(0.05, c.stability - 0.002);
    if (c.civilWar.progress >= 100) {
      c.government = c.civilWar.rebels;
      c.leader = { name: `Generalissimo ${ctx.rng.pick(["Moreno", "Castillo", "Varela", "Aranda"])}`, personality: "paranoid", real: false };
      // the winners owe nothing to the old government's friends, and the fascist powers warm to a fascist win
      leaveAlliance(state, c.id, ctx, "a new government after the civil war");
      if (c.civilWar.rebels === "fascist") for (const m of Object.keys(state.aiOpinion)) if (state.countries[m].government === "fascist" && m !== c.id) state.aiOpinion[m][c.id] = (state.aiOpinion[m][c.id] ?? 0) + 30;
      c.stability = 0.4;
      delete c.civilWar;
      adjustTension(state, 4, `The civil war in ${c.name} is over`, ctx.game.meta.day);
      ctx.emit({ type: "diplomacy/civil_war_over", payload: { country: c.id, countryName: c.name, winner: c.government } });
    }
  }
}

const PUSH: Record<string, number> = { aggressive: 1.4, greedy: 1.0, paranoid: 0.8, cautious: 0.5, idealist: 0.4 };

export function dailyCrises(state: DiplomacyState, ctx: ModuleContext) {
  const day = ctx.game.meta.day;
  for (const crisis of [...state.crises]) {
    const aggressor = state.countries[crisis.aggressor];
    const target = state.countries[crisis.target];
    if (!aggressor || !target || target.controller !== target.id) {
      state.crises = state.crises.filter((c) => c.id !== crisis.id);
      continue;
    }
    // a crisis is faced down by whoever signed for the target. the wider alliance only moves once shooting starts
    const guarantors = [...new Set([...guarantorsOf(state, target.id), ...pactAlliesOf(state, target.id)])].filter((g) => g !== "USA");
    // cautious governments don't want to fight over a faraway country, until the world gets truly frightening
    const resolve = (id: string) => (state.countries[id]?.leader.personality === "cautious" && state.tension < 75 ? 0.3 : 1);
    const backing = guarantors.reduce((sum, id) => sum + (state.countries[id]?.controller === id ? power(state.countries[id]) * resolve(id) : 0), 0);
    const ratio = (backing + power(target) * 0.5) / Math.max(1, power(aggressor));
    crisis.tension = Math.max(0, Math.min(100, crisis.tension + PUSH[aggressor.leader.personality] - Math.min(ratio, 2) * 0.35 - crisis.mediated * 0.01));
    if (crisis.mediated >= 40) {
      // a deal at the table: usually the aggressor gets something
      resolveCrisis(state, crisis, ratio > 1.4 ? "backdown" : "appeased", ctx);
    } else if (crisis.tension >= 100) {
      if (ratio >= 0.8) resolveCrisis(state, crisis, "war", ctx);
      else resolveCrisis(state, crisis, "conceded", ctx);
    } else if (ratio > 1.6 && crisis.tension > 50 && aggressor.leader.personality !== "aggressive" && ctx.rng.chance(0.02)) {
      resolveCrisis(state, crisis, "backdown", ctx);
    }
    if (day - crisis.startDay > 200) resolveCrisis(state, crisis, "backdown", ctx);
  }
}

export function startCrisis(state: DiplomacyState, aggressor: string, target: string, label: string, ctx: ModuleContext, goalId?: string): Crisis | null {
  if (state.crises.some((c) => c.target === target)) return null;
  const crisis: Crisis = { id: `crisis_${state.nextId++}`, aggressor, target, label, tension: 30, startDay: ctx.game.meta.day, mediated: 0, ...(goalId ? { goalId } : {}) };
  state.crises.push(crisis);
  adjustTension(state, 6, `${state.countries[aggressor].name} makes demands on ${state.countries[target].name}`, ctx.game.meta.day);
  state.pauseRequestedDay = ctx.game.meta.day;
  ctx.emit({ type: "diplomacy/crisis_started", payload: { crisisId: crisis.id, aggressor, target, aggressorName: state.countries[aggressor].name, targetName: state.countries[target].name, label } });
  return crisis;
}

export function resolveCrisis(state: DiplomacyState, crisis: Crisis, how: "war" | "conceded" | "appeased" | "backdown", ctx: ModuleContext) {
  state.crises = state.crises.filter((c) => c.id !== crisis.id);
  const aggressor = state.countries[crisis.aggressor];
  const target = state.countries[crisis.target];
  if (how === "war") declareWar(state, crisis.aggressor, crisis.target, "annex", ctx, crisis.label);
  if (how === "conceded" || how === "appeased") {
    // they get the region; the rest of the country is left weak
    target.gdp = Math.round(target.gdp * 0.7 * 100) / 100;
    target.army = Math.round(target.army * 0.6);
    target.stability = Math.max(0.1, target.stability - 0.2);
    aggressor.gdp = Math.round((aggressor.gdp + target.gdp * 0.2) * 100) / 100;
    adjustTension(state, how === "appeased" ? -6 : 4, how === "appeased" ? `A deal over ${crisis.label}` : `${target.name} gave in`, ctx.game.meta.day);
  }
  if (how === "backdown") adjustTension(state, -8, `${aggressor.name} backed down over ${crisis.label}`, ctx.game.meta.day);
  ctx.emit({ type: "diplomacy/crisis_resolved", payload: { crisisId: crisis.id, how, aggressor: crisis.aggressor, target: crisis.target, aggressorName: aggressor.name, targetName: target.name, label: crisis.label, goalId: crisis.goalId ?? "" } });
}
