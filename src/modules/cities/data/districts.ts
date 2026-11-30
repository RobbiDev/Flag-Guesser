// what each kind of district does. capacities are in thousands.

export type DistrictKind = "empty" | "residential" | "industrial" | "commercial" | "port" | "government" | "university" | "military";
export type Service = "hospitals" | "schools" | "police" | "transit" | "fire";

export const DISTRICTS: Record<DistrictKind, { label: string; housing: number; jobs: number; pollution: number; color: number; cost: number }> = {
  empty: { label: "Open land", housing: 0, jobs: 0, pollution: 0, color: 0x1b2119, cost: 0 },
  residential: { label: "Residential", housing: 30, jobs: 1, pollution: 0, color: 0x5b7a4a, cost: 3 },
  industrial: { label: "Industrial", housing: 0, jobs: 14, pollution: 2, color: 0x8a6a3a, cost: 6 },
  commercial: { label: "Commercial", housing: 4, jobs: 11, pollution: 0.3, color: 0x3d6f9f, cost: 5 },
  port: { label: "Port", housing: 0, jobs: 9, pollution: 1, color: 0x2f5d8a, cost: 8 },
  government: { label: "Government", housing: 0, jobs: 6, pollution: 0, color: 0x9a8a5a, cost: 4 },
  university: { label: "University", housing: 3, jobs: 4, pollution: 0, color: 0x7a4f8a, cost: 6 },
  military: { label: "Military", housing: 2, jobs: 5, pollution: 0.2, color: 0x4f5a3a, cost: 5 },
};

export const SERVICES: Record<Service, { label: string; per: number }> = {
  hospitals: { label: "Hospitals", per: 250 },
  schools: { label: "Schools", per: 200 },
  police: { label: "Police", per: 220 },
  transit: { label: "Transit", per: 300 },
  fire: { label: "Fire stations", per: 300 },
};

export const GRID_WIDTH = 10;
export const MAX_ROWS = 10;
