// the steel instrument bar: the flag (nation view), cabinet, congress and court, the headline
// numbers, the date and the speed. hover a number to see what it means and what's moving it.

import { useRef, useState } from "react";
import { clockApi } from "../../modules/clock";
import { executiveApi } from "../../modules/executive";
import { useGameStore } from "../store";
import { Icon, UsFlag } from "../kit";
import { panels, topStats } from "../registry";
import type { TopStat } from "../contrib";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function TopBar() {
  const game = useGameStore((s) => s.game)!;
  const paused = useGameStore((s) => s.paused);
  const speed = useGameStore((s) => s.speed);
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const setPaused = useGameStore((s) => s.setPaused);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const [hover, setHover] = useState<string | null>(null);
  const date = clockApi.getDate(game);
  const president = executiveApi.getPresident(game);
  const stats = topStats(game);

  // trends compare with a week ago, from samples the bar keeps (ui only, never saved)
  const samples = useRef(new Map<number, Record<string, number>>());
  const day = game.meta.day;
  if ([...samples.current.keys()].some((d) => d > day)) samples.current.clear(); // a load went back in time
  if (!samples.current.has(day)) samples.current.set(day, Object.fromEntries(stats.map((s) => [s.id, s.num])));
  for (const d of samples.current.keys()) if (d < day - 30) samples.current.delete(d);
  // the newest sample at least a week old, or the oldest one we have
  const days = [...samples.current.keys()];
  const old = days.filter((d) => d <= day - 7);
  const baseDay = old.length ? Math.max(...old) : Math.min(...days);
  const base = samples.current.get(baseDay) ?? {};

  const gov = panels.filter((p) => p.slot === "top" && (p.available?.(game) ?? true));
  return (
    <header id="top" className="steel">
      <button className="nation" aria-expanded={openPanel === "nation"} title="Open the nation view" onClick={() => setOpenPanel(openPanel === "nation" ? null : "nation")}>
        <UsFlag />
        <span>
          <b>UNITED STATES</b>
          <small>{president ? shortName(president.name) : "The President"}</small>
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
        {stats.map((s, index) => {
          const change = base[s.id] === undefined ? 0 : s.num - base[s.id];
          const shown = Math.abs(change) >= Math.max(0.05, Math.abs(base[s.id] ?? 0) * 0.002);
          const good = s.higherIsBetter ? change > 0 : change < 0;
          return (
            <div key={s.id} className="stat" role="button" tabIndex={0} aria-label={`${s.label}: ${s.value}`}
              onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover((h) => (h === s.id ? null : h))}
              onFocus={() => setHover(s.id)} onBlur={() => setHover(null)}
              onClick={() => s.panel && setOpenPanel(openPanel === s.panel ? null : s.panel)}>
              <span className="sicw">
                <Icon name={s.icon} />
                {shown && (
                  <i className={`strend ${good ? "up" : "down"}`} aria-label={change > 0 ? "rising" : "falling"}>
                    <svg viewBox="0 0 10 10" aria-hidden="true"><path d={change > 0 ? "M5 1.5L9 7.5H1z" : "M5 8.5L9 2.5H1z"} /></svg>
                  </i>
                )}
              </span>
              <div className="sval">
                <b>{s.value}</b>
              </div>
              {hover === s.id && <StatCard stat={s} change={change} shown={shown} good={good} alignRight={index >= stats.length / 2} />}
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
        </div>
      </div>
    </header>
  );
}

// what a number means, how it's moving and what's pushing it
function StatCard({ stat, change, shown, good, alignRight }: { stat: TopStat; change: number; shown: boolean; good: boolean; alignRight: boolean }) {
  const game = useGameStore((s) => s.game)!;
  const detail = stat.detail?.(game);
  return (
    <div className={`statpop steel ${alignRight ? "right" : ""}`} role="tooltip">
      <div className="sp-head">
        <span className="sp-icon"><Icon name={stat.icon} /></span>
        <div className="sp-name"><span>{stat.label}</span><small>{stat.hint}</small></div>
        <b>{stat.value}</b>
        <i className={`sp-trend ${shown ? (good ? "up" : "down") : ""}`}>{shown ? `${change > 0 ? "▲" : "▼"} ${(stat.delta ?? ((d: number) => d.toFixed(1)))(change)} this week` : "steady this week"}</i>
      </div>
      {detail && (
        <>
          <p>{detail.about}</p>
          {detail.history && detail.history.length > 2 && <Spark values={detail.history} />}
          {detail.reasons.length > 0 && <div className="sp-title">{detail.reasonsTitle ?? "Why"}</div>}
          {detail.reasons.map((r, i) => (
            <div key={i} className="sp-row">
              <span>{r.label}</span>
              <div className="sp-bar">{r.weight !== undefined && <i className={r.good === null ? "" : r.good ? "g" : "b"} style={{ width: `${Math.round(Math.min(1, r.weight) * 100)}%` }} />}</div>
              <b className={r.good === null ? "" : r.good ? "up" : "down"}>{r.text}</b>
            </div>
          ))}
          {detail.foot && stat.panel && <div className="sp-foot">{detail.foot}</div>}
        </>
      )}
    </div>
  );
}

function Spark({ values }: { values: number[] }) {
  const list = values.slice(-90);
  const lo = Math.min(...list), hi = Math.max(...list), span = hi - lo || 1;
  const pts = list.map((v, i) => `${((i / (list.length - 1)) * 280).toFixed(1)},${(40 - ((v - lo) / span) * 36 - 2).toFixed(1)}`).join(" ");
  return (
    <svg className="sp-spark" viewBox="0 0 280 40" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="#d6ad55" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

// "Franklin D. Roosevelt" reads as "F. D. Roosevelt" in the bar
function shortName(name: string) {
  const parts = name.split(" ");
  if (parts.length < 2) return name;
  return [...parts.slice(0, -1).map((p) => (p.endsWith(".") ? p : `${p[0]}.`)), parts[parts.length - 1]].join(" ");
}
