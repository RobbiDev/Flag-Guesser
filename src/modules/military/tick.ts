// the daily military: factories build, wounded divisions recover, fronts fight,
// fleets clash, and the country gets tired of war

import type { BusEvent, ModuleContext } from "../../core";
import { CLOCK_EVENTS } from "../clock";
import { diplomacyApi } from "../diplomacy";
import { economyApi } from "../economy";
import { territoryApi } from "../territory";
import { charactersApi } from "../characters";
import { fightFront } from "./combat";
import { UNITS } from "./data/units";
import { BASELINE_UPKEEP, isOverseas, menUnderArms, navalSuperiority, productionPerDay, upkeep } from "./model";
import { unitName, type MilitaryState } from "./state";
import { DEMANDS, signPeace, type Demand } from "./orders";

export function tickMilitary(military: MilitaryState, ctx: ModuleContext): MilitaryState {
  const game = ctx.game;
  const day = game.meta.day;

  // production: each item can't go faster than its build time, and all items share the arms industry
  let points = productionPerDay(game);
  for (const item of military.queue) {
    const info = UNITS[item.type];
    const want = info.cost / info.days;
    const used = Math.min(want, points);
    if (used <= 0) break;
    points -= used;
    item.progress = Math.round((item.progress + used / info.cost) * 100000) / 100000;
  }
  for (const item of military.queue.filter((q) => q.progress >= 1)) {
    const info = UNITS[item.type];
    const count = military.units.filter((u) => u.type === item.type).length + 1;
    const base = item.baseId ?? military.bases.find((b) => b.open && b.kind === info.baseKind && military.units.filter((u) => u.baseId === b.id).length < b.capacity)?.id ?? null;
    military.units.push({ id: `unit_${military.nextId++}`, type: item.type, name: unitName(item.type, count), strength: 1, experience: 0.05, baseId: base, armyId: null });
    military.log.push({ day, text: `${unitName(item.type, count)} is ready` });
    ctx.emit({ type: "military/unit_ready", payload: { type: item.type } });
  }
  military.queue = military.queue.filter((q) => q.progress < 1);

  // wounded units at home recover
  const frontArmies = new Set(military.fronts.map((f) => f.armyId));
  const short = economyApi.getStateEconomy(game, "CT")?.shortage.arms ?? 0;
  for (const unit of military.units) {
    if (unit.armyId && frontArmies.has(unit.armyId)) continue;
    if (unit.strength < 1) unit.strength = Math.min(1, Math.round((unit.strength + 0.004 * (1 - short)) * 10000) / 10000);
  }

  // fronts: drop the ones whose war is over, fight the rest
  const wars = diplomacyApi.getWarsOf(game, "USA");
  military.fronts = military.fronts.filter((f) => wars.some((w) => w.id === f.warId && (w.attackers.includes(f.enemy) || w.defenders.includes(f.enemy))));
  const before = military.casualties;
  for (const front of military.fronts) fightFront(military, front, ctx);

  // shattered units are gone
  for (const dead of military.units.filter((u) => u.strength < 0.12)) {
    military.log.push({ day, text: `${dead.name} was destroyed` });
    for (const army of military.armies) army.unitIds = army.unitIds.filter((id) => id !== dead.id);
  }
  military.units = military.units.filter((u) => u.strength >= 0.12);

  // war weariness builds with time and blood, fades in peace
  if (wars.length) military.warWeariness = Math.min(1, military.warWeariness + 0.0005 + (military.casualties - before) / 2e6);
  else military.warWeariness = Math.max(0, military.warWeariness - 0.002);
  military.warWeariness = Math.round(military.warWeariness * 10000) / 10000;

  if (day % 7 === 6) weekly(military, ctx);
  if (military.log.length > 40) military.log.splice(0, military.log.length - 40);
  return military;
}

function weekly(military: MilitaryState, ctx: ModuleContext) {
  const game = ctx.game;
  // the bill
  ctx.emit({ type: "economy/set_external_line", payload: { line: "military_upkeep", value: Math.max(0, upkeep(military) - BASELINE_UPKEEP), label: "Military upkeep (above 1936)" } });
  const building = military.queue.reduce((sum, q) => sum + (UNITS[q.type].cost / UNITS[q.type].days) * 365, 0);
  ctx.emit({ type: "economy/set_external_line", payload: { line: "military_production", value: Math.min(building, productionPerDay(game) * 365), label: "Military production" } });
  ctx.emit({ type: "economy/set_extra_demand", payload: { good: "arms", value: military.queue.length * 0.15 } });

  // everyone in uniform is someone not looking for work
  const extra = Math.max(0, menUnderArms(military) - 300000);
  if (extra > 0) ctx.emit({ type: "economy/temp_modifier", payload: { target: "unemployment", value: -extra / 54e6, days: 8, source: "military:draft", label: "Men in uniform" } });

  // war weariness hits the people
  const w = military.warWeariness;
  for (const [group, scale] of [["youth", 22], ["middle_class", 14], ["retirees", 10], ["industrial_workers", 8]] as const) {
    ctx.emit({ type: "population/set_source", payload: { key: `military:weariness:${group}`, target: "approval", group, value: -Math.round(w * scale * 10) / 10, label: "War weariness" } });
  }
  ctx.emit({ type: "population/set_source", payload: { key: "military:weariness:radical", target: "radicalism", group: "youth", value: Math.round(w * 0.12 * 1000) / 1000, label: "War weariness" } });

  // sea war and enemy pressure, for wars we're in
  for (const war of diplomacyApi.getWarsOf(game, "USA")) {
    const enemies = war.attackers.includes("USA") ? war.defenders : war.attackers;
    const sign = war.attackers.includes("USA") ? 1 : -1;
    for (const enemy of enemies) {
      const country = diplomacyApi.getCountry(game, enemy);
      if (!country || country.controller !== enemy) continue;
      if (country.navy > 0) {
        const superiority = navalSuperiority(game, military, enemy);
        // fleets wear each other down
        ctx.emit({ type: "diplomacy/country_change", payload: { country: enemy, navyFactor: -0.03 * superiority } });
        for (const ship of military.units.filter((u) => UNITS[u.type].domain === "sea")) {
          ship.strength = Math.max(0.1, Math.round((ship.strength - 0.012 * (1 - superiority) * ctx.rng.next()) * 10000) / 10000);
        }
        if (superiority > 0.6) ctx.emit({ type: "diplomacy/country_change", payload: { country: enemy, gdpFactor: -0.004 } });
        if (superiority < 0.45) ctx.emit({ type: "economy/set_import_availability", payload: { value: 0.75 } });
        // whoever rules the sea gains ground (islands, colonies, convoys)
        ctx.emit({ type: "diplomacy/war_score", payload: { warId: war.id, delta: sign * (superiority - 0.5) * 3 } });
      }
      // with nobody fighting them, they come for us
      // (on the province map the enemy has to come and take ground itself, see theater)
      const onMap = (military.groundWar?.[enemy] ?? -99) >= game.meta.day - 10;
      const fighting = onMap || military.fronts.some((f) => f.warId === war.id && f.enemy === enemy && f.stance !== "defend");
      if (!fighting) {
        const theirs = diplomacyApi.getPower(game, enemy) / 300;
        const reach = isOverseas(game, enemy) ? 0.5 : 1;
        ctx.emit({ type: "diplomacy/war_score", payload: { warId: war.id, delta: -sign * Math.min(4, theirs * reach) } });
      }
    }
  }
}

export function onMilitaryEvent(military: MilitaryState, event: BusEvent, ctx: ModuleContext): MilitaryState {
  const p = event.payload ?? {};
  if (event.type === "military/new_airfield") {
    const stateId = String(p.stateId ?? "");
    const usState = territoryApi.getState(ctx.game, stateId);
    if (usState) {
      military.bases.push({
        id: `base_${military.nextId++}`, name: `${usState.capital} Army Air Field`, kind: "air", stateId,
        lon: usState.centroid[0] + 0.5, lat: usState.centroid[1] - 0.3, capacity: 3, readiness: 0.4, morale: 0.6, security: 0.5,
        commander: charactersApi.generate(ctx.rng, `cmdr_${military.nextId++}`, { ageMin: 45, ageMax: 58 }), open: true, upgrades: ["runway"],
      });
    }
  }
  if (event.type === "territory/borders_changed" && p.kind === "merge") {
    for (const base of military.bases) if (base.stateId === p.from) base.stateId = String(p.into);
  }
  // the ground war on the map hurts our units
  if (event.type === "military/unit_damage") {
    const unit = military.units.find((u) => u.id === p.unitId);
    if (unit) {
      unit.strength = Math.max(0, Math.round((unit.strength - Number(p.loss ?? 0)) * 10000) / 10000);
      unit.experience = Math.min(1, Math.round((unit.experience + 0.002) * 10000) / 10000);
      military.casualties += Math.round(Number(p.men ?? 0));
    }
  }
  if (event.type === "military/ground_war") (military.groundWar ??= {})[String(p.enemy)] = ctx.game.meta.day;
  if (event.type === "military/readiness_boost") military.readinessBoost = Math.min(0.3, military.readinessBoost + Number(p.value ?? 0));
  if (event.type === CLOCK_EVENTS.newMonth) {
    // base readiness follows the war department's money
    const budget = economyApi.getBaseSpending(ctx.game).dept_war ?? 380;
    const target = Math.min(0.9, 0.35 + (budget / 380) * 0.15 + (diplomacyApi.isAtWar(ctx.game) ? 0.2 : 0));
    for (const base of military.bases) base.readiness = Math.round((base.readiness + (target - base.readiness) * 0.15) * 1000) / 1000;
    military.readinessBoost = Math.max(0, military.readinessBoost - 0.01);
    // tell the diplomats how big our army is, so an alliance can hold us to our pledge
    ctx.emit({ type: "diplomacy/army_change", payload: { country: "USA", set: menUnderArms(military) / 1000 } });
  }
  if (event.type === CLOCK_EVENTS.newYear) for (const g of military.generals) g.age += 1;
  // a peace drawn on the map (the theater checked the score): the country's terms take effect here
  if (event.type === "military/peace_terms") {
    const war = diplomacyApi.getWarsOf(ctx.game, "USA").find((w) => w.id === event.payload?.warId);
    const demands = ((event.payload?.demands ?? []) as Demand[]).filter((d) => DEMANDS[d]);
    if (war) signPeace(military, ctx, war, demands, Number(event.payload?.score ?? 0), Number(event.payload?.provinces ?? 0));
  }
  if (event.type === "diplomacy/peace" || event.type === "diplomacy/war_declared" || event.type === "diplomacy/capitulated") military.pauseRequestedDay = ctx.game.meta.day;
  return military;
}
