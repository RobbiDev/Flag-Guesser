// ui state only (zustand). the game itself lives in the sim; this holds the latest snapshot, the speed,
// what's open (a panel, a field card, a file, the news), the map mode and the dispatch slips.

import { create } from "zustand";
import { applyOrders, newGame, step, type GameState, type Order } from "../core";
import { registry } from "../modules/registry";
import { buildScenario } from "../scenarios";

export type PlaceKind = "state" | "country" | "city" | "county" | "embassies"; // county: a province of the map (old counties merged)

// the place open in the left drawer (what you clicked), and which of its tabs shows
export interface FieldCard {
  kind: PlaceKind;
  id: string;
  lon: number;
  lat: number;
  tab?: string; // a file tab id; none is the overview
}

// an event card, or a place's file (a place's file opens as a tab of its drawer)
export type FileRef = { kind: "event"; id: string } | { kind: PlaceKind; id: string; tab?: string };

export interface Slip {
  id: number;
  title: string;
  text: string;
  stamp: string; // Report, Order, Urgent
  kind: "" | "order";
  day: number;
  expires?: number; // ms timestamp, for order slips
}

// days per second at each speed
export const SPEED_DAYS_PER_SECOND = [0, 1, 3, 7, 15, 40];

interface GameStore {
  game: GameState | null;
  paused: boolean;
  speed: number; // 1 to 5
  queuedOrders: Order[];
  openPanel: string | null; // a panel id, "nation", "game", "dev" or "siege:<id>"
  card: FieldCard | null;
  file: FileRef | null;
  newsOpen: boolean;
  mapMode: string;
  mapGroup: string; // which group the Support map mode shows
  slips: Slip[];
  dismissed: string[]; // keys of slips the player already read (ui only)
  toast: string | null;
  flyRequest: { lon: number; lat: number; zoom: number; n: number } | null;

  startGame: (scenarioId: string, seed: number, setup?: (game: GameState) => GameState) => void;
  loadGame: (game: GameState) => void;
  quitToMenu: () => void;
  dispatch: (order: Order) => void;
  // send an order and drop an "Order issued" slip on the stack
  order: (order: Order, text: string) => void;
  advanceDays: (days: number) => void;
  setPaused: (paused: boolean) => void;
  togglePause: () => void;
  setSpeed: (speed: number) => void;
  setOpenPanel: (panel: string | null) => void;
  showCard: (card: FieldCard | null) => void;
  openFile: (file: FileRef | null) => void;
  setNews: (open: boolean) => void;
  setMapMode: (mode: string) => void;
  setMapGroup: (group: string) => void;
  addSlip: (slip: Omit<Slip, "id" | "day">) => void;
  dismiss: (key: string) => void;
  showToast: (text: string) => void;
  flyTo: (lon: number, lat: number, zoom: number) => void;
}

let slipId = 1;

export const useGameStore = create<GameStore>((set, get) => ({
  game: null,
  paused: true,
  speed: 1,
  queuedOrders: [],
  openPanel: null,
  card: null,
  file: null,
  newsOpen: false,
  mapMode: "political",
  mapGroup: "industrial_workers",
  slips: [],
  dismissed: [],
  toast: null,
  flyRequest: null,

  startGame: (scenarioId, seed, setup) => {
    let game = newGame(registry, buildScenario(scenarioId), seed);
    if (setup) game = setup(game);
    set({ game, paused: true, queuedOrders: [], openPanel: null, card: null, file: null, slips: [], dismissed: [], newsOpen: false });
  },
  loadGame: (game) => set({ game, paused: true, queuedOrders: [], card: null, file: null, slips: [], newsOpen: false }),
  quitToMenu: () => set({ game: null, paused: true, queuedOrders: [], openPanel: null, card: null, file: null, slips: [] }),

  // paused: apply right away so the player sees the result. running: wait for the next day.
  dispatch: (order) => {
    const { game, paused } = get();
    if (!game) return;
    if (paused) set({ game: applyOrders(game, registry, [order]) });
    else set({ queuedOrders: [...get().queuedOrders, order] });
  },
  order: (order, text) => {
    get().dispatch(order);
    get().addSlip({ title: "Order issued", text, stamp: "Order", kind: "order", expires: Date.now() + 4500 });
  },

  advanceDays: (days) => {
    let { game } = get();
    if (!game) return;
    let orders = get().queuedOrders;
    for (let i = 0; i < days; i++) {
      game = step(game, registry, orders);
      orders = [];
      // an event that needs the player pauses the game (see autoPause in the events module)
      if (shouldAutoPause(game)) {
        set({ game, queuedOrders: [], paused: true });
        return;
      }
    }
    set({ game, queuedOrders: [] });
  },

  setPaused: (paused) => set({ paused }),
  togglePause: () => set({ paused: !get().paused }),
  setSpeed: (speed) => set({ speed: Math.max(1, Math.min(5, speed)) }),
  // only one window is open at a time (a panel, the inspector, a file or the news): opening one
  // closes the others, so they never pile up on top of each other. closing one leaves the rest alone
  setOpenPanel: (openPanel) => set(openPanel ? { openPanel, card: null, file: null, newsOpen: false } : { openPanel }),
  showCard: (card) => set(card ? { card, openPanel: null, file: null, newsOpen: false } : { card }),
  openFile: (file) => {
    if (file && file.kind !== "event") {
      // places have no folder of their own any more: their file is a tab of the left drawer
      const prev = get().card;
      const here = prev && prev.kind === file.kind && prev.id === file.id ? prev : null;
      const tab = "tab" in file ? file.tab : undefined;
      set({ card: { kind: file.kind, id: file.id, lon: here?.lon ?? 0, lat: here?.lat ?? 0, tab: tab ?? "__file" }, file: null, openPanel: null, newsOpen: false });
      return;
    }
    set(file ? { file, card: null, openPanel: null, newsOpen: false } : { file });
  },
  setNews: (open) => set(open ? { newsOpen: true, paused: true, card: null, openPanel: null, file: null } : { newsOpen: false }),
  setMapMode: (mapMode) => set({ mapMode }),
  setMapGroup: (mapGroup) => set({ mapGroup }),
  addSlip: (slip) => {
    const day = get().game?.meta.day ?? 0;
    set({ slips: [{ ...slip, id: slipId++, day }, ...get().slips].slice(0, 8) });
  },
  dismiss: (key) => set({ dismissed: [...get().dismissed, key] }),
  showToast: (toast) => {
    set({ toast });
    setTimeout(() => {
      if (get().toast === toast) set({ toast: null });
    }, 2600);
  },
  flyTo: (lon, lat, zoom) => set({ flyRequest: { lon, lat, zoom, n: (get().flyRequest?.n ?? 0) + 1 } }),
}));

// modules can ask the ui to stop the clock by setting a flag in their slice.
// we look for any slice with a truthy "pauseRequested" day equal to today.
function shouldAutoPause(game: GameState): boolean {
  for (const slice of Object.values(game.modules)) {
    const request = (slice as { pauseRequestedDay?: number } | undefined)?.pauseRequestedDay;
    if (request === game.meta.day) return true;
  }
  return false;
}
