// the ten executive departments of 1936 and the priorities you can give them.
// each priority's effects get scaled by how efficient the department is.

import type { GroupId } from "../../policy";

export type PriorityEffect =
  | { kind: "approval"; group?: GroupId; value: number }
  | { kind: "crime"; value: number }
  | { kind: "unemployment"; value: number }
  | { kind: "growth"; value: number }
  | { kind: "capacity"; good: string; value: number }
  | { kind: "bonus"; key: string; value: number }; // read by other modules (influence, intel, readiness...)

export interface Priority {
  id: string;
  label: string;
  effects: PriorityEffect[];
}

export interface DepartmentInfo {
  id: string;
  name: string;
  title: string; // "Secretary of State"
  budgetLine: string;
  priorities: Priority[];
}

export const DEPARTMENTS: DepartmentInfo[] = [
  { id: "state", name: "State Department", title: "Secretary of State", budgetLine: "dept_state", priorities: [
    { id: "trade_deals", label: "Reciprocal trade deals", effects: [{ kind: "bonus", key: "trade_deals", value: 0.2 }, { kind: "approval", group: "farmers", value: 1 }] },
    { id: "good_neighbor", label: "Good Neighbor policy", effects: [{ kind: "bonus", key: "influence", value: 1.5 }] },
    { id: "watch_europe", label: "Watch Europe closely", effects: [{ kind: "bonus", key: "intel_europe", value: 0.15 }] },
    { id: "refugees", label: "Help refugees", effects: [{ kind: "bonus", key: "world_opinion", value: 4 }, { kind: "approval", group: "industrial_workers", value: -1 }] },
  ] },
  { id: "treasury", name: "Treasury", title: "Secretary of the Treasury", budgetLine: "dept_treasury", priorities: [
    { id: "balance_budget", label: "Balance the budget", effects: [{ kind: "approval", group: "business_owners", value: 2 }, { kind: "unemployment", value: 0.003 }] },
    { id: "tax_collection", label: "Chase tax dodgers", effects: [{ kind: "bonus", key: "revenue", value: 0.03 }, { kind: "approval", group: "business_owners", value: -2 }] },
    { id: "secret_service", label: "Strengthen the Secret Service", effects: [{ kind: "bonus", key: "security", value: 0.2 }] },
    { id: "stabilize_dollar", label: "Stabilize the dollar", effects: [{ kind: "growth", value: 0.002 }] },
  ] },
  { id: "war", name: "War Department", title: "Secretary of War", budgetLine: "dept_war", priorities: [
    { id: "modernize", label: "Modernize the army", effects: [{ kind: "bonus", key: "army_quality", value: 0.15 }] },
    { id: "army_engineers", label: "Army engineers on public works", effects: [{ kind: "unemployment", value: -0.002 }, { kind: "bonus", key: "projects", value: 0.1 }] },
    { id: "readiness", label: "Readiness drills", effects: [{ kind: "bonus", key: "readiness", value: 0.15 }] },
    { id: "air_corps", label: "Build up the Air Corps", effects: [{ kind: "bonus", key: "air_quality", value: 0.15 }] },
  ] },
  { id: "navy", name: "Navy Department", title: "Secretary of the Navy", budgetLine: "dept_navy", priorities: [
    { id: "shipbuilding", label: "Shipbuilding", effects: [{ kind: "bonus", key: "naval_production", value: 0.15 }, { kind: "unemployment", value: -0.001 }] },
    { id: "pacific_fleet", label: "Strengthen the Pacific Fleet", effects: [{ kind: "bonus", key: "pacific", value: 0.2 }] },
    { id: "naval_aviation", label: "Naval aviation", effects: [{ kind: "bonus", key: "carriers", value: 0.15 }] },
  ] },
  { id: "justice", name: "Justice Department", title: "Attorney General", budgetLine: "dept_justice", priorities: [
    { id: "organized_crime", label: "Crack down on organized crime", effects: [{ kind: "crime", value: -0.03 }, { kind: "approval", group: "middle_class", value: 1 }] },
    { id: "antitrust", label: "Antitrust cases", effects: [{ kind: "approval", group: "business_owners", value: -3 }, { kind: "approval", group: "middle_class", value: 1 }, { kind: "growth", value: 0.001 }] },
    { id: "civil_rights", label: "Civil liberties unit", effects: [{ kind: "approval", group: "youth", value: 2 }, { kind: "approval", group: "industrial_workers", value: 1 }] },
    { id: "counterintel", label: "Hunt foreign agents", effects: [{ kind: "bonus", key: "counterintel", value: 0.2 }] },
  ] },
  { id: "post_office", name: "Post Office", title: "Postmaster General", budgetLine: "dept_post_office", priorities: [
    { id: "patronage", label: "Patronage jobs for loyalists", effects: [{ kind: "bonus", key: "capital", value: 1.5 }, { kind: "approval", group: "middle_class", value: -1 }] },
    { id: "airmail", label: "Airmail routes", effects: [{ kind: "growth", value: 0.001 }] },
    { id: "rural_delivery", label: "Rural free delivery", effects: [{ kind: "approval", group: "farmers", value: 2 }] },
  ] },
  { id: "interior", name: "Interior", title: "Secretary of the Interior", budgetLine: "dept_interior", priorities: [
    { id: "pwa", label: "Run the PWA tight", effects: [{ kind: "bonus", key: "projects", value: 0.15 }] },
    { id: "parks", label: "National parks", effects: [{ kind: "approval", group: "middle_class", value: 1 }, { kind: "approval", group: "youth", value: 1 }] },
    { id: "oil_conservation", label: "Oil conservation", effects: [{ kind: "capacity", good: "oil", value: -0.03 }, { kind: "growth", value: 0.001 }] },
    { id: "native_affairs", label: "Indian New Deal", effects: [{ kind: "bonus", key: "world_opinion", value: 1 }] },
  ] },
  { id: "agriculture", name: "Agriculture", title: "Secretary of Agriculture", budgetLine: "dept_agriculture", priorities: [
    { id: "dust_bowl", label: "Fight the Dust Bowl", effects: [{ kind: "approval", group: "farmers", value: 3 }, { kind: "bonus", key: "dust_resilience", value: 0.3 }] },
    { id: "crop_prices", label: "Prop up crop prices", effects: [{ kind: "approval", group: "farmers", value: 2 }, { kind: "approval", group: "industrial_workers", value: -1 }] },
    { id: "food_supply", label: "Cheap food for cities", effects: [{ kind: "capacity", good: "food", value: 0.04 }, { kind: "approval", group: "farmers", value: -2 }] },
  ] },
  { id: "commerce", name: "Commerce", title: "Secretary of Commerce", budgetLine: "dept_commerce", priorities: [
    { id: "business_confidence", label: "Win back business", effects: [{ kind: "approval", group: "business_owners", value: 3 }, { kind: "growth", value: 0.002 }] },
    { id: "exports", label: "Push exports", effects: [{ kind: "bonus", key: "exports", value: 0.15 }] },
    { id: "aviation", label: "Civil aviation", effects: [{ kind: "growth", value: 0.001 }, { kind: "capacity", good: "machinery", value: 0.02 }] },
  ] },
  { id: "labor", name: "Labor", title: "Secretary of Labor", budgetLine: "dept_labor", priorities: [
    { id: "mediate_strikes", label: "Mediate strikes", effects: [{ kind: "bonus", key: "strike_mediation", value: 0.3 }, { kind: "approval", group: "industrial_workers", value: 1 }] },
    { id: "job_placement", label: "Employment service", effects: [{ kind: "unemployment", value: -0.003 }] },
    { id: "workplace_safety", label: "Workplace safety", effects: [{ kind: "approval", group: "industrial_workers", value: 2 }, { kind: "approval", group: "business_owners", value: -1 }] },
  ] },
];

export const DEPARTMENTS_BY_ID = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d]));
