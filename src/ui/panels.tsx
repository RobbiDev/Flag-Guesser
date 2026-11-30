// which panels exist. each module's panels live in its own ui/ folder and get
// listed here. the left rail shows everything with a label.

import type { ComponentType } from "react";
import { GamePanel } from "./GamePanel";
import { EconomyPanel, StateEconomySection } from "../modules/economy/ui";
import { LawsPanel } from "../modules/policy/ui";
import { PeoplePanel, StatePeopleSection } from "../modules/population/ui";
import { StateOverviewSection } from "../modules/territory/ui";

export interface PanelDef {
  id: string;
  label: string; // short, shows on the rail
  title: string;
  component: ComponentType;
  wide?: boolean;
  hidden?: boolean; // reachable but not on the rail (e.g. the game menu)
}

export interface SelectionSection {
  id: string;
  title: string;
  component: ComponentType<{ id: string }>;
}

export const panels: PanelDef[] = [
  { id: "game", label: "Menu", title: "Game", component: GamePanel, hidden: true },
  { id: "economy", label: "Budget", title: "Economy and budget", component: EconomyPanel },
  { id: "laws", label: "Laws", title: "Laws", component: LawsPanel },
  { id: "people", label: "People", title: "The people", component: PeoplePanel },
];

// sections shown in the right dock when a us state is selected
export const stateSections: SelectionSection[] = [
  { id: "overview", title: "Overview", component: StateOverviewSection },
  { id: "economy", title: "Economy", component: StateEconomySection },
  { id: "people", title: "People", component: StatePeopleSection },
];

// sections shown when a foreign country is selected
export const countrySections: SelectionSection[] = [];

// sections shown when a city is selected
export const citySections: SelectionSection[] = [];
