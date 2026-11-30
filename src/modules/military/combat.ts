// one day of fighting on one front

import type { ModuleContext } from "../../core";
import { diplomacyApi } from "../diplomacy";
import { techApi } from "../tech";
import { STANCES, UNITS } from "./data/units";
import { airStrength, armyUnits, enemyGarrison, frontSupply, generalBonus, generalOf, isOverseas, landStrength, navalSuperiority, terrainOf } from "./model";
import type { Front, MilitaryState } from "./state";

export function fightFront(military: MilitaryState, front: Front, ctx: ModuleContext) {
  const game = ctx.game;
  const day = game.meta.day;
  if (day < front.arriveDay) return;
  const army = military.armies.find((a) => a.id === front.armyId);
  if (!army) return;
  const units = armyUnits(military, army);
  const stance = STANCES[front.stance];
  const terrain = terrainOf(military, front.enemy);
  const supply = frontSupply(game, military, front);
  const garrison = enemyGarrison(game, military, front);
  const enemyAir = (diplomacyApi.getCountry(game, front.enemy)?.gdp ?? 1) * 0.15;
  const ourAir = airStrength(units) * (1 + techApi.getBonus(game, "air_attack"));
  const airCover = ourAir + enemyAir > 0 ? ourAir / (ourAir + enemyAir) : 0.5;

  const armorShare = units.filter((u) => u.type === "armor").length / Math.max(1, units.length);
  const tech = 1 + techApi.getBonus(game, "land_attack") + armorShare * techApi.getBonus(game, "armor_attack") + techApi.getBonus(game, "landing") * (isOverseas(game, front.enemy) ? 1 : 0);
  const attack = landStrength(units, "attack") * tech * stance.attack * supply * (0.8 + airCover * 0.4) * (1 + generalBonus(military, army, "attack"));
  const defense = garrison * terrain.defense * (1 + front.entrenchment) * 0.9;
  const hold = landStrength(units, "defense") * supply * (1 + generalBonus(military, army, "defense"));

  // landing on a hostile shore needs control of the sea
  const canLand = !isOverseas(game, front.enemy) || navalSuperiority(game, military, front.enemy) > 0.45;

  let won = false;
  if (attack > 0 && canLand) {
    const ratio = attack / Math.max(0.1, defense);
    if (ratio > 0.7) {
      front.progress += (ratio - 0.6) * 3.5 * (0.6 + ctx.rng.next() * 0.8);
      won = ratio > 1;
    }
    front.entrenchment = Math.max(0, front.entrenchment - 0.01 * stance.attack);
  } else {
    front.entrenchment = Math.min(0.6, front.entrenchment + 0.004);
  }

  // losses on both sides
  const pressure = defense / Math.max(0.1, hold + attack * 0.3);
  const ourLoss = Math.min(0.03, 0.0025 * stance.losses * pressure * (0.7 + ctx.rng.next() * 0.6));
  let menLost = 0;
  for (const unit of units) {
    if (UNITS[unit.type].domain === "sea") continue;
    const loss = ourLoss * (UNITS[unit.type].domain === "air" ? 0.5 : 1);
    unit.strength = Math.max(0, Math.round((unit.strength - loss) * 10000) / 10000);
    unit.experience = Math.min(1, unit.experience + 0.0015);
    menLost += UNITS[unit.type].men * loss;
  }
  military.casualties += Math.round(menLost);
  const general = generalOf(military, army);
  if (general) general.experience = Math.min(1, general.experience + 0.0008);
  if (attack > 0) ctx.emit({ type: "diplomacy/army_change", payload: { country: front.enemy, factor: -Math.min(0.01, 0.0015 * stance.attack * (attack / Math.max(0.1, defense + attack))) } });

  // took the province?
  if (front.progress >= 100) {
    front.progress = 0;
    front.province += 1;
    front.entrenchment = 0.15;
    const war = diplomacyApi.getWars(game).find((w) => w.id === front.warId);
    const sign = war?.attackers.includes("USA") ? 1 : -1;
    ctx.emit({ type: "diplomacy/war_score", payload: { warId: front.warId, delta: sign * (100 / front.depth) * 0.9 } });
    const enemyName = diplomacyApi.getCountryName(game, front.enemy);
    ctx.emit({ type: "military/battle", payload: { headline: `${army.name.toUpperCase()} BREAKS THROUGH IN ${enemyName.toUpperCase()}`, won: true } });
    military.log.push({ day, text: `${army.name} took province ${front.province} of ${front.depth} in ${enemyName}` });
  }
  front.lastBattle = { day, ours: Math.round(attack * 10) / 10, theirs: Math.round(defense * 10) / 10, won };
  front.progress = Math.round(front.progress * 100) / 100;
}
