// what an event is, as data. conditions read named metrics, effects are
// translated into requests for other modules. no engine changes to add one.

import { z } from "zod";

export const conditionSchema = z.object({
  metric: z.string(), // see metrics.ts
  op: z.enum([">", "<", ">=", "<=", "=="]),
  value: z.number(),
});

export const effectSchema = z.object({
  kind: z.enum([
    "approval", "radicalism", "crime", "money", "unemployment", "capacity", "slump", "capital",
    "law", "bill", "infrastructure", "population", "emit", "secretary_died", "member_died",
    "opinion", "tension", "stability",
  ]),
  value: z.number().optional(),
  group: z.string().optional(),
  scope: z.enum(["state", "nation"]).default("state"),
  days: z.number().optional(),
  good: z.string().optional(),
  lawId: z.string().optional(),
  level: z.string().optional(),
  specialId: z.string().optional(),
  key: z.string().optional(),
  type: z.string().optional(),
  payload: z.record(z.unknown()).optional(),
  deptId: z.string().optional(),
  role: z.string().optional(),
  country: z.string().optional(),
  label: z.string().optional(),
});

export const optionSchema = z.object({
  id: z.string(),
  label: z.string(),
  effects: z.array(effectSchema).default([]),
  next: z.object({ eventId: z.string(), days: z.number() }).optional(),
});

export const triggerSchema = z.discriminatedUnion("kind", [
  // checked every week, per state or once for the nation
  z.object({
    kind: z.literal("condition"),
    scope: z.enum(["state", "nation"]),
    conditions: z.array(conditionSchema),
    weekly: z.number(), // chance per week once the conditions hold
    cooldown: z.number().default(180),
    months: z.array(z.number()).optional(),
  }),
  // a date. historical events fire on the day in historical mode; in dynamic mode they need their conditions and a coin flip
  z.object({
    kind: z.literal("date"),
    date: z.object({ year: z.number(), month: z.number(), day: z.number() }),
    dynamicChance: z.number().default(0.5),
    conditions: z.array(conditionSchema).default([]),
    stateId: z.string().optional(),
  }),
  // something happened on the bus
  z.object({
    kind: z.literal("bus"),
    eventType: z.string(),
    match: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
    // skip it if any of these payload fields match
    except: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
    chance: z.number().default(1),
  }),
  // only reached through another event's "next"
  z.object({ kind: z.literal("chain") }),
]);

export const eventSchema = z.object({
  id: z.string(),
  title: z.string(),
  kicker: z.string(), // small label above the title
  text: z.string(), // {state} {city} {capital} {senator} {company} {union} {leader} {secretary} {payload.x}
  headline: z.string(),
  historical: z.boolean().default(false),
  trigger: triggerSchema,
  options: z.array(optionSchema).min(1),
  scene: z.string().optional(), // play as a scene instead of a card
  important: z.boolean().default(false), // counts as a major event
});

export type EventCondition = z.infer<typeof conditionSchema>;
export type EventEffect = z.infer<typeof effectSchema>;
export type EventOption = z.infer<typeof optionSchema>;
export type EventDef = z.infer<typeof eventSchema>;

// scenes: a few beats of dialogue, each choice adds to a score; the score picks the outcome
export const sceneSchema = z.object({
  id: z.string(),
  title: z.string(),
  setting: z.enum(["factory", "office", "farm", "hall", "summit", "street", "night"]),
  cast: z.array(z.object({ id: z.string(), name: z.string(), role: z.string(), side: z.enum(["left", "right", "center"]) })),
  beats: z.array(z.object({
    id: z.string(),
    speaker: z.string(), // cast id
    line: z.string(),
    choices: z.array(z.object({
      label: z.string(),
      score: z.number(),
      reply: z.string().optional(),
      effects: z.array(effectSchema).default([]),
      next: z.string().nullable(), // beat id, or null to end
    })).min(2),
  })).min(3),
  outcomes: z.array(z.object({
    minScore: z.number(),
    label: z.string(),
    text: z.string(),
    effects: z.array(effectSchema),
  })).min(2),
});

export type SceneDef = z.infer<typeof sceneSchema>;
