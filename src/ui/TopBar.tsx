// date, speed and the headline numbers

import { formatDate } from "../core";
import { clockApi } from "../modules/clock";
import { useGameStore } from "./store";
import { topBarStats } from "./metrics";

export function TopBar() {
  const game = useGameStore((s) => s.game)!;
  const paused = useGameStore((s) => s.paused);
  const speed = useGameStore((s) => s.speed);
  const togglePause = useGameStore((s) => s.togglePause);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const openPanel = useGameStore((s) => s.openPanel);
  const stats = topBarStats(game);

  return (
    <div className="topbar">
      <div className="brand">MANDATE</div>
      <div className="stat date">
        <span className="label">{clockApi.getMode(game) === "historical" ? "Historical" : "Dynamic"}</span>
        <span className="value">{formatDate(clockApi.getDate(game))}</span>
      </div>
      <div className="speed">
        <button className={paused ? "on" : ""} onClick={togglePause} title="Pause (space)">
          {paused ? "II" : ">"}
        </button>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} className={!paused && speed === n ? "on" : ""} onClick={() => { setSpeed(n); if (paused) togglePause(); }} title={`Speed ${n}`}>
            {n}
          </button>
        ))}
      </div>
      {stats.map((stat) => (
        <div
          key={stat.id}
          className={`stat ${stat.panel ? "clickable" : ""}`}
          onClick={() => stat.panel && setOpenPanel(openPanel === stat.panel ? null : stat.panel)}
        >
          <span className="label">{stat.label}</span>
          <span className={`value ${stat.tone ?? ""}`}>{stat.value}</span>
        </div>
      ))}
      <div className="spacer" />
      <div className="menu-buttons">
        <button className={openPanel === "game" ? "primary" : ""} onClick={() => setOpenPanel(openPanel === "game" ? null : "game")}>
          Menu
        </button>
      </div>
    </div>
  );
}
