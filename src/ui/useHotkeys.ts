// space pauses, 1 to 5 set the speed, escape closes things

import { useEffect } from "react";
import { useGameStore } from "./store";

export function useHotkeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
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
      } else if (/^Digit[1-5]$/.test(event.code)) {
        store.setSpeed(Number(event.code.slice(5)));
      } else if (event.code === "Escape") {
        if (store.openPanel) store.setOpenPanel(null);
        else store.select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
