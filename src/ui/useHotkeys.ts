// keys: space pauses, 1 to 0 and Q W E pick the map mode (or a choice while an event is open),
// - and = zoom, I shows the province id map, ` opens the developer menu, esc closes things

import { useEffect } from "react";
import { useGameStore } from "./store";
import { mapModes } from "./registry";
import { mapHandle } from "./shell/MapStage";
import { eventChoiceOrders } from "../modules/events/ui";

export function useHotkeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const store = useGameStore.getState();
      if (!store.game) return;
      if (event.code === "Backquote") {
        event.preventDefault();
        store.setOpenPanel(store.openPanel === "dev" ? null : "dev");
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        store.togglePause();
        return;
      }
      if (event.code === "Escape") {
        if (store.newsOpen) store.setNews(false);
        else if (store.file) store.openFile(null);
        else if (store.card) store.showCard(null);
        else if (store.openPanel) store.setOpenPanel(null);
        else store.setOpenPanel("game"); // nothing open: the game menu, like most strategy games
        return;
      }
      // while an event is open, number keys pick its choices (enter acknowledges a one-button event)
      if (store.file?.kind === "event" && (/^[1-9]$/.test(event.key) || (event.key === "Enter" && target?.tagName !== "BUTTON"))) {
        const orders = eventChoiceOrders(store.game, store.file.id);
        const order = event.key === "Enter" ? (orders.length === 1 ? orders[0] : undefined) : orders[Number(event.key) - 1];
        if (order) {
          store.dispatch(order);
          event.preventDefault();
        }
        return;
      }
      const mode = mapModes.find((m) => m.key === event.key.toUpperCase());
      if (mode) { store.setMapMode(mode.id); return; }
      const map = mapHandle.map;
      if (!map) return;
      if (event.key === "-" || event.key === "_") map.zoomAtCursor(1 / 1.4);
      if (event.key === "=" || event.key === "+") map.zoomAtCursor(1.4);
      if (event.key === "i" || event.key === "I") { map.showIds = !map.showIds; map.schedule(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
