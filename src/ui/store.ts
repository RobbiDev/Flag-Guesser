// ui state only (zustand). the game itself lives in the sim; this just holds
// the latest snapshot, the speed, what's selected and which panel is open.

import { create } from "zustand";
import { applyOrders, newGame, step, type GameState, type Order } from "../core";
import { registry } from "../modules/registry";
import { buildScenario } from "../scenarios";

export type Selection = { kind: "state"; id: string } | { kind: "country"; id: string } | { kind: "city"; id: string } | null;

// days per second at each speed
export const SPEED_DAYS_PER_SECOND = [0, 1, 3, 7, 15, 40];

interface GameStore {
  game: GameState | null;
  paused: boolean;
  speed: number; // 1 to 5
  queuedOrders: Order[];
  selection: Selection;
  openPanel: string | null;
  hover: { kind: "state" | "country"; id: string; name: string } | null;
  toast: string | null;

  startGame: (scenarioId: string, seed: number, setup?: (game: GameState) => GameState) => void;
  loadGame: (game: GameState) => void;
  quitToMenu: () => void;
  dispatch: (order: Order) => void;
  advanceDays: (days: number) => void;
  setPaused: (paused: boolean) => void;
  togglePause: () => void;
  setSpeed: (speed: number) => void;
  select: (selection: Selection) => void;
  setOpenPanel: (panel: string | null) => void;
  setHover: (hover: GameStore["hover"]) => void;
  showToast: (text: string) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  game: null,
  paused: true,
  speed: 2,
  queuedOrders: [],
  selection: null,
  openPanel: null,
  hover: null,
  toast: null,

  startGame: (scenarioId, seed, setup) => {
    let game = newGame(registry, buildScenario(scenarioId), seed);
    if (setup) game = setup(game);
    set({ game, paused: true, queuedOrders: [], selection: null, openPanel: null });
  },
  loadGame: (game) => set({ game, paused: true, queuedOrders: [], selection: null }),
  quitToMenu: () => set({ game: null, paused: true, queuedOrders: [], selection: null, openPanel: null }),

  // paused: apply right away so the player sees the result. running: wait for the next day.
  dispatch: (order) => {
    const { game, paused } = get();
    if (!game) return;
    if (paused) set({ game: applyOrders(game, registry, [order]) });
    else set({ queuedOrders: [...get().queuedOrders, order] });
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
  select: (selection) => set({ selection }),
  setOpenPanel: (openPanel) => set({ openPanel }),
  setHover: (hover) => set({ hover }),
  showToast: (toast) => {
    set({ toast });
    setTimeout(() => {
      if (get().toast === toast) set({ toast: null });
    }, 2600);
  },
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
