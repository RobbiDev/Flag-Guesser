// sending someone abroad: they travel, talk, and come home with news

import type { ModuleContext } from "../../core";
import { departmentsApi } from "../departments";
import { executiveApi } from "../executive";
import { adjustTension } from "./actions";
import { distance, hasTreaty, opinionOfUs, remember } from "./model";
import type { DiplomacyState, Trip } from "./state";

export const GOALS: Record<Trip["goal"], string> = {
  treaty: "Sign a non-aggression pact",
  trade: "Negotiate a trade agreement",
  calm: "Calm a crisis",
  support: "Show support",
};

export function envoySkill(ctx: ModuleContext, envoy: Trip["envoy"]): number {
  if (envoy === "president") return executiveApi.getPresident(ctx.game)?.skill ?? 7;
  if (envoy === "vice_president") return executiveApi.getVicePresident(ctx.game)?.skill ?? 5;
  return departmentsApi.getSecretary(ctx.game, "state")?.skill ?? 5;
}

export function envoyName(ctx: ModuleContext, envoy: Trip["envoy"]): string {
  if (envoy === "president") return "The President";
  if (envoy === "vice_president") return `Vice President ${executiveApi.getVicePresident(ctx.game)?.name ?? ""}`.trim();
  return `Secretary ${departmentsApi.getSecretary(ctx.game, "state")?.name ?? "of State"}`;
}

export function startTrip(state: DiplomacyState, country: string, goal: Trip["goal"], envoy: Trip["envoy"], ctx: ModuleContext) {
  if (state.trips.some((t) => t.envoy === envoy)) return;
  const home = state.countries.USA;
  const host = state.countries[country];
  if (!home || !host || host.controller !== country) return;
  const travel = Math.ceil(distance(home, host) / 9) + 2;
  const day = ctx.game.meta.day;
  state.trips.push({ id: `trip_${state.nextId++}`, country, goal, envoy, departDay: day, arriveDay: day + travel, returnDay: day + travel * 2 + 4 });
}

// the visit itself happens on arrival; the news comes when they're home
export function dailyTrips(state: DiplomacyState, ctx: ModuleContext) {
  const day = ctx.game.meta.day;
  for (const trip of [...state.trips]) {
    if (day === trip.arriveDay && !trip.result) visit(state, trip, ctx);
    if (day >= trip.returnDay) state.trips = state.trips.filter((t) => t.id !== trip.id);
  }
}

function visit(state: DiplomacyState, trip: Trip, ctx: ModuleContext) {
  const host = state.countries[trip.country];
  const rel = state.us[trip.country];
  const day = ctx.game.meta.day;
  const opinion = opinionOfUs(rel, day);
  const skill = envoySkill(ctx, trip.envoy);
  const who = envoyName(ctx, trip.envoy);
  const stature = trip.envoy === "president" ? 0.15 : trip.envoy === "vice_president" ? 0 : 0.05;
  const success = ctx.rng.chance(Math.max(0.05, Math.min(0.95, 0.3 + skill / 25 + opinion / 200 + (rel.embassy ? 0.1 : 0) + stature)));

  // trouble on the road: shaky hosts and angry crowds
  const security = Math.min(0.6, departmentsApi.getBonus(ctx.game, "security"));
  const risk = Math.max(0, (1 - host.stability) * 0.25 + (opinion < -20 ? 0.12 : 0) - security * 0.2);
  if (ctx.rng.chance(risk)) {
    const kind = ctx.rng.chance(0.15) ? "assassination" : ctx.rng.chance(0.5) ? "incident" : "protest";
    ctx.emit({ type: "diplomacy/trip_incident", payload: { country: trip.country, countryName: host.name, kind, envoy: trip.envoy, who } });
  }

  let text: string;
  if (success) {
    switch (trip.goal) {
      case "treaty":
        if (!hasTreaty(state, "USA", trip.country, "non_aggression")) {
          state.treaties.push({ id: `treaty_${state.nextId++}`, kind: "non_aggression", a: "USA", b: trip.country, startDay: day, endDay: day + 3650 });
        }
        text = `${who} signed a non-aggression pact in ${host.capital}.`;
        break;
      case "trade":
        if (!hasTreaty(state, "USA", trip.country, "trade_agreement")) {
          state.treaties.push({ id: `treaty_${state.nextId++}`, kind: "trade_agreement", a: "USA", b: trip.country, startDay: day });
          ctx.emit({ type: "economy/temp_modifier", payload: { target: "growth", value: Math.min(0.004, host.gdp / 4000), days: 3650, source: `trade:${trip.country}`, label: `Trade deal with ${host.name}` } });
        }
        text = `${who} came home from ${host.capital} with a trade deal.`;
        break;
      case "calm": {
        const crisis = state.crises.find((c) => c.aggressor === trip.country || c.target === trip.country);
        if (crisis) {
          crisis.tension = Math.max(0, crisis.tension - 20);
          crisis.mediated += 15;
        }
        adjustTension(state, -3, `${who} calmed things down in ${host.capital}`, day);
        text = `${who}'s talks in ${host.capital} cooled tempers.`;
        break;
      }
      default:
        host.stability = Math.min(1, host.stability + 0.05);
        text = `Crowds cheered ${who} in ${host.capital}.`;
    }
    remember(rel, `${who} visited`, trip.envoy === "president" ? 14 : 9, day);
    rel.trust = Math.min(100, rel.trust + 4);
  } else {
    remember(rel, `${who} visited`, 2, day);
    text = `${who}'s visit to ${host.capital} ended without a deal.`;
  }
  trip.result = text;
  ctx.emit({ type: "diplomacy/trip_result", payload: { country: trip.country, success, headline: success ? `${who.toUpperCase()} SCORES IN ${host.capital.toUpperCase()}` : `NO DEAL IN ${host.capital.toUpperCase()}`, text } });
}
