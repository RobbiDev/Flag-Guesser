// the steps from democracy to dictatorship. severity drives backlash at home
// and abroad. emits are requests to other modules when a step is taken; undo
// runs when it's walked back.

import type { GroupId } from "../../policy";

export type StepId =
  | "emergency_powers" | "pack_courts" | "ignore_courts" | "delay_elections" | "rig_elections"
  | "suspend_congress" | "dissolve_congress" | "control_press" | "ban_parties" | "secret_police" | "self_coup";

export interface Step {
  id: StepId;
  label: string;
  description: string;
  requires: StepId[];
  capital: number;
  severity: number; // 1 to 5
  effects: Array<{ target: "approval" | "radicalism"; group?: GroupId; value: number }>;
  emits: Array<{ type: string; payload: Record<string, unknown> }>;
  undo: Array<{ type: string; payload: Record<string, unknown> }>;
}

export const STEPS: Step[] = [
  {
    id: "emergency_powers", label: "Declare a national emergency", requires: [], capital: 20, severity: 1,
    description: "Rule by decree for six months. Laws can be signed without Congress.",
    effects: [{ target: "approval", group: "middle_class", value: -4 }, { target: "approval", group: "business_owners", value: -3 }],
    emits: [], undo: [],
  },
  {
    id: "pack_courts", label: "Pack the Supreme Court by decree", requires: ["emergency_powers"], capital: 20, severity: 2,
    description: "Six new seats, filled by people who agree with you.",
    effects: [{ target: "approval", group: "middle_class", value: -6 }, { target: "approval", value: -2 }],
    emits: [{ type: "courts/expand", payload: { seats: 6 } }], undo: [],
  },
  {
    id: "ignore_courts", label: "Ignore the courts", requires: ["emergency_powers"], capital: 15, severity: 2,
    description: "The Court can rule what it likes. Nobody will enforce it.",
    effects: [{ target: "approval", group: "middle_class", value: -6 }, { target: "radicalism", group: "youth", value: 0.03 }],
    emits: [], undo: [],
  },
  {
    id: "delay_elections", label: "Postpone the elections", requires: ["emergency_powers"], capital: 25, severity: 3,
    description: "No vote until the emergency is over. Whenever that is.",
    effects: [{ target: "approval", value: -6 }, { target: "radicalism", group: "youth", value: 0.06 }, { target: "radicalism", group: "middle_class", value: 0.04 }],
    emits: [], undo: [],
  },
  {
    id: "rig_elections", label: "Rig the elections", requires: ["emergency_powers"], capital: 15, severity: 2,
    description: "Friendly counters, missing ballot boxes, a few extra voters in the cemetery.",
    effects: [{ target: "approval", value: -1 }],
    emits: [], undo: [],
  },
  {
    id: "suspend_congress", label: "Suspend Congress", requires: ["emergency_powers", "ignore_courts"], capital: 30, severity: 3,
    description: "Send them home. Every law is a decree now.",
    effects: [{ target: "approval", value: -8 }, { target: "radicalism", group: "middle_class", value: 0.05 }, { target: "radicalism", group: "business_owners", value: 0.05 }],
    emits: [], undo: [],
  },
  {
    id: "dissolve_congress", label: "Dissolve Congress", requires: ["suspend_congress"], capital: 30, severity: 4,
    description: "No more Congress. Not suspended: gone.",
    effects: [{ target: "approval", value: -6 }, { target: "radicalism", value: 0.05 }],
    emits: [], undo: [],
  },
  {
    id: "control_press", label: "Take control of the press", requires: ["emergency_powers"], capital: 15, severity: 2,
    description: "Censors in every newsroom. Bad news stops being news.",
    effects: [{ target: "approval", group: "middle_class", value: -6 }, { target: "approval", group: "youth", value: -6 }],
    emits: [{ type: "policy/enact", payload: { lawId: "press_freedom", level: "censored", how: "decree" } }],
    undo: [{ type: "policy/enact", payload: { lawId: "press_freedom", level: "free", how: "decree" } }],
  },
  {
    id: "ban_parties", label: "Ban the opposition parties", requires: ["control_press", "suspend_congress"], capital: 25, severity: 4,
    description: "One party. Yours.",
    effects: [{ target: "approval", group: "business_owners", value: -10 }, { target: "radicalism", value: 0.06 }],
    emits: [], undo: [],
  },
  {
    id: "secret_police", label: "Create a secret police", requires: ["control_press"], capital: 20, severity: 3,
    description: "Informers in every factory and every church. People go quiet.",
    effects: [{ target: "approval", value: -5 }, { target: "radicalism", group: "youth", value: 0.04 }],
    emits: [{ type: "intel/set_surveillance_event", payload: { on: true } }], undo: [],
  },
  {
    id: "self_coup", label: "Proclaim a new government", requires: ["dissolve_congress", "secret_police"], capital: 40, severity: 5,
    description: "The republic is over. You rule by decree, for life.",
    effects: [{ target: "approval", value: -10 }, { target: "radicalism", value: 0.08 }],
    emits: [], undo: [],
  },
];

export const STEPS_BY_ID: Record<StepId, Step> = Object.fromEntries(STEPS.map((s) => [s.id, s])) as Record<StepId, Step>;
