// what can be built on a county tile, what it costs and what it does once it stands.
// cost in $ millions, weeks to build. jobs and housing in thousands of people.

import type { Good } from "../economy";

export type BuildKind =
  | "suburb" | "industry" | "port" | "rail" | "university" | "military" | "airfield" | "airport"
  | "hospital" | "police" | "power" | "stadium" | "farm" | "park" | "mine"
  | "bunker" | "coastal_battery" | "steel_mill" | "shipyard" | "research_lab" | "nuclear_center" | "proving_ground";

// the tray's tabs, in order
export type BuildCat = "housing" | "industry" | "transport" | "services" | "military" | "defense" | "land" | "state" | "nation";
export const CATEGORIES: Array<{ id: BuildCat; name: string; note: string }> = [
  { id: "housing", name: "Housing", note: "Homes for a town's people" },
  { id: "industry", name: "Industry", note: "Factories and power" },
  { id: "transport", name: "Transport", note: "Rail, harbors and airports" },
  { id: "services", name: "Services", note: "Health, schools, police and fun" },
  { id: "military", name: "Military", note: "Bases and airfields, no town needed" },
  { id: "defense", name: "Defenses", note: "Forts that hold the ground in a war" },
  { id: "land", name: "Land", note: "Farms and quarries" },
  { id: "state", name: "State", note: "A few per state" },
  { id: "nation", name: "National", note: "One for the whole country" },
];

export interface BuildDef {
  name: string;
  cat: BuildCat;
  cost: number;
  weeks: number;
  note: string;
  year: number; // first year it can be built
  town?: boolean; // needs a town or city in the county first
  water?: boolean; // needs the county to touch the water
  scope?: "state" | "nation"; // uses the state's slots, or one for the whole country, not the county's
  limit?: number; // national buildings: how many the country can have
  // what it does when it stands
  jobs?: number;
  housing?: number;
  smoke?: number;
  capacity?: { good: Good; amount: number };
  health?: number; // approval with retirees, in the state
  fun?: number; // approval with everyone, in the state
  policing?: number; // crime, in the state (negative is less)
  research?: number; // counts as this many universities for research
  fort?: number; // land defense in a war, per fort level
  coastFort?: number; // defense against landings
}

export const BUILDS: Record<BuildKind, BuildDef> = {
  suburb: { name: "Suburb", cat: "housing", cost: 3, weeks: 6, note: "Housing +", year: 1900, town: true, housing: 25 },
  industry: { name: "Industrial zone", cat: "industry", cost: 6, weeks: 10, note: "Jobs ++, smoke +", year: 1900, town: true, jobs: 12, smoke: 2, capacity: { good: "machinery", amount: 0.12 } },
  power: { name: "Power plant", cat: "industry", cost: 6, weeks: 10, note: "Power ++, smoke +", year: 1900, town: true, jobs: 3, smoke: 1.5, capacity: { good: "coal", amount: 0.08 } },
  rail: { name: "Rail yard", cat: "transport", cost: 5, weeks: 8, note: "Supply ++, trade +", year: 1900, town: true, jobs: 4, capacity: { good: "coal", amount: 0.04 } },
  port: { name: "Harbor", cat: "transport", cost: 8, weeks: 12, note: "Trade ++, jobs +", year: 1900, town: true, water: true, jobs: 8, smoke: 0.5, capacity: { good: "consumer_goods", amount: 0.06 } },
  airport: { name: "Jet airport", cat: "transport", cost: 20, weeks: 18, note: "Big air travel", year: 1958, town: true, jobs: 8 },
  university: { name: "University", cat: "services", cost: 7, weeks: 14, note: "Research ++", year: 1900, town: true, jobs: 3, housing: 2, research: 1 },
  hospital: { name: "Hospital", cat: "services", cost: 2, weeks: 5, note: "Health ++", year: 1900, town: true, jobs: 2, health: 0.5 },
  police: { name: "Police HQ", cat: "services", cost: 1.5, weeks: 4, note: "Crime -", year: 1900, town: true, jobs: 1, policing: -0.01 },
  stadium: { name: "Stadium", cat: "services", cost: 4, weeks: 8, note: "Happiness ++", year: 1900, town: true, jobs: 1, fun: 0.4 },
  park: { name: "Park", cat: "services", cost: 1, weeks: 3, note: "Happiness +", year: 1900, town: true, fun: 0.15 },
  military: { name: "Army base", cat: "military", cost: 6, weeks: 10, note: "Training, jobs +", year: 1900, jobs: 4, housing: 2, capacity: { good: "arms", amount: 0.05 } },
  airfield: { name: "Airfield", cat: "military", cost: 5, weeks: 9, note: "Air range, mail", year: 1920, jobs: 2 },
  bunker: { name: "Bunker line", cat: "defense", cost: 4, weeks: 12, note: "Defenders here fight 30% harder", year: 1900, fort: 1 },
  coastal_battery: { name: "Coastal battery", cat: "defense", cost: 6, weeks: 14, note: "Landings here face 50% more", year: 1900, water: true, coastFort: 1 },
  farm: { name: "Farmland", cat: "land", cost: 0.5, weeks: 3, note: "Food ++", year: 1900, jobs: 1, capacity: { good: "food", amount: 0.05 } },
  mine: { name: "Quarry", cat: "land", cost: 2, weeks: 6, note: "Stone and gravel", year: 1900, jobs: 2, capacity: { good: "steel", amount: 0.03 } },
  steel_mill: { name: "Steel mill", cat: "state", scope: "state", cost: 14, weeks: 20, note: "Steel +++, smoke ++", year: 1900, town: true, jobs: 15, smoke: 3, capacity: { good: "steel", amount: 0.2 } },
  shipyard: { name: "Shipyard", cat: "state", scope: "state", cost: 16, weeks: 24, note: "Ships and arms", year: 1900, town: true, water: true, jobs: 12, smoke: 1, capacity: { good: "arms", amount: 0.1 } },
  research_lab: { name: "Research lab", cat: "state", scope: "state", cost: 10, weeks: 18, note: "Research ++, one more research slot", year: 1900, town: true, jobs: 2, research: 2 },
  nuclear_center: { name: "Nuclear research center", cat: "nation", scope: "nation", limit: 1, cost: 60, weeks: 52, note: "Research +++, one more research slot, one in the country", year: 1942, town: true, jobs: 6, research: 6 },
  proving_ground: { name: "Army proving ground", cat: "nation", scope: "nation", limit: 1, cost: 15, weeks: 26, note: "Weapons research, one in the country", year: 1900, jobs: 3, research: 2, capacity: { good: "arms", amount: 0.1 } },
};

export const BUILD_KINDS = Object.keys(BUILDS) as BuildKind[];
// how many state-level buildings a state can hold
export const STATE_SLOTS = 3;

export const LEVEL_NAMES = ["", "Town", "Small city", "City", "Metropolis", "Megacity"];
// city level from people (thousands): town under 250K, then 250K, 600K, 1.5M, 5M
export const levelOf = (thousands: number) => (thousands >= 5000 ? 5 : thousands >= 1500 ? 4 : thousands >= 600 ? 3 : thousands >= 250 ? 2 : 1);
// 3 slots on open land, 2 more for every city level
export const slotsFor = (level: number) => 3 + level * 2;

export const FOUND_TOWN = { cost: 4, weeks: 12, people: 6 };
// tearing down takes a couple of weeks and costs a quarter of the build
export const RAZE = { weeks: 2, share: 0.25 };
