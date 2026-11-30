// main menu: pick a start, set a leader name and difficulty, or load a save

import { useState } from "react";
import { scenarios } from "../scenarios";
import { useGameStore } from "./store";
import { listSaves, loadFromSlot, importSaveFile } from "./saves";
import { setupCustomGame, type Difficulty } from "./customGame";

export function MainMenu() {
  const startGame = useGameStore((s) => s.startGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const [scenarioId, setScenarioId] = useState("1936");
  const [leaderName, setLeaderName] = useState("Franklin D. Roosevelt");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [mode, setMode] = useState<"historical" | "dynamic">("historical");
  const [seed, setSeed] = useState(() => String(Math.floor(Math.random() * 1e9)));
  const [error, setError] = useState<string | null>(null);
  const saves = listSaves();

  const begin = () => {
    startGame(scenarioId, Number(seed) || 1, (game) => setupCustomGame(game, { leaderName, difficulty, mode }));
  };

  return (
    <div className="menu">
      <div className="menu-inner steel">
        <h1>Mandate</h1>
        <div className="sub">Run the country. Inside and out.</div>

        <div className="starts">
          {scenarios.map((s) => (
            <div
              key={s.id}
              className={`start ${s.id === scenarioId ? "on" : ""} ${s.playable ? "" : "off"}`}
              onClick={() => s.playable && setScenarioId(s.id)}
            >
              <div className="year">{s.id}</div>
              <div className="name">{s.name}</div>
              <div className="small muted" style={{ marginTop: 6 }}>{s.playable ? s.blurb : "Coming soon"}</div>
            </div>
          ))}
        </div>

        <div className="options">
          <label>
            Leader name
            <input value={leaderName} onChange={(e) => setLeaderName(e.target.value)} />
          </label>
          <label>
            Difficulty
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
              <option value="easy">Easy</option>
              <option value="normal">Normal</option>
              <option value="hard">Hard</option>
            </select>
          </label>
          <label>
            History
            <select value={mode} onChange={(e) => setMode(e.target.value as "historical" | "dynamic")}>
              <option value="historical">Historical</option>
              <option value="dynamic">Dynamic</option>
            </select>
          </label>
          <label>
            Seed
            <input value={seed} onChange={(e) => setSeed(e.target.value.replace(/\D/g, ""))} />
          </label>
        </div>

        <div className="row" style={{ gap: 10 }}>
          <button className="primary" onClick={begin} style={{ padding: "8px 24px", fontSize: 16 }}>
            Take office
          </button>
          <label style={{ flexDirection: "row", alignItems: "center" }}>
            <button className="ghost" onClick={() => document.getElementById("import-save")?.click()}>Import save</button>
            <input
              id="import-save"
              type="file"
              accept=".json,application/json"
              style={{ display: "none" }}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  loadGame(await importSaveFile(file));
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            />
          </label>
        </div>
        {error && <div className="bad" style={{ marginTop: 8 }}>{error}</div>}

        {saves.length > 0 && (
          <>
            <h3>Saved games</h3>
            {saves.map((save) => (
              <div key={save.slot} className="card row between">
                <div>
                  <div className="title">{save.label}</div>
                  <div className="small muted">{save.slot === "autosave" ? "Autosave" : `Slot ${save.slot}`}</div>
                </div>
                <button
                  onClick={() => {
                    try {
                      loadGame(loadFromSlot(save.slot));
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }}
                >
                  Load
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
