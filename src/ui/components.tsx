// small shared ui pieces: game and dispatch hooks, the sparkline

import type { GameState, Order } from "../core";
import { useGameStore } from "./store";

export function useGame(): GameState {
  return useGameStore((s) => s.game)!;
}

export function useDispatch(): (order: Order) => void {
  return useGameStore((s) => s.dispatch);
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
