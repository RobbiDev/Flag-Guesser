// interwar big projects. cost in millions, build time in days, jobs as a
// share of the state's labor force while it's being built.

import type { GroupId } from "../../policy";

export type ProjectEffect =
  | { kind: "infrastructure"; key: "roads" | "rail" | "power"; value: number; scope?: "state" | "neighbors" | "rural" }
  | { kind: "capacity"; good: string; value: number }
  | { kind: "growth"; value: number }
  | { kind: "approval"; group?: GroupId; value: number; scope?: "state" | "nation" }
  | { kind: "emit"; type: string; payload: Record<string, unknown> };

export interface ProjectTemplate {
  id: string;
  name: string;
  era: "interwar";
  description: string;
  cost: number;
  days: number;
  jobs: number;
  national?: boolean;
  allowed?: string[]; // states where it can be built
  onComplete: ProjectEffect[];
}

export const PROJECTS: ProjectTemplate[] = [
  {
    id: "dam", name: "Valley Authority Dam", era: "interwar",
    description: "A TVA-style dam: flood control, cheap power for a whole region, and an aluminum plant or two.",
    cost: 320, days: 1460, jobs: 0.015,
    allowed: ["TN", "AL", "KY", "WA", "OR", "MT", "ID", "CO", "AZ", "NV", "CA", "MO", "AR", "OK", "TX", "NC", "GA", "SC", "VA", "WV", "MN", "NE", "SD", "ND"],
    onComplete: [
      { kind: "infrastructure", key: "power", value: 0.25 },
      { kind: "infrastructure", key: "power", value: 0.08, scope: "neighbors" },
      { kind: "capacity", good: "chemicals", value: 0.6 },
      { kind: "capacity", good: "machinery", value: 0.3 },
      { kind: "approval", group: "farmers", value: 5 },
      { kind: "growth", value: 0.0008 },
    ],
  },
  {
    id: "highway", name: "Turnpike", era: "interwar",
    description: "One of the first highways: four lanes, no traffic lights, tunnels through the mountains.",
    cost: 110, days: 900, jobs: 0.008,
    onComplete: [
      { kind: "infrastructure", key: "roads", value: 0.2 },
      { kind: "infrastructure", key: "roads", value: 0.04, scope: "neighbors" },
      { kind: "growth", value: 0.0004 },
      { kind: "approval", group: "middle_class", value: 3 },
    ],
  },
  {
    id: "airfield", name: "Municipal Airfield", era: "interwar",
    description: "A modern airfield with paved runways. Airlines want it, and so does the Air Corps.",
    cost: 35, days: 365, jobs: 0.003,
    onComplete: [
      { kind: "growth", value: 0.0002 },
      { kind: "approval", group: "business_owners", value: 2 },
      { kind: "emit", type: "military/new_airfield", payload: {} },
    ],
  },
  {
    id: "rural_power", name: "Rural Electrification Program", era: "interwar", national: true,
    description: "A crash program of power lines and co-ops to every farm district in the country.",
    cost: 240, days: 1095, jobs: 0.004,
    onComplete: [
      { kind: "infrastructure", key: "power", value: 0.12, scope: "rural" },
      { kind: "approval", group: "farmers", value: 6, scope: "nation" },
    ],
  },
  {
    id: "rail_modernization", name: "Rail Modernization", era: "interwar",
    description: "New track, signals and diesel engines for the state's railroads.",
    cost: 90, days: 730, jobs: 0.006,
    onComplete: [
      { kind: "infrastructure", key: "rail", value: 0.15 },
      { kind: "growth", value: 0.0003 },
    ],
  },
];

export const PROJECTS_BY_ID: Record<string, ProjectTemplate> = Object.fromEntries(PROJECTS.map((p) => [p.id, p]));
