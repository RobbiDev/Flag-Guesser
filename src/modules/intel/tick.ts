// networks grow, moles dig in, plots ripen, and secrets leak

import { clamp, type BusEvent, type ModuleContext } from "../../core";
import { charactersApi } from "../characters";
import { clockApi, CLOCK_EVENTS } from "../clock";
import { diplomacyApi } from "../diplomacy";
import { economyApi } from "../economy";
import { militaryApi } from "../military";
import { policyApi } from "../policy";
import { populationApi } from "../population";
import { exposeNetwork } from "./actions";
import { capabilityTarget, counterintel, foreignCapability } from "./model";
import type { AgencyId, IntelState } from "./state";

const PARANOID = new Set(["fascist", "communist"]);

export function tickIntel(intel: IntelState, ctx: ModuleContext): IntelState {
  const game = ctx.game;
  const foreign = foreignCapability(intel);
  for (const network of Object.values(intel.networks)) {
    const country = diplomacyApi.getCountry(game, network.country);
    if (!country || country.controller !== network.country) continue;
    if (network.building) {
      const embassy = diplomacyApi.getRelation(game, network.country)?.embassy ? 1.3 : 0.7;
      network.strength = Math.min(1, Math.round((network.strength + foreign * 0.0016 * embassy) * 10000) / 10000);
      // police states hunt spies harder
      network.exposure = Math.min(1, network.exposure + (PARANOID.has(country.government) ? 0.0009 : 0.0004));
    }
    if (ctx.rng.chance(network.exposure * 0.003)) exposeNetwork(intel, network.country, "their counterintelligence rolled up the network", ctx);
  }
  return intel;
}

function monthly(intel: IntelState, ctx: ModuleContext) {
  const game = ctx.game;
  const day = game.meta.day;
  for (const agency of Object.values(intel.agencies)) {
    agency.capability = Math.round((agency.capability + (capabilityTarget(agency) - agency.capability) * 0.08) * 1000) / 1000;
    // a director nobody watches starts keeping files
    if (agency.founded) agency.files = Math.round(clamp(agency.files + (1 - agency.oversight) * 0.012 * agency.director.ambition, 0, 1) * 1000) / 1000;
  }
  const budget = Object.values(intel.agencies).reduce((s, a) => s + (a.founded ? a.budget : 0), 0);
  ctx.emit({ type: "economy/set_external_line", payload: { line: "intelligence", value: Math.max(0, budget - 6), label: "Intelligence (above 1936)" } });

  // hostile powers try to plant moles
  const counter = counterintel(game, intel);
  for (const country of ["GER", "JPN", "SOV", "ITA"]) {
    if (diplomacyApi.getOpinionOfUs(game, country) > 10) continue;
    if (ctx.rng.chance(0.035 * (1 - counter))) {
      const founded = (Object.keys(intel.agencies) as AgencyId[]).filter((id) => intel.agencies[id].founded);
      intel.moles.push({ id: `mole_${intel.nextId++}`, country, agency: ctx.rng.pick(founded), since: day, found: false });
    }
  }
  // moles do damage, and counterintelligence might catch one
  for (const mole of intel.moles.filter((m) => !m.found)) {
    const networks = Object.values(intel.networks);
    if (networks.length && ctx.rng.chance(0.3)) {
      const hit = ctx.rng.pick(networks);
      hit.exposure = Math.min(1, hit.exposure + 0.1);
    }
    if (ctx.rng.chance(counter * 0.22)) {
      mole.found = true;
      ctx.emit({ type: "intel/mole_found", payload: { moleId: mole.id, country: mole.country, countryName: diplomacyApi.getCountryName(game, mole.country), agency: intel.agencies[mole.agency].name } });
    }
  }

  // domestic surveillance leaks if the press is free
  if (intel.surveillance && ctx.rng.chance(0.04 * Math.max(0.2, policyApi.sum(game, "press_freedom")))) {
    intel.surveillance = false;
    ctx.emit({ type: "intel/surveillance_leak", payload: { agency: "FBI" } });
  }
  if (intel.agencies.fbi.files > 0.65 && ctx.rng.chance(0.05)) ctx.emit({ type: "intel/director_files", payload: { name: intel.agencies.fbi.director.name } });

  // officers get restless when the army is starved, humiliated, or bled
  const veterans = populationApi.getGroupNational(game, "veterans").approval;
  const budget1936 = 380;
  const warBudget = economyApi.getBaseSpending(game).dept_war ?? budget1936;
  const discontent = Math.max(0, (45 - veterans) / 40) + Math.max(0, (budget1936 - warBudget) / budget1936) + (readWarWeariness(ctx) > 0.4 ? 0.3 : 0);
  if (!intel.plots.length && discontent > 0.25 && ctx.rng.chance(discontent * 0.08)) {
    const grievance = warBudget < budget1936 * 0.8 ? "the army being starved of money" : veterans < 40 ? "how the government treats veterans" : "a war going badly";
    const plot = { id: `plot_${intel.nextId++}`, stage: 1, leader: `Colonel ${charactersApi.name(ctx.rng)}`, grievance, startDay: day, nextDay: day + ctx.rng.int(40, 80) };
    intel.plots.push(plot);
    ctx.emit({ type: "intel/plot_stage", payload: { plotId: plot.id, stage: 1, leader: plot.leader, grievance } });
  }
  for (const plot of [...intel.plots]) {
    if (day < plot.nextDay) continue;
    if (discontent < 0.1 && ctx.rng.chance(0.5)) {
      intel.plots = intel.plots.filter((p) => p.id !== plot.id);
      continue;
    }
    plot.stage += 1;
    plot.nextDay = day + ctx.rng.int(40, 80);
    if (plot.stage > 3) {
      intel.plots = intel.plots.filter((p) => p.id !== plot.id);
      ctx.emit({ type: "intel/plot_climax", payload: { plotId: plot.id, leader: plot.leader, grievance: plot.grievance } });
    } else {
      ctx.emit({ type: "intel/plot_stage", payload: { plotId: plot.id, stage: plot.stage, leader: plot.leader, grievance: plot.grievance } });
    }
  }

  // the oss comes with a war (in historical mode, mid 1942)
  const date = clockApi.getDate(game);
  if (!intel.agencies.oss.founded && day - intel.ossOfferedDay > 180 && diplomacyApi.isAtWar(game) && (clockApi.getMode(game) === "dynamic" || date.year >= 1942)) {
    intel.ossOfferedDay = day;
    ctx.emit({ type: "intel/oss_available", payload: {} });
  }
}

function readWarWeariness(ctx: ModuleContext): number {
  return militaryApi.getWarWeariness(ctx.game);
}

export function onIntelEvent(intel: IntelState, event: BusEvent, ctx: ModuleContext): IntelState {
  const p = event.payload ?? {};
  if (event.type === CLOCK_EVENTS.newMonth) monthly(intel, ctx);
  if (event.type === CLOCK_EVENTS.newYear) for (const a of Object.values(intel.agencies)) a.director.age += 1;
  if (event.type === "intel/investigate_plot") investigate(intel, String(p.plotId), ctx);
  if (event.type === "intel/end_plot") intel.plots = intel.plots.filter((x) => x.id !== p.plotId);
  if (event.type === "intel/feed_disinformation") {
    const network = intel.networks[String(p.country)];
    if (network) network.strength = Math.min(1, network.strength + 0.1);
  }
  if (event.type === "intel/found_oss") foundOss(intel, ctx);
  if (event.type === "intel/set_surveillance_event") intel.surveillance = !!p.on;
  if (event.type === "intel/mole_turned") {
    const mole = intel.moles.find((m) => m.id === p.moleId);
    if (mole) {
      const network = intel.networks[mole.country];
      if (network) network.strength = Math.min(1, network.strength + 0.15);
    }
  }
  return intel;
}

export function investigate(intel: IntelState, plotId: string, ctx: ModuleContext) {
  const plot = intel.plots.find((p) => p.id === plotId);
  if (!plot) return;
  if (ctx.rng.chance(0.35 + counterintel(ctx.game, intel) * 0.5)) {
    intel.plots = intel.plots.filter((p) => p.id !== plotId);
    intel.log.push({ day: ctx.game.meta.day, text: `The FBI broke up ${plot.leader}'s circle` });
    ctx.emit({ type: "intel/plot_crushed", payload: { leader: plot.leader } });
  } else {
    plot.nextDay = Math.max(ctx.game.meta.day + 10, plot.nextDay - 20);
    intel.log.push({ day: ctx.game.meta.day, text: `The investigation into ${plot.leader} went nowhere` });
  }
}

export function foundOss(intel: IntelState, _ctx: ModuleContext) {
  const oss = intel.agencies.oss;
  if (oss.founded) return;
  oss.founded = true;
  oss.budget = 40;
  oss.capability = 0.2;
}
