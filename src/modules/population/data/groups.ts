// the 8 population groups and what each one cares about.
// sensitivities are how many approval points one "unit" of trouble costs them.

import type { GroupId } from "../../policy";

export interface GroupInfo {
  id: GroupId;
  label: string;
  needs: string[];
  base: number; // starting feeling about the 1936 administration
  unemployment: number; // points lost per point of unemployment above 12%
  foodPrice: number; // points lost per 1% food price rise (negative: they like it)
  incomeTax: number;
  corporateTax: number;
  crime: number;
  shortage: number;
  votes: number; // turnout weight
}

export const GROUPS: GroupInfo[] = [
  { id: "industrial_workers", label: "Industrial workers", needs: ["jobs", "union rights", "wages"], base: 10, unemployment: 1.2, foodPrice: 0.3, incomeTax: 0, corporateTax: -0.1, crime: 0.1, shortage: 0.4, votes: 0.9 },
  { id: "farmers", label: "Farmers", needs: ["crop prices", "credit", "power lines"], base: 4, unemployment: 0.3, foodPrice: -0.35, incomeTax: 0.2, corporateTax: 0, crime: 0.1, shortage: 0.2, votes: 1.0 },
  { id: "business_owners", label: "Business owners", needs: ["low taxes", "order", "free markets"], base: -16, unemployment: 0.5, foodPrice: 0.1, incomeTax: 1.2, corporateTax: 0.9, crime: 0.2, shortage: 0.6, votes: 1.2 },
  { id: "middle_class", label: "Middle class", needs: ["safety", "stable prices", "fair taxes"], base: 0, unemployment: 0.8, foodPrice: 0.25, incomeTax: 0.6, corporateTax: 0, crime: 0.35, shortage: 0.4, votes: 1.1 },
  { id: "youth", label: "Students and youth", needs: ["jobs", "freedom", "peace"], base: 5, unemployment: 1.0, foodPrice: 0.1, incomeTax: 0, corporateTax: 0, crime: 0.1, shortage: 0.2, votes: 0.6 },
  { id: "veterans", label: "Veterans and military", needs: ["the bonus", "a strong army", "respect"], base: -2, unemployment: 0.6, foodPrice: 0.15, incomeTax: 0.2, corporateTax: 0, crime: 0.2, shortage: 0.3, votes: 1.1 },
  { id: "retirees", label: "Retirees", needs: ["pensions", "safety", "cheap food"], base: 3, unemployment: 0.3, foodPrice: 0.35, incomeTax: 0.2, corporateTax: 0, crime: 0.35, shortage: 0.3, votes: 1.2 },
  { id: "unemployed", label: "Unemployed", needs: ["work", "relief", "food"], base: 6, unemployment: 1.0, foodPrice: 0.4, incomeTax: 0, corporateTax: 0, crime: 0.1, shortage: 0.3, votes: 0.7 },
];

export const GROUPS_BY_ID = Object.fromEntries(GROUPS.map((g) => [g.id, g])) as Record<GroupId, GroupInfo>;
