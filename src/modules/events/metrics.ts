// named numbers events can test. each returns a value, a readable label and,
// where we can, what's pushing on it (for the why button).

import { readSlice, type GameState, type Modifier } from "../../core";
import { clockApi } from "../clock";
import { congressApi } from "../congress";
import { departmentsApi } from "../departments";
import { diplomacyApi } from "../diplomacy";
import { intelApi } from "../intel";
import { militaryApi } from "../military";
import { economyApi, type Good } from "../economy";
import { executiveApi } from "../executive";
import { policyApi, type GroupId } from "../policy";
import { populationApi } from "../population";
import { territoryApi } from "../territory";

export interface MetricReading {
  value: number;
  label: string;
  explain?: Modifier[];
}

type Provider = (game: GameState, arg: string, stateId?: string) => MetricReading;

const where = (game: GameState, stateId?: string) => (stateId ? ` in ${territoryApi.getStateName(game, stateId)}` : " nationally");
const pctText = (v: number) => `${(v * 100).toFixed(0)}%`;

// other modules can add metrics (diplomacy adds tension and opinions, etc)
export const extraMetrics: Record<string, Provider> = {};

const PROVIDERS: Record<string, Provider> = {
  unemployment: (game, _arg, stateId) => {
    const value = stateId ? economyApi.getStateUnemployment(game, stateId) : economyApi.getNationalUnemployment(game);
    return { value, label: `Unemployment${where(game, stateId)} is ${pctText(value)}`, explain: stateId ? economyApi.explainUnemployment(game, stateId).modifiers : undefined };
  },
  approval: (game, _arg, stateId) => {
    const value = stateId ? populationApi.getStateMood(game, stateId) : populationApi.getApproval(game);
    return { value, label: `Approval of the president${where(game, stateId)} is ${value.toFixed(0)}%` };
  },
  stability: (game) => {
    const value = populationApi.getStability(game);
    return { value, label: `National stability is ${value.toFixed(0)}` };
  },
  radicalism: (game, group, stateId) => {
    const g = group as GroupId;
    const value = stateId ? populationApi.getGroup(game, stateId, g)?.radicalism ?? 0 : populationApi.getGroupNational(game, g).radicalism;
    return {
      value,
      label: `${populationApi.groupLabel(g)} radicalism${where(game, stateId)} is ${pctText(value)}`,
      explain: stateId ? populationApi.explainRadicalism(game, stateId, g).modifiers : undefined,
    };
  },
  group_approval: (game, group, stateId) => {
    const g = group as GroupId;
    const value = stateId ? populationApi.getGroup(game, stateId, g)?.approval ?? 50 : populationApi.getGroupNational(game, g).approval;
    return {
      value,
      label: `${populationApi.groupLabel(g)} approval${where(game, stateId)} is ${value.toFixed(0)}%`,
      explain: stateId ? populationApi.explainApproval(game, stateId, g).modifiers : undefined,
    };
  },
  crime: (game, _arg, stateId) => {
    const value = stateId ? populationApi.getCrime(game, stateId) : 0;
    return { value, label: `Crime${where(game, stateId)} is ${pctText(value)}`, explain: stateId ? populationApi.explainCrime(game, stateId).modifiers : undefined };
  },
  food_price: (game) => {
    const r = economyApi.explainFoodPrice(game);
    return { value: r.value, label: `Food prices are at ${r.value.toFixed(2)} of normal`, explain: r.modifiers };
  },
  price: (game, good) => {
    const value = economyApi.getPrice(game, good as Good);
    return { value, label: `${economyApi.goodLabel(good as Good)} prices are at ${value.toFixed(2)} of normal` };
  },
  shortage: (game, _arg, stateId) => {
    const value = stateId ? economyApi.getShortage(game, stateId) : 0;
    return { value, label: `Goods shortages${where(game, stateId)} at ${pctText(value)}` };
  },
  specialty: (game, good, stateId) => {
    const value = stateId ? territoryApi.getState(game, stateId)?.specialties[good] ?? 0 : 0;
    return { value, label: `${territoryApi.getStateName(game, stateId ?? "")} is a ${good.replace("_", " ")} state` };
  },
  urban: (game, _arg, stateId) => {
    const value = stateId ? territoryApi.getState(game, stateId)?.urban ?? 0 : 0.56;
    return { value, label: `${pctText(value)} of people live in cities${where(game, stateId)}` };
  },
  region: (game, region, stateId) => {
    const value = stateId && territoryApi.getState(game, stateId)?.region === region ? 1 : 0;
    return { value, label: `In the ${region}` };
  },
  in: (game, list, stateId) => ({ value: stateId && list.split(",").includes(stateId) ? 1 : 0, label: `${territoryApi.getStateName(game, stateId ?? "")} is in harm's way` }),
  state: (game, id, stateId) => ({ value: stateId === id ? 1 : 0, label: territoryApi.getStateName(game, id) }),
  power: (game, _arg, stateId) => {
    const value = stateId ? territoryApi.getState(game, stateId)?.infrastructure.power ?? 0 : 0;
    return { value, label: `${pctText(value)} of homes have power${where(game, stateId)}` };
  },
  slump: (game) => {
    const value = economyApi.getSlump(game);
    return { value, label: `The Depression is still ${value > 0.12 ? "deep" : "lingering"}` };
  },
  deficit_ratio: (game) => {
    const value = economyApi.getDeficit(game) / Math.max(1, economyApi.getGdp(game));
    return { value, label: `The deficit is ${pctText(value)} of GDP` };
  },
  debt_ratio: (game) => {
    const value = economyApi.getDebt(game) / Math.max(1, economyApi.getGdp(game));
    return { value, label: `The debt is ${pctText(value)} of GDP` };
  },
  law: (game, lawId) => {
    const value = policyApi.getLevelIndex(game, lawId);
    return { value, label: `${policyApi.getLaw(lawId)?.name ?? lawId}: ${policyApi.getLevel(game, lawId)?.label ?? "?"}` };
  },
  dept_corruption: (game, deptId) => {
    const value = departmentsApi.getDepartment(game, deptId)?.corruption ?? 0;
    return { value, label: `Corruption at ${departmentsApi.infoById[deptId]?.name ?? deptId} is ${pctText(value)}` };
  },
  max_dept_corruption: (game) => {
    const depts = departmentsApi.getDepartments(game);
    const worst = depts.reduce((a, b) => (b.corruption > a.corruption ? b : a), depts[0]);
    return { value: worst?.corruption ?? 0, label: worst ? `Corruption at ${departmentsApi.infoById[worst.id].name} is ${pctText(worst.corruption)}` : "No departments" };
  },
  month: (game) => ({ value: clockApi.getDate(game).month, label: "The season" }),
  year: (game) => ({ value: clockApi.getDate(game).year, label: `It's ${clockApi.getDate(game).year}` }),
  capital: (game) => ({ value: executiveApi.getCapital(game), label: `You have ${executiveApi.getCapital(game).toFixed(0)} political capital` }),
  senate_loyalty: (game, _arg, stateId) => {
    const senators = congressApi.getMembers(game, "senate").filter((m) => m.stateId === stateId);
    const value = senators.length ? Math.min(...senators.map((m) => m.loyalty)) : 1;
    return { value, label: `A senator from ${territoryApi.getStateName(game, stateId ?? "")} is wavering` };
  },
  bonus: (game, key) => ({ value: departmentsApi.getBonus(game, key), label: `Department priority: ${key.replace("_", " ")}` }),
  tension: (game) => {
    const value = diplomacyApi.getTension(game);
    return { value, label: `World tension is at ${value.toFixed(0)}` };
  },
  opinion: (game, country) => {
    const value = diplomacyApi.getOpinionOfUs(game, country);
    return { value, label: `${diplomacyApi.getCountryName(game, country)} feels ${value > 20 ? "warm" : value < -20 ? "hostile" : "cool"} toward us (${value.toFixed(0)})` };
  },
  at_war: (game, country) => {
    const value = diplomacyApi.isAtWar(game, country || "USA") ? 1 : 0;
    return { value, label: `${diplomacyApi.getCountryName(game, country || "USA")} is ${value ? "at war" : "at peace"}` };
  },
  independent: (game, country) => ({
    value: diplomacyApi.getController(game, country) === country ? 1 : 0,
    label: `${diplomacyApi.getCountryName(game, country)} is independent`,
  }),
  war_weariness: (game) => {
    const value = militaryApi.getWarWeariness(game);
    return { value, label: `War weariness is at ${(value * 100).toFixed(0)}%` };
  },
  intel: (game, country) => {
    const value = intelApi.getKnowledge(game, country);
    return { value, label: `Our spy network in ${country} is at ${(value * 100).toFixed(0)}%` };
  },
  mode_dynamic: (game) => ({ value: clockApi.getMode(game) === "dynamic" ? 1 : 0, label: "Dynamic history" }),
  active: (game, moduleId) => ({ value: readSlice(game, moduleId) ? 1 : 0, label: `${moduleId} is running` }),
};

export function readMetric(game: GameState, name: string, stateId?: string): MetricReading {
  const [key, arg = ""] = name.split(":");
  const provider = PROVIDERS[key] ?? extraMetrics[key];
  if (!provider) return { value: Number.NaN, label: `unknown metric ${name}` };
  return provider(game, arg, stateId);
}
