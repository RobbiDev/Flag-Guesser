// the shared pieces every panel is built from (handoff 4.6): paper cards, the half-circle gauge,
// bar rows, the approval gauge with a marker, pips, chips, stamps, portraits, seat charts and icons.
// one look everywhere: copy these, don't invent new ones.

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ICON_ART, artIconUrl } from "./art";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// ---------- icons: one stroke style, 24px, 1.6 stroke ----------
export const ICONS = {
  cabinet: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20c0-4 3-6 6-6s6 2 6 6M10 20c0-4 3-6 6-6s6 2 6 6"/>',
  congress: '<path d="M3 20h18M5 20v-8M9 20v-8M15 20v-8M19 20v-8M3 12h18L12 4z"/>',
  court: '<path d="M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6zM8 21h8"/>',
  people: '<circle cx="12" cy="7" r="3"/><circle cx="5" cy="10" r="2"/><circle cx="19" cy="10" r="2"/><path d="M6 21c0-4 3-7 6-7s6 3 6 7M1 19c0-3 2-5 4-5M23 19c0-3-2-5-4-5"/>',
  laws: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/>',
  budget: '<path d="M3 7h18v12H3zM3 11h18"/><circle cx="16" cy="15" r="1.5"/>',
  works: '<path d="M3 21h18M5 21V11l5-4v14M10 9l5-3v15M15 21V13h4v8"/>',
  research: '<path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7.5 15h9"/>',
  world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  military: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
  intel: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  control: '<rect x="4" y="10" width="16" height="11" rx="1"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  vote: '<path d="M4 10h16v11H4zM9 10V4h6v6M9 15l2 2 4-4"/>',
  events: '<path d="M6 3h12v18l-6-4-6 4z"/><path d="M9 8h6M9 12h4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  // top bar numbers
  money: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
  dome: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  thumb: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
  shieldcheck: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  jobless: '<circle cx="10" cy="7" r="4"/><path d="M10.3 15H7a4 4 0 0 0-4 4v2"/><circle cx="17" cy="17" r="3"/><path d="m21 21-1.9-1.9"/>',
  // map mode and lens tool icons (lucide, ISC)
  mflag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  mmap: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  mcity: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  mflame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  mbriefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  mtrain: '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>',
  mcastle: '<path d="M10 5V3"/><path d="M14 5V3"/><path d="M15 21v-3a3 3 0 0 0-6 0v3"/><path d="M18 3v8"/><path d="M18 5H6"/><path d="M22 11H2"/><path d="M22 9v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9"/><path d="M6 3v8"/>',
  msiren: '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/><path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>',
  mvote: '<path d="m9 12 2 2 4-4"/><path d="M5 7c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2v12H5V7Z"/><path d="M22 19H2"/>',
  meye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  mmountain: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  tscan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
  thome: '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
  tminus: '<path d="M5 12h14"/>',
  tplus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  // the top bar icons: lucide (ISC license), so they share one stroke and sit centered
  handshake: '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>',
  swords: '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>',
  // build mode
  build: '<path d="M3 21h18M5 21V10l5-3v14M10 9l5-3v15M15 21V12h4v9"/>',
  // national spirits and groups
  slump: '<path d="M3 7l6 6 4-4 8 8M21 11v6h-6"/>',
  newdeal: '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5"/>',
  shield: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/><path d="M8 12h8"/>',
  wind: '<path d="M3 8h12a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  war: '<path d="M4 20L18 6M14 4l6 6M6 14l4 4M3 21l3-3"/>',
  fist: '<path d="M7 11V7a2 2 0 0 1 4 0v3M11 10V6a2 2 0 0 1 4 0v4M15 10V8a2 2 0 0 1 4 0v5c0 4-3 8-7 8s-6-2-7-5l-1-4a2 2 0 0 1 3-1l1 2"/>',
  eagle: '<path d="M2 9c4 0 7 2 10 6 3-4 6-6 10-6-2 4-5 6-8 6l-2 5-2-5c-3 0-6-2-8-6z"/>',
  crown: '<path d="M3 18h18L19 8l-4 4-3-6-3 6-4-4z"/>',
  // groups
  workers: '<path d="M4 21V9l4 3V9l4 3V9l4 3V5h4v16z"/>',
  farmers: '<path d="M3 21h18M6 21v-6l6-5 6 5v6M10 21v-4h4v4M19 8l2-2M17 5l1-3"/>',
  business: '<path d="M4 8h16v12H4zM9 8V5h6v3M4 13h16"/>',
  middle: '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5"/>',
  students: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5"/>',
  veterans: '<path d="M12 3l2.5 5 5.5.8-4 3.9 1 5.5L12 15.5 7 18.2l1-5.5-4-3.9 5.5-.8z"/>',
  retirees: '<circle cx="12" cy="7" r="4"/><path d="M5 21c0-5 3-8 7-8s7 3 7 8M9 21l1-4M15 21l-1-4"/>',
  unemployed: '<path d="M4 20h16M7 20V10h10v10M9 10V6h6v4"/><path d="M12 13v3"/>',
  // city tools
  zone: '<path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/>',
  roads: '<path d="M8 21L10 3M16 21L14 3M12 6v2M12 11v2M12 16v2"/>',
  transit: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/>',
  services: '<path d="M12 3l8 4v5c0 4-3.5 7.5-8 9-4.5-1.5-8-5-8-9V7z"/><path d="M12 8v8M8 12h8"/>',
  districts: '<path d="M4 4h16v16H4z" stroke-dasharray="3 2"/><path d="M9 9h6v6H9z"/>',
  landmarks: '<path d="M12 2l3 6h-6zM9 8h6v13H9zM5 21h14"/>',
  bulldoze: '<path d="M3 17h11l3-6h4v6M3 17l2-6h6v6M6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
} as const;
export type IconName = keyof typeof ICONS;

// every icon centers itself on what it actually draws, so a glyph drawn a little low or left in
// its 24px box still sits dead center in its button or badge
export function Icon({ name, size }: { name: IconName; size?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const art = ICON_ART[name];
  useLayoutEffect(() => {
    const svg = ref.current;
    if (art || !svg || typeof svg.getBBox !== "function") return;
    try {
      const b = svg.getBBox();
      if (!b.width || !b.height) return;
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      svg.setAttribute("viewBox", `${(cx - 12).toFixed(2)} ${(cy - 12).toFixed(2)} 24 24`);
    } catch {
      // not rendered yet (hidden), keep the plain box
    }
  }, [name, art]);
  // the painted icon from the art pack, when there is one: still an svg box, so every place that
  // sizes icons keeps working
  if (art) {
    return (
      <svg viewBox="0 0 24 24" className="ic-art" aria-hidden="true" style={size ? { width: size, height: size } : undefined}>
        <image href={artIconUrl(art)} x="-1.5" y="-1.5" width="27" height="27" />
      </svg>
    );
  }
  return <svg ref={ref} viewBox="0 0 24 24" aria-hidden="true" style={size ? { width: size, height: size } : undefined} dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

// small filled icons for effect chips
export const FX_ICONS: Record<string, string> = {
  capital: '<path d="M8 1l2.2 4.5 5 .7-3.6 3.5.9 5L8 12.3 3.5 14.7l.9-5L.8 6.2l5-.7z" fill="currentColor"/>',
  treasury: '<text x="8" y="13" text-anchor="middle" font-family="Inter" font-weight="700" font-size="14" fill="currentColor">$</text>',
  stability: '<path d="M8 1l6 2.5v4.5c0 3.5-2.6 6-6 7-3.4-1-6-3.5-6-7V3.5z" fill="currentColor"/>',
  approval: '<circle cx="8" cy="5" r="3.2" fill="currentColor"/><path d="M2 15c0-4 2.6-6 6-6s6 2 6 6z" fill="currentColor"/>',
  unrest: '<path d="M8 1c1 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3-1-3 0-6 1-8z" fill="currentColor"/>',
  opinion: '<circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M1.7 8h12.6M8 1.7c-3 3.5-3 9 0 12.6M8 1.7c3 3.5 3 9 0 12.6" stroke="currentColor" stroke-width="1.2" fill="none"/>',
  jobs: '<rect x="2" y="5" width="12" height="9" fill="currentColor"/><path d="M5.5 5V3h5v2" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  law: '<path d="M3 1h7l3 3v11H3z" fill="currentColor"/>',
  crime: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 4l8 8" stroke="currentColor" stroke-width="2"/>',
};

// ---------- text helpers ----------
export function H({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return <div className="h">{children}{sub !== undefined && <small>{sub}</small>}</div>;
}

export function PanelHead({ title, lede, onClose }: { stamp?: string; title: string; lede?: string; onClose: () => void }) {
  return (
    <div className="phead">
      <div>
        <h2>{title}</h2>
        {lede && <p>{lede}</p>}
      </div>
      <button className="pclose" onClick={onClose}>Close</button>
    </div>
  );
}

export function Stamp({ children, tone = "red" }: { children: ReactNode; tone?: "red" | "blue" | "black" }) {
  return <span className={`stamp ${tone === "red" ? "" : tone}`}>{children}</span>;
}

export function Card2({ children, onClick, style }: { children: ReactNode; onClick?: () => void; style?: React.CSSProperties }) {
  return <div className={`card2 ${onClick ? "fold" : ""}`} onClick={onClick} style={style}>{children}</div>;
}

// ---------- gauges and bars ----------
// a half-circle gauge, like an instrument on a desk
export function ArcGauge({ value, label, text }: { value: number; label: string; text?: string }) {
  const v = clamp01(value);
  const a = Math.PI * (1 - v), x = 75 + Math.cos(a) * 58, y = 78 - Math.sin(a) * 58;
  return (
    <svg viewBox="0 0 150 86">
      <path d="M17 78a58 58 0 0 1 116 0" fill="none" stroke="rgba(42,35,26,.18)" strokeWidth="12" />
      {v > 0.002 && <path d={`M17 78A58 58 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`} fill="none" stroke="#2a231a" strokeWidth="12" />}
      <text x="75" y="70" textAnchor="middle" fontFamily="Inter" fontWeight="700" fontSize="24" fill="#2a231a">{text ?? `${Math.round(v * 100)}%`}</text>
      <text x="75" y="84" textAnchor="middle" fontFamily="Barlow Condensed" fontWeight="700" fontSize="11" letterSpacing="1" fill="#4d4333">{label}</text>
    </svg>
  );
}

// the gauge with key stats beside it, at the top of a panel
export function BigStat({ gauge, rows }: { gauge: ReactNode; rows: Array<[string, ReactNode]> }) {
  return (
    <div className="big">
      {gauge}
      <div className="kv">{rows.map(([k, v]) => [<span key={`${k}k`}>{k}</span>, <b key={`${k}v`}>{v}</b>])}</div>
    </div>
  );
}

export const TONE = { good: "#2f5a2c", bad: "#7a2a20", blue: "#2f4f7a", ink: "#2a231a", brass: "#8a6a2a", teal: "#3f5a5a" };

export function Bar3({ label, value, text, color = TONE.ink, title }: { label: ReactNode; value: number; text: ReactNode; color?: string; title?: string }) {
  return (
    <div className="bar3" title={title}>
      <span>{label}</span>
      <div className="t"><i style={{ width: `${Math.round(clamp01(value) * 100)}%`, background: color }} /></div>
      <b>{text}</b>
    </div>
  );
}

export function Meter({ label, value, text }: { label: string; value: number; text: string }) {
  return (
    <div className="meter">
      <span>{label}</span>
      <div className="track"><div className="fill" style={{ width: `${Math.round(clamp01(value) * 100)}%` }} /></div>
      <b>{text}</b>
    </div>
  );
}

// red to green gauge with a marker (approval of a group)
export function ColorGauge({ value }: { value: number }) {
  return <div className="gauge"><i style={{ left: `calc(${Math.round(clamp01(value) * 100)}% - 2px)` }} /></div>;
}

export function Pips({ value, of = 5 }: { value: number; of?: number }) {
  return <div className="pips">{Array.from({ length: of }, (_, i) => <i key={i} className={i < value ? "on" : ""} />)}</div>;
}

export function Want({ children }: { children: ReactNode }) {
  return <span className="want">{children}</span>;
}

export interface Effect {
  icon: keyof typeof FX_ICONS | string;
  text: string;
  good: boolean;
}
export function Chips({ effects }: { effects: Effect[] }) {
  if (!effects.length) return null;
  return (
    <div className="fx">
      {effects.map((e, i) => (
        <span key={i} className={`chip ${e.good ? "good" : "bad"}`}>
          <svg viewBox="0 0 16 16" dangerouslySetInnerHTML={{ __html: FX_ICONS[e.icon] ?? FX_ICONS.law }} />
          {e.text}
        </span>
      ))}
    </div>
  );
}

export function Radical({ value }: { value: number }) {
  return (
    <span className="rad">
      <svg viewBox="0 0 16 16"><path d="M8 1c1 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3-1-3 0-6 1-8z" fill="currentColor" /></svg>
      {Math.round(value * 100)}% radical
    </span>
  );
}

// a row of little people, filled to show a share
export function Peeps({ filled, of = 15 }: { filled: number; of?: number }) {
  return (
    <div className="peeps">
      {Array.from({ length: of }, (_, i) => {
        const fill = i < filled ? "#2a231a" : "rgba(42,35,26,.2)";
        return <svg key={i} viewBox="0 0 9 13"><circle cx="4.5" cy="2.6" r="2.3" fill={fill} /><path d="M0 13c0-4 2-6 4.5-6S9 9 9 13z" fill={fill} /></svg>;
      })}
    </div>
  );
}

// ---------- people ----------
function nameHash(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return h;
}
// a generated bust for every named person, tinted by name so each one looks a little different
export function Face({ name }: { name: string }) {
  const h = nameHash(name);
  const hair = ["#1f1712", "#4a3a2a", "#7a7266", "#2e2620"][h % 4];
  const tie = ["#7a2a20", "#2f4f7a", "#2a231a"][h % 3];
  const skin = ["#e0c39a", "#d8b48a", "#c99f78", "#e6cba6"][(h >> 2) % 4];
  return (
    <svg viewBox="0 0 72 86" aria-hidden="true" style={{ width: "100%", height: "100%" }}>
      <rect width="72" height="86" fill="#c9b994" />
      <path d="M8 86c2-20 12-27 28-27s26 7 28 27z" fill="#2b2420" />
      <path d="M30 60l6 10 6-10z" fill="#e8e0cc" />
      <path d="M34 63h4l2 16h-8z" fill={tie} />
      <rect x="30" y="46" width="12" height="14" fill="#d2b48c" />
      <ellipse cx="36" cy="34" rx="14" ry="17" fill={skin} />
      <path d="M21 30c0-12 8-18 15-18s15 6 15 18c-3-6-8-8-15-8s-12 2-15 8z" fill={hair} />
      <circle cx="31" cy="35" r="1.6" fill="#2a1f14" />
      <circle cx="41" cy="35" r="1.6" fill="#2a1f14" />
      <path d="M32 43q4 2 8 0" stroke="#7a5a40" strokeWidth="1.4" fill="none" />
    </svg>
  );
}
export function Portrait({ name, style }: { name: string; style?: React.CSSProperties }) {
  return <div className="portrait" style={style}><Face name={name} /></div>;
}

// a person card: portrait next to the name, always
export function Person({ name, lines, children }: { name: string; lines?: ReactNode; children?: ReactNode }) {
  return (
    <div className="sec">
      <Portrait name={name} />
      <div>
        <b>{name}</b>
        {lines && <small>{lines}</small>}
        {children}
      </div>
    </div>
  );
}

// the 48-star flag used from 1912 to 1959
export function UsFlag({ className = "flag", style }: { className?: string; style?: React.CSSProperties }) {
  const stars: ReactNode[] = [];
  for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) stars.push(<circle key={`${r}-${c}`} cx={6.3 + c * 9.6} cy={5.8 + r * 8.6} r="1.9" fill="#f1ece0" />);
  return (
    <svg className={className} style={style} viewBox="0 0 190 100" aria-hidden="true">
      {Array.from({ length: 13 }, (_, i) => <rect key={i} y={(i * 100) / 13} width="190" height={100 / 13 + 0.2} fill={i % 2 ? "#f1ece0" : "#a3302a"} />)}
      <rect width="76" height="53.8" fill="#2c3c66" />
      {stars}
    </svg>
  );
}

// ---------- seat chart: half-circle of dots for any legislature ----------
export function SeatChart({ seats, total }: { seats: Array<[number, string]>; total: number }) {
  const rows = total > 200 ? 9 : 4;
  const pts: Array<{ a: number; rad: number }> = [];
  for (let r = 0; r < rows; r++) {
    const rad = 40 + r * (90 / rows), n = Math.round((total / rows) * (rad / (40 + 45)));
    for (let k = 0; k < n; k++) pts.push({ a: Math.PI - (Math.PI * (k + 0.5)) / n, rad });
  }
  pts.sort((p, q) => q.a - p.a);
  const used = pts.slice(0, total);
  let i = 0;
  const dots: ReactNode[] = [];
  for (const [count, color] of seats) {
    for (let c = 0; c < count; c++) {
      const p = used[i++];
      if (!p) continue;
      dots.push(<circle key={i} cx={(150 + Math.cos(p.a) * p.rad).toFixed(1)} cy={(140 - Math.sin(p.a) * p.rad).toFixed(1)} r={total > 200 ? 2.6 : 4.2} fill={color} />);
    }
  }
  return (
    <svg className="hemi" viewBox="0 0 300 150">
      {dots}
      <text x="150" y="132" textAnchor="middle" fontFamily="Inter" fontWeight="700" fontSize="20" fill="#2a231a">{total}</text>
    </svg>
  );
}

// a stacked bar with labels inside (whip counts, electoral votes, party popularity)
export function Stack({ parts, className = "whip" }: { parts: Array<{ value: number; color: string; label?: string }>; className?: string }) {
  const total = parts.reduce((t, p) => t + p.value, 0) || 1;
  return (
    <div className={className}>
      {parts.map((p, i) => <i key={i} style={{ width: `${(p.value / total) * 100}%`, background: p.color }}>{p.label}</i>)}
    </div>
  );
}

export function Legend({ items }: { items: Array<[string, string]> }) {
  return <div className="legend3">{items.map(([color, name]) => <span key={name}><i style={{ background: color }} />{name}</span>)}</div>;
}

// ---------- controls on paper ----------
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<[T, string]>; value: T; onChange: (t: T) => void }) {
  return (
    <div className="ptabs" role="tablist">
      {tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={id === value} onClick={() => onChange(id)}>{label}</button>)}
    </div>
  );
}

export function Act({ label, hint, onClick, disabled, title }: { label: string; hint?: string; onClick: () => void; disabled?: boolean; title?: string }) {
  return <button className="act" disabled={disabled} title={title} onClick={onClick}>{label}{hint && <small>{hint}</small>}</button>;
}

export function Slider({ label, value, min, max, step = 1, text, onChange }: { label: string; value: number; min: number; max: number; step?: number; text: string; onChange: (v: number) => void }) {
  return (
    <div className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <b>{text}</b>
    </div>
  );
}

export function Tile({ label, value, trend, up }: { label: string; value: ReactNode; trend?: string; up?: boolean }) {
  return <div className="tile"><span>{label}</span><b>{value}</b>{trend && <i className={up === undefined ? "" : up ? "up" : "down"}>{trend}</i>}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
