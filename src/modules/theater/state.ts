// the war on the map: who holds which province, and the divisions standing on them

export type DivisionType = "infantry" | "armor" | "artillery";
// how a division on a front behaves (robby asked, like hoi4): hold the line, dig in deep, or push on its own
export type Stance = "hold" | "fortify" | "advance";

export interface Division {
  id: string;
  owner: string; // country id
  name: string;
  type: DivisionType;
  unitId?: string; // our divisions are the war department's units; enemies only live here
  strength: number; // enemies only, 0 to 1 (ours read the unit's strength)
  org: number; // organization: how ready to fight right now, 0 to 1
  entrench: number; // dug in, 0 to 0.5. grows while holding
  province: number;
  path: number[]; // provinces still to go, next first
  progress: number; // 0 to 1 toward path[0]
  landing?: { from: number; to: number; departDay: number; arriveDay: number }; // at sea, on the way to a beach
  amphibious?: boolean; // just came off the boats: weak in the first fight
  stance?: Stance; // ours only. none = plain orders, no front ai
  front?: string; // ours only: the country whose border it mans (the front ai keeps it spread along it)
}

export interface Battle {
  province: number;
  attackers: string[]; // division ids
  defenders: string[];
  startDay: number;
}

export interface TheaterState {
  control: Record<string, string>; // province index -> controller, only where it isn't the owner
  divisions: Division[];
  battles: Battle[];
  spawned: string[]; // enemies whose armies are on the map
  nextId: number;
  log: Array<{ day: number; text: string }>;
  forts?: Record<string, { land: number; coast: number }>; // province -> fort levels, from the county builder
  ceded?: Record<string, string>; // province -> new holder, kept by a peace treaty (outlives the war)
  zones?: Record<string, string>; // province -> who runs it as a military zone: still the owner's, our troops stand and move there freely
}

export function initTheaterState(): TheaterState {
  return { control: {}, divisions: [], battles: [], spawned: [], nextId: 1, log: [] };
}
