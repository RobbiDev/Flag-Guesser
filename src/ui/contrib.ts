// how a module plugs into the ui. each module's ui/ folder exports some of these, and
// src/ui/registry.ts lists them. the shell only lays them out; it never reads a module's state itself.

import type { ComponentType } from "react";
import type { GameState, Order } from "../core";
import type { County, Country, MapIcon } from "../render/ProvinceMap";
import type { IconName } from "./kit";
import type { ArtIcon } from "./art";
import type { PlaceKind } from "./store";

// an overview panel: on the top bar (government) or the right rail (everything else)
export interface PanelDef {
  id: string;
  slot: "top" | "rail";
  name: string;
  icon: IconName;
  lede: (game: GameState) => string;
  component: ComponentType;
  badge?: (game: GameState) => number;
  available?: (game: GameState) => boolean; // false hides it (module off)
  size?: "full"; // a big screen over the whole map instead of the drawer
}

// what a field card shows: a stamp, a subtitle line, meters and actions
export interface CardMeter {
  label: string;
  value: number; // 0 to 1, how full the bar is
  text: string;
}
export interface CardAction {
  id: string;
  label: string;
  hint: string;
  disabled?: boolean;
  order?: Order; // sent when clicked
  orderText?: string; // the "Order issued" slip
  ui?: "file" | "enter_city" | "panel" | "state"; // instead of an order: open the file, build here, a panel, or the state (panel = its id)
  panel?: string;
}
export interface CardHeader {
  title: string;
  leader?: string; // a person to show with a portrait (a country's leader)
  sub: string;
  stamp: string;
  stampTone: "red" | "blue" | "black";
}
export interface CardSource {
  kind: PlaceKind;
  header?: (game: GameState, id: string) => CardHeader | null;
  meters?: (game: GameState, id: string) => CardMeter[];
  actions?: (game: GameState, id: string) => CardAction[];
  body?: ComponentType<{ id: string }>; // anything else the inspector should show (a list, a grid)
}

// a warning icon under the panel strip, hoi style: shows while when() is true, says what's wrong on
// hover, and opens the right place on click (a panel id, or a file)
export interface AlertDef {
  id: string;
  icon: IconName;
  art?: ArtIcon; // the painted icon on its tile, when it isn't the icon's own
  tone: "bad" | "warn" | "good"; // bad is a red tile (a problem); warn and good are green (something to do now)
  when: (game: GameState) => boolean;
  title: (game: GameState) => string;
  text: (game: GameState) => string;
  panel?: string; // the panel to open
  file?: (game: GameState) => { kind: "event"; id: string } | null;
}

// one tab of a state, city or foreign file (the folder at the bottom)
export interface FileTab {
  kind: PlaceKind;
  id: string;
  label: string;
  component: ComponentType<{ id: string }>;
  available?: (game: GameState, id: string) => boolean;
}

// a map mode, owned by the module whose data it shows
export interface LegendSpec {
  bar?: { scale: (t: number) => string; lo: string; hi: string };
  swatches?: Array<[string, string]>; // [name, color]
  note?: string;
  groupPicker?: boolean;
}
export interface MapModeContext {
  game: GameState;
  group: string; // the group picked for the Support mode
}
export interface MapModeDef {
  terrain?: boolean; // paint the land under north america and show the colors see-through
  variantOf?: string; // another way to color that mode's map: it shares its lens button, with a switch in the lens head
  key: string; // 1 to 0, Q, W, E
  id: string;
  name: string;
  short: string;
  icon: IconName; // the lens button
  world?: boolean;
  showCities?: boolean;
  // a color per state (counties inherit it with a little wobble) or per county
  state?: (ctx: MapModeContext, stateId: string) => string;
  county?: (ctx: MapModeContext, county: County, stateId: string) => string;
  country: (ctx: MapModeContext, region: Country, controller: string) => string;
  legend: (ctx: MapModeContext) => LegendSpec;
  icons?: (ctx: MapModeContext) => MapIcon[];
  // the line under the name in the hover tip
  describeState?: (ctx: MapModeContext, stateId: string) => string;
  describeCounty?: (ctx: MapModeContext, county: County) => string;
  describeCountry?: (ctx: MapModeContext, countryId: string) => string;
}

// a number on the top bar. the detail is only worked out while you hover it
export interface StatReason {
  label: string;
  text: string; // "+2.4 a month", "-$1.2B a year"
  good: boolean | null; // null for neutral facts
  weight?: number; // 0 to 1, how big a bar to draw
}
export interface StatDetail {
  about: string; // what the number means in the sim, one or two sentences
  history?: number[];
  reasonsTitle?: string;
  reasons: StatReason[];
  foot?: string;
}
export interface TopStat {
  id: string;
  label: string;
  icon: IconName;
  hint: string; // what it is, in a few words (the hover card's subtitle)
  value: string;
  num: number; // for the trend arrow
  higherIsBetter: boolean;
  delta?: (change: number) => string; // how to print the change since last week
  panel?: string;
  detail?: (game: GameState) => StatDetail;
}
