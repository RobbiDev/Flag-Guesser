// the policy builder: a law made from parts. the game reads what it touches
// and works out its effects from that, so "no pets" and "tax-free fridays"
// behave sensibly without anyone writing them by hand.

import type { Effect, GroupId } from "./schema";

export type BuilderAction = "ban" | "require" | "tax" | "subsidize" | "limit";
export type Enforcement = "lax" | "standard" | "strict";
export type TargetKind = "everyone" | "group" | "state" | "industry";

export interface Subject {
  id: string;
  label: string;
  // how much each group cares, -1 (hates losing it) to +1 (wants it gone or regulated)
  groups: Partial<Record<GroupId, number>>;
  good?: string; // industry it touches
  jobs: number; // share of jobs tied to it (positive = an industry people work in)
  policeLoad: number; // how hard it is to enforce, 0 to 1
  blackMarket: number; // how much people will dodge it
  silly: number; // how hard the press will laugh, 0 to 1
  freedom: number; // how much it intrudes on daily life, 0 to 1
}

// groups: how much each group likes the thing, -1 to +1.
// jobs: unemployment change per unit of "pushing it down" (positive = an industry people work in).
export const SUBJECTS: Subject[] = [
  { id: "pets", label: "pets", groups: { middle_class: 1, retirees: 1, youth: 0.6, farmers: 0.4 }, jobs: 0.001, policeLoad: 0.7, blackMarket: 0.8, silly: 1, freedom: 0.8 },
  { id: "nightlife", label: "being out after 10 pm", groups: { youth: 1, industrial_workers: 0.5, retirees: -0.3, middle_class: -0.1 }, jobs: 0.004, policeLoad: 0.8, blackMarket: 0.4, silly: 0.3, freedom: 0.9 },
  { id: "cars_downtown", label: "cars downtown", groups: { middle_class: 0.6, business_owners: 0.5, industrial_workers: 0.2 }, good: "consumer_goods", jobs: 0.002, policeLoad: 0.4, blackMarket: 0.1, silly: 0.4, freedom: 0.4 },
  { id: "workweek", label: "long work weeks", groups: { industrial_workers: -0.9, middle_class: -0.6, business_owners: 1, unemployed: -0.4 }, jobs: -0.008, policeLoad: 0.2, blackMarket: 0.2, silly: 0.1, freedom: 0.2 },
  { id: "military_service", label: "military service", groups: { youth: -1, veterans: 0.6, middle_class: -0.3 }, jobs: 0.01, policeLoad: 0.5, blackMarket: 0.3, silly: 0, freedom: 0.7 },
  { id: "friday_sales", label: "friday shopping", groups: { middle_class: 0.4, business_owners: 0.5, industrial_workers: 0.3 }, good: "consumer_goods", jobs: 0.001, policeLoad: 0.1, blackMarket: 0, silly: 0.6, freedom: 0 },
  { id: "liquor", label: "liquor", groups: { industrial_workers: 0.8, middle_class: 0.3, farmers: -0.3 }, good: "food", jobs: 0.003, policeLoad: 0.8, blackMarket: 1, silly: 0.2, freedom: 0.6 },
  { id: "radio", label: "radio broadcasts", groups: { middle_class: 0.7, youth: 0.6, retirees: 0.5 }, good: "electronics", jobs: 0.002, policeLoad: 0.5, blackMarket: 0.5, silly: 0.3, freedom: 0.9 },
  { id: "strikes", label: "strikes", groups: { industrial_workers: 1, business_owners: -0.8 }, jobs: 0, policeLoad: 0.7, blackMarket: 0.3, silly: 0, freedom: 0.7 },
  { id: "foreign_goods", label: "foreign goods", groups: { industrial_workers: -0.3, farmers: 0.3, middle_class: 0.4 }, good: "consumer_goods", jobs: 0.003, policeLoad: 0.3, blackMarket: 0.5, silly: 0, freedom: 0.2 },
  { id: "guns", label: "guns", groups: { farmers: 0.8, veterans: 0.6, middle_class: -0.3, retirees: -0.2 }, good: "arms", jobs: 0.001, policeLoad: 0.6, blackMarket: 0.7, silly: 0, freedom: 0.6 },
  { id: "dress_code", label: "a national dress code", groups: { youth: -0.9, middle_class: -0.4, retirees: 0.3 }, good: "consumer_goods", jobs: 0.001, policeLoad: 0.7, blackMarket: 0.2, silly: 0.9, freedom: 0.8 },
];

export const SUBJECTS_BY_ID: Record<string, Subject> = Object.fromEntries(SUBJECTS.map((s) => [s.id, s]));

const ACTION_SIGN: Record<BuilderAction, number> = { ban: -1, limit: -0.5, require: 0.6, tax: -0.35, subsidize: 0.7 };
const ENFORCEMENT: Record<Enforcement, { scale: number; police: number; black: number }> = {
  lax: { scale: 0.5, police: 0.4, black: 1.4 },
  standard: { scale: 1, police: 1, black: 1 },
  strict: { scale: 1.4, police: 1.8, black: 0.6 },
};

export interface BuiltPolicy {
  name: string;
  summary: string;
  effects: Effect[];
  controversy: number;
  courtRisk: number;
  cost: number; // yearly, millions
}

export interface BuilderInput {
  action: BuilderAction;
  subject: string;
  target: TargetKind;
  group?: GroupId;
  stateId?: string;
  enforcement: Enforcement;
  name?: string;
}

// work out what a law made of these parts actually does
export function buildPolicy(input: BuilderInput): BuiltPolicy | null {
  const subject = SUBJECTS_BY_ID[input.subject];
  if (!subject) return null;
  const sign = ACTION_SIGN[input.action];
  const enforce = ENFORCEMENT[input.enforcement];
  const effects: Effect[] = [];
  const scope = input.target === "state" && input.stateId ? { stateId: input.stateId } : {};
  const only = input.target === "group" && input.group ? input.group : undefined;

  // people react by how much they like the thing and which way the law pushes it
  for (const [group, like] of Object.entries(subject.groups) as Array<[GroupId, number]>) {
    if (only && group !== only) continue;
    const value = Math.round(like * sign * 8 * enforce.scale * 10) / 10;
    if (Math.abs(value) >= 0.5) effects.push({ target: "approval", group, value, ...scope });
  }
  // everyone resents rules that reach into their homes
  if (sign < 0 && subject.freedom > 0.3) effects.push({ target: "approval", value: -subject.freedom * 2.5 * enforce.scale, ...scope });
  // a law the press finds ridiculous costs you everywhere
  if (subject.silly > 0.5 && sign < 0) effects.push({ target: "approval", group: "middle_class", value: -subject.silly * 2, ...scope });

  // the industry around it
  if (subject.good && sign < 0) effects.push({ target: "capacity", good: subject.good, value: -0.05 * enforce.scale * -sign });
  if (subject.good && input.action === "subsidize") effects.push({ target: "capacity", good: subject.good, value: 0.04 });
  if (subject.jobs) effects.push({ target: "unemployment", value: Math.round(-subject.jobs * sign * enforce.scale * 10000) / 10000, ...scope });

  // enforcing it eats police time, and people find ways around it
  const crime = (sign < 0 ? subject.blackMarket * 0.03 * enforce.black : 0) + subject.policeLoad * 0.01 * enforce.police * (sign < 0 ? 1 : 0.3);
  if (crime > 0.002) effects.push({ target: "crime", value: Math.round(crime * 1000) / 1000, ...scope });
  if (sign < 0 && subject.freedom > 0.5) effects.push({ target: "radicalism", group: "youth", value: subject.freedom * 0.02 * enforce.scale });

  // money
  let cost = 0;
  if (input.action === "tax") effects.push({ target: "revenue", line: "custom_taxes", value: 40 * enforce.scale });
  if (input.action === "subsidize") cost = 60 * enforce.scale;
  if (input.action === "ban" || input.action === "limit") cost = 10 * enforce.police * subject.policeLoad;
  if (cost) effects.push({ target: "spending", line: "custom_programs", value: Math.round(cost) });
  if (subject.silly > 0.5 || subject.freedom > 0.7) effects.push({ target: "world_opinion", value: -Math.round((subject.silly + subject.freedom) * 2) });

  const verb = { ban: "Ban on", limit: "Limits on", require: "Required", tax: "Tax on", subsidize: "Subsidies for" }[input.action];
  const where = input.target === "group" && input.group ? ` for ${input.group.replace(/_/g, " ")}` : input.target === "state" && input.stateId ? ` in ${input.stateId}` : "";
  return {
    name: input.name?.trim().slice(0, 40) || `${verb} ${subject.label}${where}`,
    summary: `${verb} ${subject.label}${where}, ${input.enforcement} enforcement.`,
    effects: effects.map((e) => ({ ...e, value: Math.round(e.value * 1000) / 1000 })),
    controversy: Math.min(0.95, 0.25 + subject.freedom * 0.5 + subject.silly * 0.2),
    courtRisk: Math.min(0.9, subject.freedom * 0.7),
    cost: Math.round(cost),
  };
}

export const PRESETS: Array<{ id: string; label: string; input: BuilderInput }> = [
  { id: "no_pets", label: "No Pets", input: { action: "ban", subject: "pets", target: "everyone", enforcement: "standard", name: "The No Pets Act" } },
  { id: "curfew", label: "10 pm curfew", input: { action: "ban", subject: "nightlife", target: "everyone", enforcement: "standard", name: "National Curfew" } },
  { id: "no_cars", label: "Ban cars downtown", input: { action: "ban", subject: "cars_downtown", target: "everyone", enforcement: "standard", name: "Car-Free Downtowns" } },
  { id: "four_day_week", label: "Four-day work week", input: { action: "limit", subject: "workweek", target: "everyone", enforcement: "standard", name: "Four-Day Week Act" } },
  { id: "mandatory_service", label: "Mandatory service", input: { action: "require", subject: "military_service", target: "group", group: "youth", enforcement: "standard", name: "National Service Act" } },
  { id: "tax_free_fridays", label: "Tax-free Fridays", input: { action: "subsidize", subject: "friday_sales", target: "everyone", enforcement: "standard", name: "Tax-Free Fridays" } },
];
