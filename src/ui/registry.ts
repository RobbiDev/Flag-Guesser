// every way a module shows up in the ui, in one list per kind. the modules write these in their
// own ui/ folders; the shell lays them out. adding a panel, a card action, a file tab or a map mode
// never touches the shell or the renderer.

import type { GameState } from "../core";
import type { CardSource, FileTab, MapModeDef, PanelDef, TopStat } from "./contrib";
import { isActive } from "../core";
import { CabinetPanel, executiveCard, executiveStats } from "../modules/executive/ui";
import { CongressPanel, StateDelegationSection, congressBadge } from "../modules/congress/ui";
import { CourtPanel, courtBadge, courtLede } from "../modules/courts/ui";
import { PeoplePanel, peopleFileTabs, populationCard, populationStats, supportMode } from "../modules/population/ui";
import { LawsPanel } from "../modules/policy/ui";
import { EconomyPanel, economyCard, economyFileTabs, economyStats, jobsMode } from "../modules/economy/ui";
import { ProjectsPanel } from "../modules/projects/ui";
import { TechPanel } from "../modules/tech/ui";
import { WorldPanel, alliancesMode, countryCard, countryFileTabs, diplomacyBadge, diplomacyMode, diplomacyStats, embassyRowCard } from "../modules/diplomacy/ui";
import { MilitaryPanel, armyMode } from "../modules/military/ui";
import { IntelPanel, intelCard, intelFileTabs, intelMode } from "../modules/intel/ui";
import { ControlPanel, crimeMode, policeCard, policeFileTabs } from "../modules/police/ui";
import { ElectionsPanel, electionFileTabs, electionsCard, votesMode, daysToElection } from "../modules/elections/ui";
import { EventLogPanel, eventsBadge } from "../modules/events/ui";
import { governorFileTabs, stateCardLocal } from "../modules/localgov/ui";
import { territoryCard, territoryFileTabs, politicalMode, statesMode, terrainMode } from "../modules/territory/ui";
import { unrestCard, unrestMode } from "../modules/unrest/ui";
import { cityCard, cityFileTabs, citiesMode } from "../modules/cities/ui";
import { provinceCard } from "../modules/tiles/ui";
import { electionsApi } from "../modules/elections";
import { congressApi } from "../modules/congress";
import { diplomacyApi } from "../modules/diplomacy";
import { militaryApi } from "../modules/military";

const on = (id: string) => (game: GameState) => isActive(game, id);

export const panels: PanelDef[] = [
  // the government buttons on the top bar (they open on the left)
  { id: "cabinet", slot: "top", name: "Cabinet", icon: "cabinet", component: CabinetPanel, available: on("executive"),
    lede: () => "Your secretaries run the departments. Loyal ones carry out orders, ambitious ones plot." },
  { id: "congress", slot: "top", name: "Congress", icon: "congress", component: CongressPanel, available: on("congress"), badge: congressBadge,
    lede: (game) => `The ${congressApi.getCongressNumber(game)}th Congress. Your party holds both chambers, but not every member of it is yours.` },
  { id: "court", slot: "top", name: "Court", icon: "court", component: CourtPanel, available: on("courts"), badge: courtBadge, lede: courtLede },
  // the icon rail (they open beside it)
  { id: "people", slot: "rail", name: "The people", icon: "people", component: PeoplePanel, available: on("population"),
    lede: () => "Eight groups decide whether you keep your job. Each one wants different things." },
  { id: "laws", slot: "rail", size: "full", name: "Laws", icon: "laws", component: LawsPanel, available: on("policy"),
    lede: () => "The laws in force. Changing one sends a bill to Congress, unless an executive order will do." },
  { id: "budget", slot: "rail", size: "full", name: "Budget", icon: "budget", component: EconomyPanel, available: on("economy"),
    lede: () => "Where the money comes from and where it goes, per year." },
  { id: "works", slot: "rail", name: "Public works", icon: "works", component: ProjectsPanel, available: on("projects"),
    lede: () => "Big projects take years, need Congress to fund them, and put people to work." },
  { id: "research", slot: "rail", name: "Research", icon: "research", component: TechPanel, available: on("tech"),
    lede: () => "Each slot works on one technology. Click a slot to pick one." },
  { id: "world", slot: "rail", size: "full", name: "Diplomacy", icon: "world", component: WorldPanel, available: on("diplomacy"), badge: diplomacyBadge,
    lede: (game) => { const a = diplomacyApi.getAllianceOf(game, "USA"); return `${a ? (a.leader === "USA" ? `You lead ${a.name}.` : `We are in ${a.name}.`) : "We stand alone."} World tension is ${Math.round(diplomacyApi.getTension(game))}.`; } },
  { id: "military", slot: "rail", size: "full", name: "Military", icon: "military", component: MilitaryPanel, available: on("military"),
    lede: (game) => (diplomacyApi.getWarsOf(game, "USA").length ? "We are at war. Every division counts." : `A peacetime force of ${Math.round(militaryApi.getMenUnderArms(game) / 1000)}K men under arms.`) },
  { id: "intel", slot: "rail", name: "Intelligence", icon: "intel", component: IntelPanel, available: on("intel"),
    lede: () => "The Bureau and military intelligence. Small, underfunded, and eager." },
  { id: "control", slot: "rail", name: "Police and control", icon: "control", component: ControlPanel, available: on("police"),
    lede: () => "Police, curfews and the tools a government uses when things get out of hand." },
  { id: "vote", slot: "rail", size: "full", name: "Elections", icon: "vote", component: ElectionsPanel, available: on("elections"),
    lede: (game) => { const d = daysToElection(game); const n = electionsApi.getNextElection(game); return n && d !== null ? `The next election is in ${Math.max(0, d)} days, and how each state leans today.` : "The next election and how each state leans today."; } },
  { id: "events", slot: "rail", size: "full", name: "Event log", icon: "events", component: EventLogPanel, available: on("events"), badge: eventsBadge,
    lede: () => "Everything that has happened, newest first." },
];

// field cards: the first header wins, meters and actions add up in this order (6 actions show)
// (buttons that open a file always go last)
export const cardSources: CardSource[] = [
  executiveCard, stateCardLocal, territoryCard, populationCard, economyCard, unrestCard, policeCard, electionsCard,
  countryCard, intelCard,
  cityCard, provinceCard, embassyRowCard,
];

export const fileTabs: FileTab[] = [
  ...territoryFileTabs.slice(0, 1), ...economyFileTabs, ...peopleFileTabs,
  { kind: "state", id: "delegation", label: "Congress", component: StateDelegationSection },
  ...electionFileTabs, ...governorFileTabs, ...policeFileTabs, ...cityFileTabs, ...territoryFileTabs.slice(1),
  ...countryFileTabs, ...intelFileTabs,
];

export const mapModes: MapModeDef[] = [
  politicalMode, alliancesMode, statesMode, citiesMode, unrestMode, supportMode, jobsMode, armyMode, crimeMode, votesMode, diplomacyMode, intelMode, terrainMode,
];

export function topStats(game: GameState): TopStat[] {
  return [...economyStats(game).slice(0, 1), ...executiveStats(game), ...populationStats(game), ...economyStats(game).slice(1), ...diplomacyStats(game)];
}

// alerts under the panel strip, most urgent first
import { techAlerts } from "../modules/tech/ui";
import { populationAlerts } from "../modules/population/ui";
import { economyAlerts } from "../modules/economy/ui";
import { congressAlerts } from "../modules/congress/ui";
import { eventAlerts } from "../modules/events/ui";
import { militaryAlerts } from "../modules/military/ui";
import { unrestAlerts } from "../modules/unrest/ui";
import { projectAlerts } from "../modules/projects/ui";
import type { AlertDef } from "./contrib";
export const alerts: AlertDef[] = [
  ...militaryAlerts, ...unrestAlerts, ...eventAlerts, ...congressAlerts, ...economyAlerts, ...populationAlerts, ...techAlerts, ...projectAlerts,
];
