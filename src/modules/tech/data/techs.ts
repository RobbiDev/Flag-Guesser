// the interwar tech tree: about 30 techs in four branches.
// cost is in research points. effects are requests sent when it's done.

export type Branch = "industry" | "military" | "society" | "information";

export type TechEffect =
  | { kind: "growth"; value: number }
  | { kind: "capacity"; good: string; value: number }
  | { kind: "approval"; group?: string; value: number }
  | { kind: "bonus"; key: string; value: number } // read by other modules through techApi.getBonus
  | { kind: "unlock"; key: string }; // unit types, laws, projects

export interface Tech {
  id: string;
  name: string;
  branch: Branch;
  cost: number;
  requires: string[];
  year: number; // roughly when it showed up for real; earlier costs more
  description: string;
  effects: TechEffect[];
}

const T = (id: string, name: string, branch: Branch, cost: number, year: number, requires: string[], description: string, effects: TechEffect[]): Tech => ({ id, name, branch, cost, year, requires, description, effects });

export const TECHS: Tech[] = [
  // industry
  T("machine_tools", "Precision Machine Tools", "industry", 60, 1936, [], "Better lathes, better everything.", [{ kind: "capacity", good: "machinery", value: 0.08 }]),
  T("assembly_line", "Modern Assembly Lines", "industry", 80, 1937, ["machine_tools"], "Ford's ideas, everywhere.", [{ kind: "capacity", good: "consumer_goods", value: 0.08 }, { kind: "growth", value: 0.002 }]),
  T("oil_cracking", "Catalytic Cracking", "industry", 70, 1937, [], "More gasoline from every barrel.", [{ kind: "capacity", good: "oil", value: 0.1 }]),
  T("hydroelectric", "Big Hydroelectric", "industry", 90, 1936, [], "Turbines the size of houses.", [{ kind: "unlock", key: "dam" }, { kind: "growth", value: 0.001 }]),
  T("aluminum", "Aluminum Smelting", "industry", 90, 1938, ["hydroelectric"], "Light metal for airplanes.", [{ kind: "capacity", good: "rare_minerals", value: 0.1 }, { kind: "bonus", key: "air_production", value: 0.1 }]),
  T("plastics", "Plastics", "industry", 100, 1938, ["oil_cracking"], "Bakelite, nylon, and things nobody has thought of.", [{ kind: "capacity", good: "chemicals", value: 0.12 }]),
  T("synthetic_rubber", "Synthetic Rubber", "industry", 140, 1940, ["plastics"], "Tires without Malaya.", [{ kind: "capacity", good: "rubber", value: 0.8 }]),
  T("synthetic_fuel", "Synthetic Fuel", "industry", 120, 1940, ["oil_cracking"], "Gasoline from coal.", [{ kind: "capacity", good: "oil", value: 0.06 }, { kind: "capacity", good: "coal", value: 0.04 }]),
  T("mass_production", "Mass Production", "industry", 150, 1940, ["assembly_line"], "Arsenal of democracy.", [{ kind: "capacity", good: "arms", value: 0.25 }, { kind: "growth", value: 0.002 }]),
  T("power_grid", "Interconnected Power Grid", "industry", 110, 1939, ["hydroelectric"], "One big grid instead of a hundred small ones.", [{ kind: "growth", value: 0.0015 }]),
  // military
  T("carrier_doctrine", "Carrier Aviation", "military", 80, 1934, [], "Fleets built around flight decks.", [{ kind: "unlock", key: "carriers" }]),
  T("monoplane_fighters", "Monoplane Fighters", "military", 70, 1936, [], "Closed cockpits, retracting wheels.", [{ kind: "bonus", key: "air_attack", value: 0.15 }]),
  T("heavy_bombers", "Heavy Bombers", "military", 110, 1938, ["monoplane_fighters"], "Four engines and a long reach.", [{ kind: "bonus", key: "bomber_attack", value: 0.2 }]),
  T("medium_tanks", "Medium Tanks", "military", 90, 1938, [], "Real armor and a real gun.", [{ kind: "bonus", key: "armor_attack", value: 0.2 }]),
  T("combined_arms", "Combined Arms", "military", 120, 1940, ["medium_tanks"], "Tanks, guns, planes and infantry as one.", [{ kind: "bonus", key: "land_attack", value: 0.12 }]),
  T("radar", "Radar", "military", 130, 1939, [], "Seeing planes before they see you.", [{ kind: "bonus", key: "air_defense", value: 0.2 }, { kind: "bonus", key: "naval", value: 0.1 }]),
  T("sonar", "Sonar", "military", 80, 1938, [], "Hunting submarines by sound.", [{ kind: "bonus", key: "naval", value: 0.1 }]),
  T("amphibious", "Amphibious Landings", "military", 110, 1940, [], "Getting an army onto a beach.", [{ kind: "bonus", key: "landing", value: 0.15 }]),
  T("jet_engine", "Jet Engines", "military", 220, 1944, ["monoplane_fighters", "aluminum"], "Flight without propellers.", [{ kind: "bonus", key: "air_attack", value: 0.3 }]),
  T("atomic_research", "Atomic Research", "military", 300, 1942, ["power_grid"], "Splitting the atom. Nobody knows where it leads.", [{ kind: "bonus", key: "atomic", value: 1 }]),
  // society
  T("hybrid_corn", "Hybrid Corn", "society", 60, 1936, [], "Bigger harvests from the same field.", [{ kind: "capacity", good: "food", value: 0.08 }, { kind: "approval", group: "farmers", value: 2 }]),
  T("public_health", "Public Health Campaigns", "society", 70, 1936, [], "Clean water, vaccines, fewer sick days.", [{ kind: "approval", group: "retirees", value: 2 }, { kind: "growth", value: 0.001 }]),
  T("penicillin", "Penicillin", "society", 160, 1941, ["public_health"], "The miracle mold.", [{ kind: "approval", value: 2 }, { kind: "bonus", key: "casualty_recovery", value: 0.3 }]),
  T("mass_education", "Mass High School", "society", 90, 1937, [], "Everyone finishes school.", [{ kind: "approval", group: "youth", value: 2 }, { kind: "bonus", key: "research", value: 0.15 }]),
  T("civil_aviation", "Civil Aviation", "society", 80, 1936, [], "Airliners coast to coast.", [{ kind: "growth", value: 0.0008 }, { kind: "unlock", key: "airfield" }]),
  // information
  T("network_radio", "Network Radio", "information", 50, 1936, [], "A fireside chat in every living room.", [{ kind: "bonus", key: "capital", value: 1 }]),
  T("cryptanalysis", "Machine Cryptanalysis", "information", 120, 1939, [], "Reading other people's mail.", [{ kind: "bonus", key: "intel", value: 0.15 }]),
  T("propaganda_film", "Newsreels and Film", "information", 70, 1937, ["network_radio"], "Every movie house is a classroom.", [{ kind: "approval", value: 1 }, { kind: "bonus", key: "influence", value: 1 }]),
  T("television", "Television", "information", 160, 1941, ["network_radio"], "Radio with pictures.", [{ kind: "growth", value: 0.001 }, { kind: "bonus", key: "capital", value: 1 }]),
  T("punch_card", "Punch Card Computing", "information", 110, 1938, [], "Machines that count for you.", [{ kind: "growth", value: 0.001 }, { kind: "bonus", key: "research", value: 0.1 }]),
];

export const TECHS_BY_ID: Record<string, Tech> = Object.fromEntries(TECHS.map((t) => [t.id, t]));
