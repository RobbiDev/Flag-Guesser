// the in-game layout: map fills the screen, panels dock on the sides

import { useEffect } from "react";
import { useGameStore } from "./store";
import { useGameLoop } from "./useGameLoop";
import { useHotkeys } from "./useHotkeys";
import { TopBar } from "./TopBar";
import { MapView } from "./MapView";
import { panels } from "./panels";
import { SelectionPanel } from "./SelectionPanel";
import { overlays } from "./overlays";
import { saveToSlot } from "./saves";
import { clockApi } from "../modules/clock";

export function GameScreen() {
  useGameLoop();
  useHotkeys();
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const paused = useGameStore((s) => s.paused);
  const toast = useGameStore((s) => s.toast);
  const hover = useGameStore((s) => s.hover);
  const selection = useGameStore((s) => s.selection);
  const panel = panels.find((p) => p.id === openPanel);
  const Panel = panel?.component;

  // autosave on the first of every month
  const month = useGameStore((s) => (s.game ? clockApi.getDate(s.game).month : 0));
  useEffect(() => {
    const game = useGameStore.getState().game;
    if (game && game.meta.day > 0) {
      try {
        saveToSlot(game, "autosave");
      } catch {
        // storage full or blocked, not worth bothering the player
      }
    }
  }, [month]);

  return (
    <div className="app">
      <MapView />
      <TopBar />
      <div className="rail">
        {panels.filter((p) => !p.hidden).map((p) => (
          <button key={p.id} className={openPanel === p.id ? "on" : ""} onClick={() => setOpenPanel(openPanel === p.id ? null : p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      {panel && Panel && (
        <div className="dock-left" style={panel.wide ? { width: 640 } : undefined}>
          <div className="dock-head">
            <h2>{panel.title}</h2>
            <button className="ghost small" onClick={() => setOpenPanel(null)}>Close</button>
          </div>
          <div className="dock-body">
            <Panel />
          </div>
        </div>
      )}
      {selection && <SelectionPanel />}
      {paused && <div className="pause-banner">PAUSED</div>}
      {hover && <div className="hover-tip">{hover.name}</div>}
      {overlays.map((Overlay, i) => <Overlay key={i} />)}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
