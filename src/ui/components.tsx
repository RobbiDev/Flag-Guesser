// small shared ui pieces: the "why" list, bars, sparklines, key/value rows

import { useState, type ReactNode } from "react";
import type { GameState, Modifier, Order } from "../core";
import { useGameStore } from "./store";

export function useGame(): GameState {
  return useGameStore((s) => s.game)!;
}

export function useDispatch(): (order: Order) => void {
  return useGameStore((s) => s.dispatch);
}

export function KV({ k, v, tone }: { k: ReactNode; v: ReactNode; tone?: string }) {
  return (
    <div className="kv">
      <span className="k">{k}</span>
      <span className={`v ${tone ?? ""}`}>{v}</span>
    </div>
  );
}

export function Bar({ value, tone }: { value: number; tone?: "good" | "bad" | "" }) {
  return (
    <div className={`bar ${tone ?? ""}`}>
      <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

// a list of modifiers, biggest first. format turns a value into text.
export function WhyList({ modifiers, format }: { modifiers: Modifier[]; format: (v: number) => string }) {
  const sorted = [...modifiers].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return (
    <div className="small">
      {sorted.map((m, i) => (
        <div key={`${m.source}-${i}`} className="kv">
          <span className="k">{m.label}</span>
          <span className={`v ${m.value > 0 ? "" : ""}`}>{format(m.value)}</span>
        </div>
      ))}
    </div>
  );
}

// a number you can click to see what's pushing on it
export function Explained({ label, value, modifiers, format, tone }: {
  label: string;
  value: string;
  modifiers: Modifier[];
  format: (v: number) => string;
  tone?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="kv" style={{ cursor: "pointer" }} onClick={() => setOpen(!open)}>
        <span className="k">{label} <span className="faint">{open ? "[-]" : "[why]"}</span></span>
        <span className={`v ${tone ?? ""}`}>{value}</span>
      </div>
      {open && (
        <div style={{ padding: "4px 0 6px 10px", borderLeft: "2px solid var(--accent-dim)", margin: "2px 0 6px" }}>
          <div className="faint small" style={{ marginBottom: 2 }}>Heading toward, and why:</div>
          <WhyList modifiers={modifiers} format={format} />
        </div>
      )}
    </div>
  );
}

export function Sparkline({ values, width = 400, height = 50, color = "var(--accent)", min, max }: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  min?: number;
  max?: number;
}) {
  if (values.length < 2) return <div className="faint small">Not enough history yet.</div>;
  const lo = min ?? Math.min(...values);
  const hi = max ?? Math.max(...values);
  const span = hi - lo || 1;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * width},${height - ((v - lo) / span) * (height - 4) - 2}`)
    .join(" ");
  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ display: "block", height }}>
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<[T, string]>; value: T; onChange: (t: T) => void }) {
  return (
    <div className="tabs">
      {tabs.map(([id, label]) => (
        <button key={id} className={id === value ? "on" : ""} onClick={() => onChange(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
