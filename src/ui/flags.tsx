// country flags. most come from public/flags (svg files keyed by today's two-letter code) where the
// flag flown in 1936 is the one used today. where it isn't (a different regime since), the 1936 flag
// is drawn here, kept plain on purpose: no party emblems. anything else gets a plain flag in its map color.

import { useState, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { politicalColor } from "./mapkit";

// our country id -> the svg file, for flags that are the same now as in 1936
const FILE: Record<string, string> = {
  USA: "us", GBR: "gb", FRA: "fr", ITA: "it", JPN: "jp", CHN: "tw", MEX: "mx", AST: "au", NZL: "nz", IRL: "ie", PRT: "pt",
  BEL: "be", NLD: "nl", LUX: "lu", SWI: "ch", AUS: "at", CZE: "cz", POL: "pl", HUN: "hu", ROM: "ro", BUL: "bg", GRE: "gr",
  ALB: "al", TUR: "tr", DEN: "dk", NOR: "no", SWE: "se", FIN: "fi", EST: "ee", LAT: "lv", LIT: "lt", AND: "ad", LIB: "lr",
  SAU: "sa", YEM: "ye", OMN: "om", NEP: "np", BHU: "bt", MON: "mn", SIA: "th", BRA: "br", ARG: "ar", CHL: "cl", PER: "pe",
  COL: "co", VEN: "ve", ECU: "ec", BOL: "bo", PAR: "py", URU: "uy", CUB: "cu", HAI: "ht", DOM: "do", GUA: "gt", HON: "hn",
  SAL: "sv", NIC: "ni", COS: "cr", PAN: "pa",
};

const W = 150, H = 100;
const h3 = (a: string, b: string, c: string) => <>{[a, b, c].map((f, i) => <rect key={i} y={(H / 3) * i} width={W} height={H / 3 + 0.3} fill={f} />)}</>;
const v3 = (a: string, b: string, c: string) => <>{[a, b, c].map((f, i) => <rect key={i} x={(W / 3) * i} width={W / 3 + 0.3} height={H} fill={f} />)}</>;
const union = (w: number, h: number) => (
  <g transform={`scale(${w / W},${h / H})`}>
    <rect width={W} height={H} fill="#012169" />
    <path d={`M0,0L${W},${H}M${W},0L0,${H}`} stroke="#fff" strokeWidth="20" />
    <path d={`M0,0L${W},${H}M${W},0L0,${H}`} stroke="#c8102e" strokeWidth="7" />
    <path d={`M${W / 2},0V${H}M0,${H / 2}H${W}`} stroke="#fff" strokeWidth="30" />
    <path d={`M${W / 2},0V${H}M0,${H / 2}H${W}`} stroke="#c8102e" strokeWidth="17" />
  </g>
);

// the 1936 flags of countries whose flag has changed since
const DRAWN: Record<string, ReactNode> = {
  GER: h3("#000", "#fff", "#dd0000"), // the black, white and red tricolor
  SOV: <><rect width={W} height={H} fill="#cc0000" /><path d="M22,12l3.6,11h11.4l-9.3,6.8 3.6,11-9.3-6.8-9.3,6.8 3.6-11-9.3-6.8h11.4z" fill="#ffd700" /></>,
  CAN: <><rect width={W} height={H} fill="#c8102e" />{union(W / 2, H / 2)}</>, // the red ensign
  ESP: h3("#c60b1e", "#ffc400", "#6a2c70"), // the republic's tricolor
  ETH: h3("#078930", "#fcdd09", "#da121a"),
  EGY: <><rect width={W} height={H} fill="#007a3d" /><circle cx="68" cy="50" r="24" fill="#fff" /><circle cx="76" cy="50" r="20" fill="#007a3d" /></>,
  ZAF: <>{h3("#ff7f00", "#fff", "#012169")}</>, // the 1928 orange, white and blue
  IRN: h3("#239f40", "#fff", "#da0000"),
  IRQ: <>{h3("#000", "#fff", "#007a3d")}<path d={`M0,0L48,${H / 3}V${(H * 2) / 3}L0,${H}Z`} fill="#ce1126" /></>,
  AFG: v3("#000", "#be0000", "#007a36"),
  YUG: h3("#0c4076", "#fff", "#c6363c"),
  TIB: <><rect width={W} height={H} fill="#c8102e" /><path d={`M${W / 2},${H}L0,30V0H${W}V30Z`} fill="#002e6d" opacity=".55" /><circle cx={W / 2} cy="62" r="16" fill="#ffd700" /></>,
  NFL: <><rect width={W} height={H} fill="#c8102e" />{union(W / 2, H / 2)}</>,
};

// the file for a country's flag, or null when it's drawn here (the map draws a plain flag in its color then)
export function flagUrl(id: string): string | null {
  const file = FILE[id];
  return file ? `${import.meta.env.BASE_URL}flags/${file}.svg` : null;
}

// an image url for any flag, drawn ones too (as an svg data url), for canvases like the map's poles
const drawnUrls = new Map<string, string>();
export function flagImageUrl(id: string): string {
  const file = flagUrl(id);
  if (file) return file;
  let url = drawnUrls.get(id);
  if (!url) {
    const color = politicalColor(id);
    const svg = renderToStaticMarkup(<svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} width={W} height={H} preserveAspectRatio="none">{DRAWN[id] ?? h3(color, "#efe8d6", color)}</svg>);
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    drawnUrls.set(id, url);
  }
  return url;
}

export function Flag({ id, className = "cflag" }: { id: string; className?: string }) {
  const file = FILE[id];
  // a file that fails to load (offline, an old cache) falls back to the drawn flag, never a broken image
  const [failed, setFailed] = useState<string | null>(null);
  if (file && failed !== id) return <img className={className} src={`${import.meta.env.BASE_URL}flags/${file}.svg`} alt="" draggable={false} onError={() => setFailed(id)} />;
  const color = politicalColor(id);
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      {DRAWN[id] ?? h3(color, "#efe8d6", color)}
    </svg>
  );
}
