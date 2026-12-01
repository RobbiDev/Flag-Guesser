// the top bar (robby's top bar prototype): a riveted steel plate with a brass lip. the flag in a
// brass frame opens the nation view; row one is the headline numbers in sunken wells (value,
// trend, a meter for the percent ones, hover for what's moving it); row two is the panel keys (the
// three branches in gold, the rest in steel) with the military counts at the right end; then the
// date plate with the speed controls, and the world tension globe, which catches fire as the world
// slides toward war.

import { useRef, useState, type CSSProperties } from "react";
import { clockApi } from "../../modules/clock";
import { executiveApi } from "../../modules/executive";
import { militaryApi } from "../../modules/military";
import { diplomacyApi } from "../../modules/diplomacy";
import { useGameStore } from "../store";
import { artIconUrl, type ArtIcon } from "../art";
import { Icon, UsFlag } from "../kit";
import { panels, topStats } from "../registry";
import type { TopStat } from "../contrib";
import type { GameState } from "../../core";
import { Globe, type HotSpot } from "./Globe";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
// the wells' short labels
const SHORT: Record<string, string> = { treasury: "TREASURY", capital: "POL. CAPITAL", approval: "APPROVAL", stability: "STABILITY", unemployment: "JOBLESS", influence: "INFLUENCE" };
// a percent stat in trouble: its value and meter turn red
const WARN: Record<string, (n: number) => boolean> = { approval: (n) => n < 40, stability: (n) => n < 45, unemployment: (n) => n > 10 };

export function TopBar() {
  const game = useGameStore((s) => s.game)!;
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const [hover, setHover] = useState<string | null>(null);
  const president = executiveApi.getPresident(game);
  const all = topStats(game);
  // world tension is the globe; everything else is a well
  const tension = all.find((s) => s.id === "tension");
  const stats = all.filter((s) => s.id !== "tension");

  // trends compare with a week ago, from samples the bar keeps (ui only, never saved)
  const samples = useRef(new Map<number, Record<string, number>>());
  const day = game.meta.day;
  if ([...samples.current.keys()].some((d) => d > day)) samples.current.clear(); // a load went back in time
  if (!samples.current.has(day)) samples.current.set(day, Object.fromEntries(all.map((s) => [s.id, s.num])));
  for (const d of samples.current.keys()) if (d < day - 30) samples.current.delete(d);
  // the newest sample at least a week old, or the oldest one we have
  const days = [...samples.current.keys()];
  const old = days.filter((d) => d <= day - 7);
  const baseDay = old.length ? Math.max(...old) : Math.min(...days);
  const base = samples.current.get(baseDay) ?? {};
  const trend = (s: TopStat) => {
    const change = base[s.id] === undefined ? 0 : s.num - base[s.id];
    const shown = Math.abs(change) >= Math.max(0.05, Math.abs(base[s.id] ?? 0) * 0.002);
    return { change, shown, good: s.higherIsBetter ? change > 0 : change < 0 };
  };
  const hoverOn = (id: string) => ({ onMouseEnter: () => setHover(id), onMouseLeave: () => setHover((h) => (h === id ? null : h)), onFocus: () => setHover(id), onBlur: () => setHover(null) });

  return (
    <header id="bar">
      <button id="flag" aria-expanded={openPanel === "nation"} title={`${president ? president.name : "The President"}. Open the nation view`} onClick={() => setOpenPanel(openPanel === "nation" ? null : "nation")}>
        <span className="frame"><UsFlag className="flagart" /></span>
        <b className="cond">UNITED STATES</b>
      </button>
      <div id="mid">
        <div id="stats" style={{ gridTemplateColumns: `minmax(0,1.3fr) repeat(${Math.max(0, stats.length - 1)},minmax(0,1fr))` }}>
          {stats.map((s, index) => {
            const t = trend(s);
            const pct = s.value.endsWith("%");
            const warn = WARN[s.id]?.(s.num) ?? false;
            return (
              <div key={s.id} className={`well ${warn ? "warn" : ""} ${pct ? "metered" : ""}`} style={pct ? ({ "--m": Math.max(0, Math.min(100, s.num)) / 100 } as CSSProperties) : undefined} role="button" tabIndex={0} aria-label={`${s.label}: ${s.value}`} {...hoverOn(s.id)}
                onClick={() => s.panel && setOpenPanel(openPanel === s.panel ? null : s.panel)}>
                <Icon name={s.icon} />
                <div>
                  <div className="t">{SHORT[s.id] ?? s.label.toUpperCase()}</div>
                  <div className="b">
                    <span className="v cond">{s.value}</span>
                    <span className={`d ${t.shown ? (t.good ? "up" : "dn") : ""}`}>{t.shown ? (t.change > 0 ? "▲" : "▼") : ""}{t.shown && <em> {(s.delta ?? ((d: number) => d.toFixed(1)))(Math.abs(t.change)).replace(/^[+-]/, "")}</em>}</span>
                  </div>
                </div>
                {hover === s.id && <StatTip stat={s} {...t} align={index === 0 ? "start" : ""} />}
              </div>
            );
          })}
        </div>
        <div className="row">
          <Keys game={game} openPanel={openPanel} setOpenPanel={setOpenPanel} />
          <Counts game={game} />
        </div>
      </div>
      <Clock />
      {tension && (
        <div id="globe" role="button" tabIndex={0} aria-label={`World tension ${Math.round(tension.num)}%`} {...hoverOn("tension")}
          onClick={() => tension.panel && setOpenPanel(openPanel === tension.panel ? null : tension.panel)}>
          <Globe tension={tension.num} spots={hotSpots(game)} />
          <div id="tens" className={`cond ${tension.num > 75 ? "hot" : tension.num > 40 ? "warm" : ""}`}>
            <span>{tension.num >= 99.5 ? "WORLD WAR" : `${Math.round(tension.num)}%`}</span>
            <small>WORLD TENSION</small>
          </div>
          {hover === "tension" && <StatTip stat={tension} {...trend(tension)} align="end" />}
        </div>
      )}
    </header>
  );
}

// the panel keys: the three branches in gold, a gap, every overview in steel, then the menu
function Keys({ game, openPanel, setOpenPanel }: { game: GameState; openPanel: string | null; setOpenPanel: (id: string | null) => void }) {
  const list = panels.filter((p) => p.available?.(game) ?? true);
  const key = (p: (typeof panels)[number], gov: boolean) => {
    const badge = p.badge?.(game) ?? 0;
    return (
      <button key={p.id} className={`key ${gov ? "gov" : ""} ${openPanel === p.id ? "on" : ""}`} aria-label={p.name} aria-pressed={openPanel === p.id}
        onClick={() => setOpenPanel(openPanel === p.id ? null : p.id)}>
        <Icon name={p.icon} />
        {badge > 0 && <span className="badge">{badge}</span>}
        <span className="tbtip" role="tooltip"><h4>{p.name}</h4>{badge > 0 ? `${badge} thing${badge > 1 ? "s" : ""} need${badge > 1 ? "" : "s"} your attention.` : <i>Click to open</i>}</span>
      </button>
    );
  };
  return (
    <nav id="keys" aria-label="Panels">
      {list.filter((p) => p.slot === "top").map((p) => key(p, true))}
      <div className="sep" />
      {list.filter((p) => p.slot === "rail").map((p) => key(p, false))}
      <div className="sep" />
      <button className={`key ${openPanel === "game" ? "on" : ""}`} aria-label="Menu" aria-pressed={openPanel === "game"} onClick={() => setOpenPanel(openPanel === "game" ? null : "game")}>
        <Icon name="menu" />
        <span className="tbtip" role="tooltip"><h4>Menu</h4>Save, load, settings and quit.<i>Hotkey Esc</i></span>
      </button>
    </nav>
  );
}

// the military counts at the right end of row two
function Counts({ game }: { game: GameState }) {
  if (!militaryApi.isActive(game)) return null;
  const cap = militaryApi.getManpowerCap(game), under = militaryApi.getMenUnderArms(game);
  const items: Array<[ArtIcon, string, string]> = [
    ["manpower", people(Math.max(0, cap - under)), "Manpower you can still call up"],
    ["army", people(under), "Men under arms"],
    ["navy", String(Math.round(militaryApi.getNavalStrength(game))), "Naval strength"],
  ];
  return (
    <div className="grp">
      {items.map(([icon, value, label]) => (
        <div key={icon} className="res"><img src={artIconUrl(icon)} alt="" draggable={false} /><b className="cond">{value}</b><span className="tbtip" role="tooltip"><h4>{label}</h4>{value}</span></div>
      ))}
    </div>
  );
}
const people = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n)));

// the date plate: the date, pause, slower and faster, and five pips for the speed (click one)
function Clock() {
  const game = useGameStore((s) => s.game)!;
  const paused = useGameStore((s) => s.paused);
  const speed = useGameStore((s) => s.speed);
  const setPaused = useGameStore((s) => s.setPaused);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const date = clockApi.getDate(game);
  return (
    <div id="clock">
      <div className="top">
        <img src={artIconUrl("date_clock")} alt="" draggable={false} />
        <div id="date" className="cond">{date.day} {MONTHS[date.month - 1]} {date.year}</div>
        <div id="state" className={`cond ${paused ? "" : "run"}`}>{paused ? "PAUSED" : `SPEED ${speed}`}</div>
      </div>
      <div className="bot" aria-label="Game speed">
        <button className="sbtn pause" title="Pause (space)" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? "▶" : "❚❚"}</button>
        <button className="sbtn" title="Slower" onClick={() => setSpeed(Math.max(1, speed - 1))}>−</button>
        <div id="pips" className={paused ? "paused" : ""}>
          {[1, 2, 3, 4, 5].map((n) => <i key={n} role="button" aria-label={`Speed ${n}`} className={n <= speed ? "lit" : ""} onClick={() => { setSpeed(n); setPaused(false); }} />)}
        </div>
        <button className="sbtn" title="Faster" onClick={() => setSpeed(Math.min(5, speed + 1))}>+</button>
      </div>
    </div>
  );
}

// where the globe burns: every war where its target is (brighter the longer it's run), and every
// crisis, as hot as it is
function hotSpots(game: GameState): HotSpot[] {
  if (!diplomacyApi.isActive(game)) return [];
  const at = (id: string) => diplomacyApi.getCountry(game, id)?.centroid;
  const out: HotSpot[] = [];
  for (const w of diplomacyApi.getWars(game)) {
    const c = at(w.target) ?? at(w.defenders[0]);
    if (c) out.push({ lon: c[0], lat: c[1], heat: Math.min(1, 0.55 + (game.meta.day - w.startDay) / 240), label: w.name });
  }
  for (const k of diplomacyApi.getCrises(game)) {
    const c = at(k.target);
    if (c) out.push({ lon: c[0], lat: c[1], heat: Math.min(0.6, k.tension / 100), label: k.label });
  }
  return out;
}

// the bar's tooltip: what a number is, what's pushing it (label and signed amount, green or red),
// and how it moved this week
function StatTip({ stat, change, shown, good, align }: { stat: TopStat; change: number; shown: boolean; good: boolean; align: "" | "start" | "end" }) {
  const game = useGameStore((s) => s.game)!;
  const detail = stat.detail?.(game);
  const moved = shown ? `${change > 0 ? "Up" : "Down"} ${(stat.delta ?? ((d: number) => d.toFixed(1)))(change).replace(/^[+-]/, "")} this week` : "Steady this week";
  return (
    <div className={`tbtip ${align}`} role="tooltip">
      <h4><span>{stat.label}</span><span>{stat.value}</span></h4>
      {detail?.about ?? stat.hint}
      {detail && detail.reasons.length > 0 && (
        <>
          <hr />
          {detail.reasons.slice(0, 6).map((r, i) => (
            <div key={i} className="l"><span>{r.label}</span><span className={r.good === null ? "" : r.good ? "g" : "r"}>{r.text}</span></div>
          ))}
        </>
      )}
      <hr />
      <i className={shown ? (good ? "g" : "r") : ""}>{moved}.{detail?.foot && stat.panel ? ` ${detail.foot}.` : ""}</i>
    </div>
  );
}
