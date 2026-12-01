// the pause menu: esc (or the menu button) stops the clock, blurs the game, and puts a column of
// buttons in the middle of the screen. save and load open their own page inside it.

import { useEffect, useRef, useState } from "react";
import { useGameStore } from "./store";
import { SLOTS, exportSave, importSaveFile, listSaves, loadFromSlot, saveToSlot } from "./saves";
import { advisorEnabled, setAdvisorEnabled } from "./Advisor";
import { setUnitAnimEnabled, unitAnimEnabled } from "../modules/theater/ui";
import { clockApi } from "../modules/clock";

type Page = "main" | "save" | "load" | "settings" | "quit";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function PauseMenu() {
  const game = useGameStore((s) => s.game)!;
  const close = () => useGameStore.getState().setOpenPanel(null);
  const [page, setPage] = useState<Page>("main");
  const [, bump] = useState(0);
  const wasPaused = useRef(useGameStore.getState().paused);
  // the clock stops while the menu is up, and goes back to how it was after
  useEffect(() => {
    const store = useGameStore.getState();
    wasPaused.current = store.paused;
    store.setPaused(true);
    return () => { if (useGameStore.getState().game) useGameStore.getState().setPaused(wasPaused.current); };
  }, []);
  const store = useGameStore.getState();
  const date = clockApi.getDate(game);
  const saves = listSaves();
  const back = <button className="pm-back" onClick={() => setPage("main")}>Back</button>;
  return (
    <div className="pausemenu" role="dialog" aria-label="Paused" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="pm-sheet steel">
        <div className="pm-head">
          <b>Paused</b>
          <span>{MONTHS[date.month - 1]} {date.day}, {date.year}</span>
        </div>
        {page === "main" && (
          <div className="pm-buttons">
            <button autoFocus onClick={close}>Resume<small>Esc</small></button>
            <button onClick={() => setPage("save")}>Save game</button>
            <button onClick={() => setPage("load")}>Load game</button>
            <button onClick={() => setPage("settings")}>Settings</button>
            <button className="pm-quit" onClick={() => setPage("quit")}>Quit to main menu</button>
          </div>
        )}
        {(page === "save" || page === "load") && (
          <div className="pm-page">
            <h3>{page === "save" ? "Save game" : "Load game"}</h3>
            <div className="pm-slots">
              {SLOTS.filter((slot) => page === "load" || slot !== "autosave").map((slot) => {
                const existing = saves.find((s) => s.slot === slot);
                if (page === "load" && !existing) return null;
                return (
                  <button key={slot} className="pm-slot" disabled={page === "load" && !existing}
                    onClick={() => {
                      if (page === "save") { saveToSlot(game, slot); bump((n) => n + 1); store.showToast(`Saved to slot ${slot}`); }
                      else { store.loadGame(loadFromSlot(slot)); store.showToast(slot === "autosave" ? "Loaded the autosave" : `Loaded slot ${slot}`); }
                    }}>
                    <b>{slot === "autosave" ? "Autosave" : `Slot ${slot}`}</b>
                    <span>{existing ? existing.label : "Empty"}</span>
                    <em>{page === "save" ? (existing ? "Overwrite" : "Save here") : "Load"}</em>
                  </button>
                );
              })}
              {page === "load" && !saves.length && <p className="pm-note">No saves yet.</p>}
            </div>
            <div className="pm-row">
              {page === "save" ? <button onClick={() => exportSave(game)}>Export to a file</button> : (
                <>
                  <button onClick={() => document.getElementById("pm-import")?.click()}>Import a file</button>
                  <input id="pm-import" type="file" accept=".json,application/json" hidden onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try { store.loadGame(await importSaveFile(file)); store.showToast("Save imported"); } catch (err) { store.showToast((err as Error).message); }
                  }} />
                </>
              )}
              {back}
            </div>
          </div>
        )}
        {page === "settings" && (
          <div className="pm-page">
            <h3>Settings</h3>
            <label className="pm-check">
              <input type="checkbox" defaultChecked={advisorEnabled()} onChange={(e) => { setAdvisorEnabled(e.target.checked); bump((n) => n + 1); }} />
              <span><b>Chief of staff tips</b><small>Advice slips about what needs your attention</small></span>
            </label>
            <label className="pm-check">
              <input type="checkbox" defaultChecked={unitAnimEnabled()} onChange={(e) => { setUnitAnimEnabled(e.target.checked); bump((n) => n + 1); }} />
              <span><b>Unit animations</b><small>Troops march, fight and fall on the map. Off shows them standing still</small></span>
            </label>
            <p className="pm-note">Seed {game.meta.seed}, day {game.meta.day}. The game autosaves on the first of every month.</p>
            <div className="pm-row">{back}</div>
          </div>
        )}
        {page === "quit" && (
          <div className="pm-page">
            <h3>Quit to the main menu?</h3>
            <p className="pm-note">Anything since your last save is lost. The autosave is from the first of this month.</p>
            <div className="pm-row">
              <button className="pm-quit" onClick={() => store.quitToMenu()}>Quit</button>
              <button onClick={() => { saveToSlot(game, "1"); store.quitToMenu(); }}>Save to slot 1 and quit</button>
              {back}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
