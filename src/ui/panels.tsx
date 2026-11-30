// which panels exist. each module's panels live in its own ui/ folder and get
// listed here. the left rail shows everything with a label.

import type { ComponentType } from "react";
import { GamePanel } from "./GamePanel";
import { EconomyPanel, StateEconomySection } from "../modules/economy/ui";
import { LawsPanel } from "../modules/policy/ui";
import { PeoplePanel, StatePeopleSection } from "../modules/population/ui";
import { RedrawSection, StateOverviewSection } from "../modules/territory/ui";
import { ControlPanel } from "./ControlPanel";
import { StatePoliceSection } from "../modules/police/ui";
import { GovernorSection } from "../modules/localgov/ui";
import { CabinetPanel } from "../modules/executive/ui";
import { CongressPanel, StateDelegationSection } from "../modules/congress/ui";
import { CourtPanel } from "../modules/courts/ui";
import { ElectionsPanel, StateElectionSection } from "../modules/elections/ui";
import { EventLogPanel } from "../modules/events/ui";
import { CountrySection, WorldPanel } from "../modules/diplomacy/ui";
import { MilitaryPanel } from "../modules/military/ui";
import { CountryIntelSection, IntelPanel } from "../modules/intel/ui";
import { CitySection, FoundCityForm } from "../modules/cities/ui";
import { ProjectsPanel } from "../modules/projects/ui";
import { TechPanel } from "../modules/tech/ui";
import { StateCitiesSection } from "./StateCities";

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
  { id: "cabinet", label: "Cabinet", title: "The White House", component: CabinetPanel },
  { id: "congress", label: "Congress", title: "Congress", component: CongressPanel, wide: true },
  { id: "court", label: "Court", title: "The Supreme Court", component: CourtPanel },
  { id: "elections", label: "Vote", title: "Elections", component: ElectionsPanel },
  { id: "world", label: "World", title: "The world", component: WorldPanel },
  { id: "military", label: "Military", title: "The War Department", component: MilitaryPanel, wide: true },
  { id: "intel", label: "Intel", title: "Intelligence", component: IntelPanel },
  { id: "projects", label: "Works", title: "Big projects", component: ProjectsPanel },
  { id: "tech", label: "Research", title: "Research", component: TechPanel },
  { id: "control", label: "Control", title: "Police, power and control", component: ControlPanel },
  { id: "economy", label: "Budget", title: "Economy and budget", component: EconomyPanel },
  { id: "laws", label: "Laws", title: "Laws", component: LawsPanel },
  { id: "people", label: "People", title: "The people", component: PeoplePanel },
  { id: "events", label: "Events", title: "What happened", component: EventLogPanel },
];

// sections shown in the right dock when a us state is selected
export const stateSections: SelectionSection[] = [
  { id: "overview", title: "Overview", component: StateOverviewSection },
  { id: "economy", title: "Economy", component: StateEconomySection },
  { id: "people", title: "People", component: StatePeopleSection },
  { id: "delegation", title: "In Congress", component: StateDelegationSection },
  { id: "election", title: "Next election", component: StateElectionSection },
  { id: "governor", title: "Governor", component: GovernorSection },
  { id: "police", title: "State police", component: StatePoliceSection },
  { id: "cities", title: "Cities", component: StateCitiesSection },
  { id: "found", title: "Found a town", component: FoundCityForm },
  { id: "redraw", title: "Redraw the map", component: RedrawSection },
];

// sections shown when a foreign country is selected
export const countrySections: SelectionSection[] = [
  { id: "country", title: "Country", component: CountrySection },
  { id: "intel", title: "Intelligence", component: CountryIntelSection },
];

// sections shown when a city is selected
export const citySections: SelectionSection[] = [{ id: "city", title: "City", component: CitySection }];
