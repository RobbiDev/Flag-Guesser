// save, load, export, import, quit

import { useState } from "react";
import { useGameStore } from "./store";
import { SLOTS, exportSave, importSaveFile, listSaves, loadFromSlot, saveToSlot } from "./saves";
import { advisorEnabled, setAdvisorEnabled } from "./Advisor";

export function GamePanel() {
  const game = useGameStore((s) => s.game)!;
  const loadGame = useGameStore((s) => s.loadGame);
  const quitToMenu = useGameStore((s) => s.quitToMenu);
  const showToast = useGameStore((s) => s.showToast);
  const [, setVersion] = useState(0);
  const saves = listSaves();

  return (
    <div>
      <h3>Save</h3>
      {SLOTS.filter((slot) => slot !== "autosave").map((slot) => {
        const existing = saves.find((s) => s.slot === slot);
        return (
          <div key={slot} className="card row between">
            <div>
              <div className="title">Slot {slot}</div>
              <div className="small muted">{existing ? existing.label : "Empty"}</div>
            </div>
            <div className="row">
              <button
                onClick={() => {
                  saveToSlot(game, slot);
                  setVersion((v) => v + 1);
                  showToast(`Saved to slot ${slot}`);
                }}
              >
                Save
              </button>
              <button
                disabled={!existing}
                onClick={() => {
                  loadGame(loadFromSlot(slot));
                  showToast(`Loaded slot ${slot}`);
                }}
              >
                Load
              </button>
            </div>
          </div>
        );
      })}
      {saves.some((s) => s.slot === "autosave") && (
        <div className="card row between">
          <div>
            <div className="title">Autosave</div>
            <div className="small muted">{saves.find((s) => s.slot === "autosave")?.label}</div>
          </div>
          <button onClick={() => loadGame(loadFromSlot("autosave"))}>Load</button>
        </div>
      )}

      <h3>Files</h3>
      <div className="row">
        <button onClick={() => exportSave(game)}>Export .json</button>
        <button onClick={() => document.getElementById("import-save-ingame")?.click()}>Import .json</button>
        <input
          id="import-save-ingame"
          type="file"
          accept=".json,application/json"
          style={{ display: "none" }}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              loadGame(await importSaveFile(file));
              showToast("Save imported");
            } catch (err) {
              showToast((err as Error).message);
            }
          }}
        />
      </div>

      <h3>Settings</h3>
      <label className="row small" style={{ cursor: "pointer" }}>
        <input type="checkbox" defaultChecked={advisorEnabled()} onChange={(e) => { setAdvisorEnabled(e.target.checked); setVersion((v) => v + 1); }} />
        Chief of staff tips
      </label>

      <h3>Session</h3>
      <div className="small muted" style={{ marginBottom: 8 }}>
        Seed {game.meta.seed}. Day {game.meta.day}.
      </div>
      <button className="danger" onClick={quitToMenu}>Quit to main menu</button>
    </div>
  );
}
