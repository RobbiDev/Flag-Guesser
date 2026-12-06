// the peace conference's picks (ui only, never saved), and opening and closing it. its own file so
// the war layer and the conference drawer can both read it

import { create } from "zustand";
import { theaterApi } from "../index";
import { diplomacyApi } from "../../diplomacy";
import type { Demand } from "../../military";
import { mapHandle } from "../../../ui/shell/MapStage";
import { WORLD_W } from "../../../render/geo";
import { useGameStore } from "../../../ui/store";
import type { GameState } from "../../../core";

export type Rest = "return" | "puppet" | "annex";
export const TERMS: Demand[] = ["reparations", "resources", "bases", "access", "demilitarize"];

// what a click on their map does: take the province, make it a military zone, or give it back
export type Tool = "take" | "zone" | "leave";
export interface PeaceUi {
  warId: string | null;
  tool: Tool;
  take: number[];
  zones: number[];
  rest: Rest;
  terms: Demand[];
  set: (patch: Partial<PeaceUi>) => void;
}
export const usePeaceUi = create<PeaceUi>((set) => ({ warId: null, tool: "take", take: [], zones: [], rest: "return", terms: [], set: (patch) => set(patch) }));

// open the conference for a war: stop the clock, clear the left side, and look at their country
export function openPeaceConference(warId: string) {
  const st = useGameStore.getState(), game = st.game;
  if (!game) return;
  const war = diplomacyApi.getWarsOf(game, "USA").find((w) => w.id === warId);
  if (!war) return;
  usePeaceUi.getState().set({ warId, tool: "take", take: [], zones: [], rest: "return", terms: [] });
  st.setPaused(true);
  // the political overlay: whose land is whose is what this is about (back to the old one after)
  if (st.mapMode !== "political") { modeBefore = st.mapMode; st.setMapMode("political"); }
  st.setOpenPanel(null);
  st.showCard(null);
  onOpen.forEach((f) => f());
  const enemy = enemyOf(war);
  const c = diplomacyApi.getCountry(game, enemy);
  // in the open part of the screen, right of the panel (about 440px wide). again a moment later, in
  // case the map was still setting its camera (a save just loaded)
  const fly = () => {
    const map = mapHandle.map;
    if (!c || !map) return;
    const k = 3.2, degPerPx = 360 / (WORLD_W * k);
    map.flyTo(c.centroid[0] - 220 * degPerPx, c.centroid[1], k);
  };
  fly();
  setTimeout(fly, 900);
  mapHandle.map?.schedule();
}
// things to do when the conference takes the map (the war layer lets go of its selection)
export const onOpen = new Set<() => void>();
let modeBefore: string | null = null;
export const closePeaceConference = () => {
  usePeaceUi.getState().set({ warId: null, take: [], zones: [] });
  const st = useGameStore.getState();
  if (modeBefore && st.mapMode === "political") st.setMapMode(modeBefore);
  modeBefore = null;
  mapHandle.map?.schedule();
};
// what clicking a province does with the tool in hand
export function applyTool(p: number) {
  const ui = usePeaceUi.getState();
  const take = ui.take.filter((q) => q !== p), zones = ui.zones.filter((q) => q !== p);
  if (ui.tool === "take") ui.set({ take: ui.take.includes(p) ? take : [...take, p], zones });
  else if (ui.tool === "zone") ui.set({ zones: ui.zones.includes(p) ? zones : [...zones, p], take });
  else ui.set({ take, zones });
  mapHandle.map?.schedule();
}

const enemyOf = (war: { attackers: string[]; target: string }) => (war.attackers.includes("USA") ? war.target : war.attackers[0]);

export function current(game: GameState) {
  const ui = usePeaceUi.getState();
  if (!ui.warId) return null;
  const war = diplomacyApi.getWarsOf(game, "USA").find((w) => w.id === ui.warId);
  if (!war) return null;
  const demands: Demand[] = [...ui.terms, ...(ui.rest === "puppet" ? ["puppet" as const] : ui.rest === "annex" ? ["annex" as const] : [])];
  const deal = theaterApi.peaceDeal(game, { warId: war.id, take: ui.take, zones: ui.zones, demands });
  return deal ? { war, enemy: enemyOf(war), demands, deal, ui } : null;
}

// what the map should show as already ours while the conference is open: the provinces being
// taken, and the whole country when it's being annexed
export function peacePreview(game: GameState): { take: number[]; all: string | null } | null {
  const now = current(game);
  if (!now) return null;
  return now.ui.rest === "annex" ? { take: [], all: now.enemy } : { take: now.deal.take, all: null };
}
