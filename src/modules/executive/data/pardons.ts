// people who ask the president for a pardon. {state} is filled with a real state name.

import type { GroupId } from "../../policy";

export interface PardonTemplate {
  id: string;
  who: string;
  crime: string;
  pleaFrom: string;
  // approval change per group if pardoned
  effects: Partial<Record<GroupId, number>>;
  scandalRisk: number; // chance it blows up in the press
}

export const PARDON_TEMPLATES: PardonTemplate[] = [
  { id: "union_organizer", who: "a union organizer from {state}", crime: "inciting a riot at a mill gate", pleaFrom: "the labor federation",
    effects: { industrial_workers: 3, business_owners: -3 }, scandalRisk: 0.1 },
  { id: "bootlegger", who: "an old bootlegger from {state}", crime: "running liquor in 1931", pleaFrom: "a big-city mayor who owes you",
    effects: { middle_class: -2, industrial_workers: 1 }, scandalRisk: 0.35 },
  { id: "bonus_marcher", who: "a Bonus Army veteran", crime: "assaulting a policeman in 1932", pleaFrom: "the American Legion",
    effects: { veterans: 5, middle_class: -1 }, scandalRisk: 0.1 },
  { id: "banker", who: "a {state} banker", crime: "fraud when his bank failed in 1931", pleaFrom: "a generous party donor",
    effects: { unemployed: -5, middle_class: -4, business_owners: 3 }, scandalRisk: 0.5 },
  { id: "conscientious", who: "a war resister", crime: "refusing the 1918 draft", pleaFrom: "a group of ministers",
    effects: { youth: 3, veterans: -4 }, scandalRisk: 0.15 },
  { id: "farmer", who: "a {state} farmer", crime: "threatening a judge at a foreclosure sale", pleaFrom: "the Farmers' Holiday Association",
    effects: { farmers: 5, business_owners: -2 }, scandalRisk: 0.15 },
];
