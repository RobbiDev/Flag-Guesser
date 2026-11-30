// the steel instrument bar: the flag (nation view), cabinet, congress and court, the headline
// numbers with trend arrows, the date and the speed

import { useRef } from "react";
import { clockApi } from "../../modules/clock";
import { executiveApi } from "../../modules/executive";
import { useGameStore } from "../store";
import { Icon, UsFlag } from "../kit";
import { panels, topStats } from "../registry";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function TopBar() {
  const game = useGameStore((s) => s.game)!;
  const paused = useGameStore((s) => s.paused);
  const speed = useGameStore((s) => s.speed);
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const setPaused = useGameStore((s) => s.setPaused);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const date = clockApi.getDate(game);
  const president = executiveApi.getPresident(game);

  // trend arrows compare with the value a week ago (ui only, never saved)
  const history = useRef<{ day: number; values: Record<string, number>; prev: Record<string, number> }>({ day: -99, values: {}, prev: {} });
  const stats = topStats(game);
  const h = history.current;
  if (game.meta.day >= h.day + 7 || game.meta.day < h.day) {
    h.prev = game.meta.day < h.day ? {} : h.values;
    h.values = Object.fromEntries(stats.map((s) => [s.id, s.num]));
    h.day = game.meta.day;
  }

  const gov = panels.filter((p) => p.slot === "top" && (p.available?.(game) ?? true));
  return (
    <header id="top" className="steel">
      <button className="nation" aria-expanded={openPanel === "nation"} title="Open the nation view" onClick={() => setOpenPanel(openPanel === "nation" ? null : "nation")}>
        <UsFlag />
        <span>
          <b>UNITED STATES</b>
          <small>{president ? `${shortName(president.name)}, President` : "The President"}</small>
        </span>
      </button>
      <nav className="govbar" aria-label="Government">
        {gov.map((p) => {
          const badge = p.badge?.(game) ?? 0;
          return (
            <button key={p.id} aria-pressed={openPanel === p.id} title={p.name} onClick={() => setOpenPanel(openPanel === p.id ? null : p.id)}>
              <Icon name={p.icon} />
              <span>{p.name}</span>
              {badge > 0 && <span className="badge">{badge}</span>}
            </button>
          );
        })}
      </nav>
      <div className="stats">
        {stats.map((s) => {
          const before = h.prev[s.id];
          const delta = before === undefined ? 0 : s.num - before;
          const shown = Math.abs(delta) >= Math.max(0.05, Math.abs(before ?? 0) * 0.002);
          const good = s.higherIsBetter ? delta > 0 : delta < 0;
          return (
            <div key={s.id} className="stat" title={s.title} style={s.panel ? { cursor: "pointer" } : undefined} onClick={() => s.panel && setOpenPanel(openPanel === s.panel ? null : s.panel)}>
              <span>{s.label}</span>
              <b>{s.value}{shown && <i className={good ? "up" : "down"}>{delta > 0 ? "▲" : "▼"}</i>}</b>
            </div>
          );
        })}
      </div>
      <div className="clock">
        <div className="date">{date.day} {MONTHS[date.month - 1]} {date.year}</div>
        <div className="speed" aria-label="Game speed">
          <button aria-pressed={paused} title="Pause (space)" onClick={() => setPaused(!paused)}>II</button>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} aria-pressed={!paused && speed === n} title={`Speed ${n}`} onClick={() => { setSpeed(n); setPaused(false); }}>{n}</button>
          ))}
          <button aria-pressed={openPanel === "game"} title="Save, load and quit" onClick={() => setOpenPanel(openPanel === "game" ? null : "game")} style={{ display: "grid", placeItems: "center" }}>
            <Icon name="menu" size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}

// "Franklin D. Roosevelt" reads as "F. D. Roosevelt" in the bar
function shortName(name: string) {
  const parts = name.split(" ");
  if (parts.length < 2) return name;
  return [...parts.slice(0, -1).map((p) => (p.endsWith(".") ? p : `${p[0]}.`)), parts[parts.length - 1]].join(" ");
}
