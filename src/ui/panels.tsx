// which panels exist. each module's panels live in its own ui/ folder and get
// listed here. the left rail shows everything with a label.

import type { ComponentType } from "react";
import { GamePanel } from "./GamePanel";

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
];

// sections shown in the right dock when a us state is selected
export const stateSections: SelectionSection[] = [];

// sections shown when a foreign country is selected
export const countrySections: SelectionSection[] = [];

// sections shown when a city is selected
export const citySections: SelectionSection[] = [];
