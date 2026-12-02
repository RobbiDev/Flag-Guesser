// small pieces the diplomacy screen is built from: a flag with a name, an alliance tag, the twelve
// month trend, numbered steps and a two-click confirm (no pop ups)

import { useState, type ReactNode } from "react";
import { civilFromDays, daysFromCivil, type GameState } from "../../../core";
import { clockApi } from "../../clock";
import { Flag } from "../../../ui/flags";
import { diplomacyApi } from "../index";

export const nm = (game: GameState, id: string) => diplomacyApi.getCountryName(game, id);
export const signed = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}`;
export const NEUTRAL = "#aaa491";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// a sim day as "Mar 1937"
export function whenText(game: GameState, day: number): string {
  const d = civilFromDays(daysFromCivil(clockApi.getDate(game)) - (game.meta.day - day));
  return `${MONTHS[d.month - 1]} ${d.year}`;
}

export function standing(game: GameState, id: string): { text: string; tone: "red" | "blue" | "black" } {
  if (diplomacyApi.getWarsOf(game, "USA").some((w) => w.attackers.includes(id) || w.defenders.includes(id))) {
    const same = diplomacyApi.getWarsOf(game, "USA").some((w) => (w.attackers.includes(id) && w.attackers.includes("USA")) || (w.defenders.includes(id) && w.defenders.includes("USA")));
    return same ? { text: "Fighting beside us", tone: "blue" } : { text: "At war with us", tone: "red" };
  }
  const mine = diplomacyApi.getAllianceOf(game, "USA");
  if (mine?.members.includes(id)) return { text: "Ally", tone: "blue" };
  const o = diplomacyApi.getOpinionOfUs(game, id);
  return o > 30 ? { text: "Friendly", tone: "blue" } : o < -20 ? { text: "Hostile", tone: "red" } : { text: "Neutral", tone: "black" };
}

export function FlagName({ game, id, onClick }: { game: GameState; id: string; onClick?: () => void }) {
  const inner = <><Flag id={id} className="dflag" /><span>{nm(game, id)}</span></>;
  return onClick ? <button className="dfn link" onClick={onClick}>{inner}</button> : <span className="dfn">{inner}</span>;
}

// the colored tag that says whose side a country is on
export function AllianceTag({ game, country, onClick }: { game: GameState; country: string; onClick?: (allianceId: string) => void }) {
  const a = diplomacyApi.getAllianceOf(game, country);
  if (!a) return <span className="dtag none"><i style={{ background: NEUTRAL }} />Unaligned</span>;
  const text = <><i style={{ background: a.color }} />{a.name}{a.leader === country ? ", leader" : ""}</>;
  return onClick ? <button className="dtag link" onClick={() => onClick(a.id)}>{text}</button> : <span className="dtag">{text}</span>;
}

const scoreColor = (v: number) => (v >= 0.9 ? "#2f5a2c" : v >= 0.5 ? "#8a5a1a" : "#7a2a20");

// twelve months as little bars, oldest on the left. tall and green is good
export function Spark({ values }: { values: number[] }) {
  const pad = Array.from({ length: Math.max(0, 12 - values.length) }, () => null as number | null).concat(values.slice(-12));
  return (
    <svg className="dspark" viewBox="0 0 60 18" aria-hidden="true">
      {pad.map((v, i) => (v === null
        ? <rect key={i} x={i * 5} y={16} width={4} height={2} fill="rgba(42,35,26,.2)" />
        : <rect key={i} x={i * 5} y={18 - Math.max(2, v * 18)} width={4} height={Math.max(2, v * 18)} fill={scoreColor(v)} />))}
    </svg>
  );
}

export function Trend({ trend }: { trend: -1 | 0 | 1 }) {
  return <span className={`dtrend ${trend > 0 ? "up" : trend < 0 ? "down" : ""}`} title={trend > 0 ? "Getting better" : trend < 0 ? "Getting worse" : "Steady"}>{trend > 0 ? "▲" : trend < 0 ? "▼" : "■"}</span>;
}

export function Dot({ score }: { score: number }) {
  return <i className="ddot" style={{ background: scoreColor(score) }} />;
}

// a numbered step: what to do, in order
export function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="dstep">
      <b className="dnum">{n}</b>
      <div><div className="dstep-t">{title}</div>{children}</div>
    </div>
  );
}

// a choice with its cost right beside it
export function Choice({ label, cost, note, disabled, danger, onClick, on }: { label: string; cost?: string; note?: string; disabled?: boolean; danger?: boolean; on?: boolean; onClick: () => void }) {
  return (
    <button className={`dchoice ${danger ? "danger" : ""}`} aria-pressed={on} disabled={disabled} onClick={onClick} title={note}>
      <span>{label}</span>
      {cost && <small>{cost}</small>}
    </button>
  );
}

// dangerous things take two clicks, right where the button is
export function Confirm({ label, sure, warn, cost, disabled, onYes }: { label: string; sure: string; warn: string; cost?: string; disabled?: boolean; onYes: () => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <Choice label={label} cost={cost} danger disabled={disabled} onClick={() => setOpen(true)} />;
  return (
    <div className="dconfirm">
      <p>{warn}</p>
      <div className="btns">
        <button className="pbtn danger" onClick={() => { setOpen(false); onYes(); }}>{sure}</button>
        <button className="pbtn" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}
