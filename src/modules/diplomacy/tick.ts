// daily trips and crises, weekly wars, monthly influence and drift

import type { BusEvent, ModuleContext } from "../../core";
import { clockApi, CLOCK_EVENTS } from "../clock";
import { policyApi } from "../policy";
import { adjustTension } from "./actions";
import { ensureAlliances, leaveAlliance, monthlyAlliances, moveToAlliance } from "./alliances";
import { allianceOf, hasTreaty, influenceIncome, remember } from "./model";
import type { DiplomacyState, Government, TreatyKind } from "./state";
import { dailyTrips } from "./trips";
import { annex, dailyCrises, declareWar, joinWar, startCrisis, weeklyWars } from "./wars";

export function tickDiplomacy(state: DiplomacyState, ctx: ModuleContext): DiplomacyState {
  ensureAlliances(state, ctx.game.meta.day);
  dailyTrips(state, ctx);
  dailyCrises(state, ctx);
  if (ctx.game.meta.day % 7 === 5) weeklyWars(state, ctx);
  if (ctx.game.meta.day % 7 === 6) weeklyTreaties(state, ctx);
  return state;
}

// one sided treaties at work: a cut of a beaten country's wealth comes in every week, and treaties
// with an end run out
function weeklyTreaties(state: DiplomacyState, ctx: ModuleContext) {
  const day = ctx.game.meta.day;
  state.treaties = state.treaties.filter((t) => !t.endDay || t.endDay > day);
  let take = 0;
  for (const t of state.treaties) {
    if (t.kind !== "resource_rights" || t.a !== "USA") continue;
    const c = state.countries[t.b];
    if (c && c.controller === t.b) take += c.gdp * 0.6;
  }
  if (take >= 1) ctx.emit({ type: "economy/adjust_treasury", payload: { amount: Math.round(take), label: "Resource rights abroad" } });
}

function monthly(state: DiplomacyState, ctx: ModuleContext) {
  const day = ctx.game.meta.day;
  const income = influenceIncome(ctx.game, state).value;
  state.influence = Math.min(150, Math.round((state.influence + income) * 10) / 10);

  // diplomats on mission keep chipping away
  for (const mission of [...state.missions]) {
    const rel = state.us[mission.country];
    if (!rel) continue;
    remember(rel, "Our diplomats worked on them", 3, day);
    rel.trust = Math.min(100, rel.trust + 1);
    if (day - mission.startDay > 180) state.missions = state.missions.filter((m) => m !== mission);
  }

  // the world calms down a little each month when nothing happens
  adjustTension(state, -1, "Time passes", day);

  // ai opinions drift with ideology and fear
  for (const major of Object.keys(state.aiOpinion)) {
    for (const other of Object.keys(state.aiOpinion[major])) {
      const current = state.aiOpinion[major][other];
      state.aiOpinion[major][other] = Math.round((current + ctx.rng.normal(0, 1)) * 10) / 10;
    }
  }

  monthlyAlliances(state, ctx);

  // world opinion follows the policy module's push (press freedom, tariffs...) plus our wars
  const fromLaws = policyApi.sum(ctx.game, "world_opinion") - state.wars.filter((w) => w.attackers.includes("USA")).length * 15;
  state.worldOpinion = Math.round((state.worldOpinion * 0.9 + fromLaws * 0.1) * 10) / 10;

  // the un replaces the league once the big war is over
  const date = clockApi.getDate(ctx.game);
  const bigWar = state.wars.some((w) => [...w.attackers, ...w.defenders].some((id) => state.countries[id]?.major));
  if (state.assembly.name === "League of Nations" && (date.year > 1945 || (date.year === 1945 && date.month >= 10)) && !bigWar) {
    state.assembly = { name: "United Nations", members: state.order.filter((id) => state.countries[id].controller === id) };
    ctx.emit({ type: "diplomacy/assembly_changed", payload: { name: "United Nations" } });
  }
}

export function onDiplomacyEvent(state: DiplomacyState, event: BusEvent, ctx: ModuleContext): DiplomacyState {
  const p = event.payload ?? {};
  const day = ctx.game.meta.day;
  ensureAlliances(state, day);
  switch (event.type) {
    case CLOCK_EVENTS.newMonth:
      monthly(state, ctx);
      break;
    case "diplomacy/adjust_opinion": {
      const rel = state.us[String(p.country)];
      if (rel) remember(rel, String(p.label ?? "Something we did"), Number(p.value ?? 0), day);
      break;
    }
    case "diplomacy/adjust_tension":
      adjustTension(state, Number(p.value ?? 0), String(p.label ?? "World events"), day);
      break;
    case "diplomacy/annex":
      annex(state, String(p.annexer), String(p.target), ctx);
      break;
    case "diplomacy/civil_war": {
      const c = state.countries[String(p.country)];
      if (c && !c.civilWar) {
        c.civilWar = { startDay: day, rebels: (p.rebels as Government) ?? "fascist", progress: 0 };
        adjustTension(state, 5, `Civil war in ${c.name}`, day);
      }
      break;
    }
    case "diplomacy/declare_war":
      declareWar(state, String(p.attacker), String(p.defender), (p.goal as "annex" | "puppet" | "territory") ?? "annex", ctx, p.label as string | undefined);
      break;
    case "diplomacy/start_crisis":
      startCrisis(state, String(p.aggressor), String(p.target), String(p.label ?? "A border dispute"), ctx, p.goalId as string | undefined);
      break;
    case "diplomacy/join_war":
      joinWar(state, String(p.warId), String(p.country), p.side === "attackers" ? "attackers" : "defenders", ctx);
      break;
    case "diplomacy/ai_opinion": {
      const from = state.aiOpinion[String(p.from)];
      if (from) from[String(p.to)] = (from[String(p.to)] ?? 0) + Number(p.value ?? 0);
      break;
    }
    case "diplomacy/set_alignment": {
      // the old way of saying "joins that bloc": it now means joining (or leaving) the alliance itself
      const c = state.countries[String(p.country)];
      if (!c) break;
      if (state.alliances[String(p.alignment)]) moveToAlliance(state, String(p.alignment), c.id, ctx);
      else if (p.alignment === "none") leaveAlliance(state, c.id, ctx, "it went its own way");
      break;
    }
    case "diplomacy/mediate_crisis": {
      const crisis = state.crises.find((c) => c.id === p.crisisId);
      if (crisis && state.influence >= 10) {
        state.influence -= 10;
        crisis.mediated += 20;
        crisis.tension = Math.max(0, crisis.tension - 10);
      }
      break;
    }
    case "diplomacy/warn_aggressor": {
      const crisis = state.crises.find((c) => c.id === p.crisisId);
      if (crisis) {
        crisis.tension = Math.max(0, crisis.tension - 6);
        const rel = state.us[crisis.aggressor];
        if (rel) remember(rel, "Warned them off", -10, day);
        adjustTension(state, 2, `We warned ${state.countries[crisis.aggressor].name}`, day);
      }
      break;
    }
    case "diplomacy/add_treaty": {
      const kind = String(p.kind) as "guarantee";
      if (state.countries[String(p.a)] && state.countries[String(p.b)]) {
        state.treaties.push({ id: `treaty_${state.nextId++}`, kind, a: String(p.a), b: String(p.b), startDay: day });
        adjustTension(state, 2, `${state.countries[String(p.a)].name} backs ${state.countries[String(p.b)].name}`, day);
      }
      break;
    }
    // the peace table: the winner writes a one sided treaty
    case "diplomacy/impose_treaty": {
      const kind = String(p.kind) as TreatyKind, a = String(p.a), b = String(p.b);
      if (!state.countries[a] || !state.countries[b] || hasTreaty(state, a, b, kind)) break;
      const years = Number(p.years ?? 0);
      state.treaties.push({ id: `treaty_${state.nextId++}`, kind, a, b, startDay: day, ...(years ? { endDay: day + Math.round(years * 365) } : {}) });
      if (kind === "demilitarized") state.countries[b].army = Math.round(state.countries[b].army * 0.4);
      // a puppet stands with whoever runs it: out of its old alliance, into its master's if there is one
      if (kind === "puppet") {
        const bloc = allianceOf(state, a);
        if (bloc) moveToAlliance(state, bloc.id, b, ctx, "came in with its new government", `${state.countries[a].name} runs it now`);
        else leaveAlliance(state, b, ctx, `${state.countries[a].name} runs it now`);
      }
      break;
    }
    // the war map says they have nothing left: they surrender to us and wait for terms
    case "diplomacy/capitulate": {
      const war = state.wars.find((w) => w.id === p.warId);
      const enemy = String(p.country);
      if (war && !war.capitulated && (war.attackers.includes("USA") || war.defenders.includes("USA"))) {
        war.capitulated = true;
        war.score = war.attackers.includes("USA") ? 100 : -100;
        ctx.emit({ type: "diplomacy/capitulated", payload: { warId: war.id, country: enemy, countryName: state.countries[enemy]?.name ?? enemy } });
      }
      break;
    }
    case "diplomacy/war_score": {
      const war = state.wars.find((w) => w.id === p.warId);
      if (war) war.score = Math.max(-100, Math.min(100, war.score + Number(p.delta ?? 0)));
      break;
    }
    case "diplomacy/end_war": {
      const war = state.wars.find((w) => w.id === p.warId);
      if (war) {
        state.wars = state.wars.filter((w) => w.id !== war.id);
        state.pastWars.push(war);
        if (p.annex && war.target) annex(state, String(p.annexer ?? war.attackers[0]), war.target, ctx);
        adjustTension(state, -6, `${war.name} ended`, day);
        ctx.emit({ type: "diplomacy/peace", payload: { warId: war.id, a: war.attackers[0] ?? "", b: war.target, aName: state.countries[war.attackers[0]]?.name ?? "", bName: state.countries[war.target]?.name ?? "", winner: String(p.winner ?? "none") } });
      }
      break;
    }
    case "diplomacy/country_change": {
      const c = state.countries[String(p.country)];
      if (c) {
        c.gdp = Math.max(0.01, Math.round(c.gdp * (1 + Number(p.gdpFactor ?? 0)) * 1000) / 1000);
        c.navy = Math.max(0, Math.round(c.navy * (1 + Number(p.navyFactor ?? 0)) * 100) / 100);
        c.stability = Math.max(0, Math.min(1, c.stability + Number(p.stability ?? 0)));
      }
      break;
    }
    case "diplomacy/army_change": {
      const c = state.countries[String(p.country)];
      // "set" is the military module telling us how many men we have under arms
      if (c) c.army = p.set !== undefined ? Math.max(0, Math.round(Number(p.set))) : Math.max(0, Math.round(c.army * (1 + Number(p.factor ?? 0)) + Number(p.add ?? 0)));
      break;
    }
    case "congress/confirmation_result":
      if (p.kind === "treaty" && p.confirmed && state.countries[String(p.country)]) {
        state.treaties.push({ id: `treaty_${state.nextId++}`, kind: "defensive_alliance", a: "USA", b: String(p.country), startDay: day });
        remember(state.us[String(p.country)], "Signed an alliance with us", 20, day);
        ctx.emit({ type: "diplomacy/treaty_signed", payload: { kind: "defensive_alliance", country: p.country, countryName: state.countries[String(p.country)].name, label: "Defensive alliance" } });
      }
      break;
    case "intel/exposed": {
      const rel = state.us[String(p.country)];
      if (rel) {
        remember(rel, "Caught our spies", -15, day);
        rel.trust = Math.max(0, rel.trust - 10);
      }
      break;
    }
  }
  return state;
}
