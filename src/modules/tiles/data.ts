// what can be built on a county tile, what it costs and what it does once it stands.
// cost in $ millions, weeks to build. jobs and housing in thousands of people.

import type { Good } from "../economy";

export type BuildKind =
  | "suburb" | "industry" | "port" | "rail" | "university" | "military" | "airfield" | "airport"
  | "hospital" | "police" | "power" | "stadium" | "farm" | "park" | "mine";

export interface BuildDef {
  name: string;
  cat: "city" | "land";
  cost: number;
  weeks: number;
  note: string;
  year: number; // first year it can be built
  any?: boolean; // can go on any county, not just one with a city
  water?: boolean; // needs the county to touch the water
  // what it does when it stands
  jobs?: number;
  housing?: number;
  smoke?: number;
  capacity?: { good: Good; amount: number };
  health?: number; // approval with retirees, in the state
  fun?: number; // approval with everyone, in the state
  policing?: number; // crime, in the state (negative is less)
  research?: number; // counts as this many universities for research
}

export const BUILDS: Record<BuildKind, BuildDef> = {
  suburb: { name: "Suburb", cat: "city", cost: 3, weeks: 6, note: "Housing +", year: 1900, housing: 25 },
  industry: { name: "Industrial zone", cat: "city", cost: 6, weeks: 10, note: "Jobs ++, smoke +", year: 1900, any: true, jobs: 12, smoke: 2, capacity: { good: "machinery", amount: 0.12 } },
  port: { name: "Harbor", cat: "city", cost: 8, weeks: 12, note: "Trade ++, jobs +", year: 1900, any: true, water: true, jobs: 8, smoke: 0.5, capacity: { good: "consumer_goods", amount: 0.06 } },
  rail: { name: "Rail yard", cat: "city", cost: 5, weeks: 8, note: "Supply ++, trade +", year: 1900, any: true, jobs: 4, capacity: { good: "coal", amount: 0.04 } },
  university: { name: "University", cat: "city", cost: 7, weeks: 14, note: "Research ++", year: 1900, jobs: 3, housing: 2, research: 1 },
  military: { name: "Army base", cat: "city", cost: 6, weeks: 10, note: "Training, jobs +", year: 1900, any: true, jobs: 4, housing: 2, capacity: { good: "arms", amount: 0.05 } },
  airfield: { name: "Airfield", cat: "city", cost: 5, weeks: 9, note: "Air range, mail", year: 1920, any: true, jobs: 2 },
  airport: { name: "Jet airport", cat: "city", cost: 20, weeks: 18, note: "Big air travel", year: 1958, any: true, jobs: 8 },
  hospital: { name: "Hospital", cat: "city", cost: 2, weeks: 5, note: "Health ++", year: 1900, jobs: 2, health: 0.5 },
  police: { name: "Police HQ", cat: "city", cost: 1.5, weeks: 4, note: "Crime -", year: 1900, jobs: 1, policing: -0.01 },
  power: { name: "Power plant", cat: "city", cost: 6, weeks: 10, note: "Power ++, smoke +", year: 1900, any: true, jobs: 3, smoke: 1.5, capacity: { good: "coal", amount: 0.08 } },
  stadium: { name: "Stadium", cat: "city", cost: 4, weeks: 8, note: "Happiness ++", year: 1900, jobs: 1, fun: 0.4 },
  farm: { name: "Farmland", cat: "land", cost: 0.5, weeks: 3, note: "Food ++", year: 1900, any: true, jobs: 1, capacity: { good: "food", amount: 0.05 } },
  park: { name: "Park", cat: "land", cost: 1, weeks: 3, note: "Happiness +", year: 1900, any: true, fun: 0.15 },
  mine: { name: "Quarry", cat: "land", cost: 2, weeks: 6, note: "Stone and gravel", year: 1900, any: true, jobs: 2, capacity: { good: "steel", amount: 0.03 } },
};

export const BUILD_KINDS = Object.keys(BUILDS) as BuildKind[];

export const LEVEL_NAMES = ["", "Town", "Small city", "City", "Metropolis", "Megacity"];
// city level from people (thousands): town under 250K, then 250K, 600K, 1.5M, 5M
export const levelOf = (thousands: number) => (thousands >= 5000 ? 5 : thousands >= 1500 ? 4 : thousands >= 600 ? 3 : thousands >= 250 ? 2 : 1);
// 3 slots on open land, 2 more for every city level
export const slotsFor = (level: number) => 3 + level * 2;

export const FOUND_TOWN = { cost: 4, weeks: 12, people: 6 };
// tearing down takes a couple of weeks and costs a quarter of the build
export const RAZE = { weeks: 2, share: 0.25 };
