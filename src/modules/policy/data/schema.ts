// the shape of a law. effects are plain data that other modules read through
// policyApi.getEffects(target). adding a law never needs engine changes.

import { z } from "zod";

export const GROUP_IDS = [
  "industrial_workers",
  "farmers",
  "business_owners",
  "middle_class",
  "youth",
  "veterans",
  "retirees",
  "unemployed",
] as const;

export const EFFECT_TARGETS = [
  "unemployment", // added to each state's unemployment target (0.01 = one point)
  "growth", // yearly productivity growth
  "approval", // group approval points (needs group, or hits everyone)
  "radicalism", // group radicalism (0.01 = one point)
  "crime", // added to crime target
  "food_price", // added to the food price index
  "spending", // yearly federal spending in millions (needs line)
  "revenue", // yearly revenue in millions (needs line)
  "income_tax_rate", // effective income tax rate
  "tariff_rate",
  "capacity", // production capacity multiplier for a good (needs good)
  "conscription", // share of young men drafted
  "immigration", // yearly immigrants
  "press_freedom", // 0 to 1
  "police_strength", // multiplier on policing
  "power", // yearly power infrastructure growth
  "stability", // stability points
  "political_capital", // monthly political capital
  "world_opinion", // how foreigners see you
] as const;

export const effectSchema = z.object({
  target: z.enum(EFFECT_TARGETS),
  value: z.number(),
  group: z.enum(GROUP_IDS).optional(),
  line: z.string().optional(),
  good: z.string().optional(),
  // optional filter: only in states of this region, or one state
  region: z.string().optional(),
  stateId: z.string().optional(),
});

export const lawLevelSchema = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string(),
  effects: z.array(effectSchema),
});

export const lawSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(["economy", "labor", "social", "security", "foreign", "rights"]),
  description: z.string(),
  levels: z.array(lawLevelSchema).min(2),
  controversy: z.number().min(0).max(1), // how hard it is to get through congress
  courtRisk: z.number().min(0).max(1), // chance someone sues and it reaches the supreme court
  executiveOrder: z.boolean().default(false), // can the president just do it
  newDeal: z.boolean().default(false), // the conservative justices hate these
});

export type Effect = z.infer<typeof effectSchema>;
export type LawLevel = z.infer<typeof lawLevelSchema>;
export type Law = z.infer<typeof lawSchema>;
export type GroupId = (typeof GROUP_IDS)[number];
export type EffectTarget = (typeof EFFECT_TARGETS)[number];
