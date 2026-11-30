// all the start dates. only 1936 is playable in the first run.

import type { Scenario } from "../core";
import { scenario1936 } from "./1936";

export interface ScenarioEntry {
  id: string;
  name: string;
  date: string;
  blurb: string;
  playable: boolean;
  build?: () => Scenario;
}

export const scenarios: ScenarioEntry[] = [
  {
    id: "1936",
    name: "Before the War",
    date: "January 1, 1936",
    blurb: "The Depression drags on, the Court is gunning for the New Deal, and Europe is rearming.",
    playable: true,
    build: () => scenario1936,
  },
  { id: "1950", name: "Cold War", date: "January 1, 1950", blurb: "Coming soon.", playable: false },
  { id: "2001", name: "New Millennium", date: "January 1, 2001", blurb: "Coming soon.", playable: false },
  { id: "2026", name: "Modern", date: "January 1, 2026", blurb: "Coming soon.", playable: false },
];

export function buildScenario(id: string): Scenario {
  const entry = scenarios.find((s) => s.id === id && s.playable && s.build);
  if (!entry?.build) throw new Error(`scenario not playable: ${id}`);
  return entry.build();
}
