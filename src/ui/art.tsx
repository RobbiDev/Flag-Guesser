// Robby's art pack 1: painted hoi-style icons and the riveted alert tiles, in one place.
// icons are svg files in public/art/icons, loaded by name, so new ones drop in without code: put
// <name>.svg there and point an IconName at it in ICON_ART. a name with no art keeps its line icon.

import { useId } from "react";

export const ART_ICONS = [
  "political_capital", "treasury", "approval", "stability", "unemployment", "manpower", "war_support", "date_clock",
  "oil", "steel", "aluminium", "rubber", "tungsten", "chromium", "coal", "food", "electricity",
  "civilian_factory", "military_factory", "dockyard", "construction", "build", "infrastructure", "convoy", "trade",
  "congress", "court", "cabinet", "laws", "budget", "public_works", "elections", "propaganda", "events",
  "diplomacy", "intel", "police", "crime", "unrest", "army", "navy", "air", "atom",
  "population", "city", "housing", "health", "education", "research",
] as const;
export type ArtIcon = (typeof ART_ICONS)[number];

// which painted icon stands in for each of the kit's icon names (the rest stay line icons:
// the menu, map tools, and a few with no match yet)
export const ICON_ART: Partial<Record<string, ArtIcon>> = {
  // government and the panel strip
  cabinet: "cabinet", congress: "congress", court: "court", people: "population", laws: "laws", budget: "budget",
  works: "public_works", research: "research", world: "diplomacy", military: "army", intel: "intel", control: "police",
  vote: "elections", events: "events",
  // the top bar
  money: "treasury", dome: "political_capital", thumb: "approval", shieldcheck: "stability", jobless: "unemployment",
  swords: "war_support", handshake: "diplomacy",
  // map modes
  mcity: "city", mflame: "unrest", mbriefcase: "civilian_factory", mtrain: "infrastructure", mcastle: "army",
  msiren: "crime", mvote: "elections", meye: "intel",
  // spirits, groups, build tools
  build: "construction", war: "army", fist: "unrest", shield: "stability", newdeal: "public_works", slump: "unemployment",
  workers: "civilian_factory", farmers: "food", business: "trade", middle: "housing", students: "education",
  veterans: "manpower", retirees: "health", unemployed: "unemployment", roads: "infrastructure", districts: "city",
  services: "health", zone: "housing",
};

export const artIconUrl = (name: ArtIcon) => `${import.meta.env.BASE_URL}art/icons/${name}.svg`;

// ---------- alert tiles: the pack's tile() from tools/make_alerts.py, drawn live ----------
// red: a problem to deal with. green: something you can do now. blue: a request from abroad.
const TONES = {
  problem: { panel: "#5a2620", badge: "#a33a2a", mark: "!" },
  chance: { panel: "#26402a", badge: "#3fa03a", mark: "!" },
  diplomacy: { panel: "#22344a", badge: "#d6ad55", mark: "?" },
  info: { panel: "#3a3428", badge: "#d6ad55", mark: "" },
} as const;
export type TileTone = keyof typeof TONES;
const INK = "#15100a";

function tint(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, "0")).join("")}`;
}

export function ArtTile({ icon, tone, flagUrl, size = 80 }: { icon: ArtIcon; tone: TileTone; flagUrl?: string; size?: number }) {
  const uid = useId().replace(/:/g, "");
  const t = TONES[tone];
  const s = size, h = flagUrl ? s + 18 : s;
  const id = (k: string) => `${k}${uid}`;
  return (
    <svg viewBox={`0 0 ${s} ${h}`} className="art-tile" aria-hidden="true">
      <defs>
        <linearGradient id={id("fr")} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8a9098" /><stop offset=".3" stopColor="#4a5058" /><stop offset=".7" stopColor="#2a2e34" /><stop offset="1" stopColor="#5a6068" /></linearGradient>
        <radialGradient id={id("pn")} cx=".4" cy=".3" r=".85"><stop offset="0" stopColor={tint(t.panel, 1.9)} /><stop offset=".55" stopColor={t.panel} /><stop offset="1" stopColor={tint(t.panel, 0.45)} /></radialGradient>
        <radialGradient id={id("bd")} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor={tint(t.badge, 1.7)} /><stop offset=".6" stopColor={t.badge} /><stop offset="1" stopColor={tint(t.badge, 0.5)} /></radialGradient>
        <filter id={id("ds")}><feDropShadow dx="1" dy="2" stdDeviation="1.2" floodOpacity=".7" /></filter>
      </defs>
      <rect x="2" y="2" width={s - 4} height={s - 4} rx="5" fill={`url(#${id("fr")})`} stroke={INK} strokeWidth="2" />
      <rect x="8" y="8" width={s - 16} height={s - 16} rx="2" fill={`url(#${id("pn")})`} stroke={INK} strokeWidth="1.6" />
      <path d={`M9.5 ${s - 10} V9.5 H${s - 10}`} fill="none" stroke="#000" strokeOpacity=".45" strokeWidth="2" />
      {[[5, 5], [s - 5, 5], [5, s - 5], [s - 5, s - 5]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="1.7" fill="#b8bec4" stroke={INK} strokeWidth=".8" />)}
      <path d={`M4 4 H${s - 8}`} stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" />
      <image href={artIconUrl(icon)} x={s * 0.14} y={s * 0.13} width={s * 0.72} height={s * 0.72} />
      {t.mark && (
        <g filter={`url(#${id("ds")})`}>
          <circle cx={s - 13} cy="13" r="9.5" fill={`url(#${id("bd")})`} stroke={INK} strokeWidth="1.6" />
          <text x={s - 13} y="18.5" textAnchor="middle" fontFamily="Arial Black,Arial,sans-serif" fontWeight="900" fontSize="15" fill="#fff" stroke={INK} strokeWidth=".8">{t.mark}</text>
        </g>
      )}
      {flagUrl && (
        <g filter={`url(#${id("ds")})`}>
          <rect x={s / 2 - 19} y={s - 6} width="38" height="22" rx="2" fill={`url(#${id("fr")})`} stroke={INK} strokeWidth="1.6" />
          <image href={flagUrl} x={s / 2 - 15} y={s - 4} width="30" height="18" preserveAspectRatio="xMidYMid slice" />
          <rect x={s / 2 - 15} y={s - 4} width="30" height="18" fill="none" stroke={INK} strokeWidth="1" />
        </g>
      )}
    </svg>
  );
}
