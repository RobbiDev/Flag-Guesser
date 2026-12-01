// country flags for the inspector: simple drawings of the 1936 flags of the major countries, plain
// on purpose (no party symbols); every other country gets a banded flag in its map color

import type { ReactNode } from "react";
import { UsFlag } from "./kit";
import { politicalColor } from "./mapkit";

const W = 150, H = 100;
const h3 = (a: string, b: string, c: string) => <>{[a, b, c].map((f, i) => <rect key={i} y={(H / 3) * i} width={W} height={H / 3 + 0.3} fill={f} />)}</>;
const v3 = (a: string, b: string, c: string) => <>{[a, b, c].map((f, i) => <rect key={i} x={(W / 3) * i} width={W / 3 + 0.3} height={H} fill={f} />)}</>;
const h2 = (a: string, b: string) => <><rect width={W} height={H / 2} fill={a} /><rect y={H / 2} width={W} height={H / 2} fill={b} /></>;
const union = (x = 0, y = 0, w = W, h = H) => (
  <g transform={`translate(${x},${y}) scale(${w / W},${h / H})`}>
    <rect width={W} height={H} fill="#24356b" />
    <path d={`M0,0L${W},${H}M${W},0L0,${H}`} stroke="#f2efe6" strokeWidth="20" />
    <path d={`M0,0L${W},${H}M${W},0L0,${H}`} stroke="#b8302c" strokeWidth="7" />
    <path d={`M${W / 2},0V${H}M0,${H / 2}H${W}`} stroke="#f2efe6" strokeWidth="30" />
    <path d={`M${W / 2},0V${H}M0,${H / 2}H${W}`} stroke="#b8302c" strokeWidth="17" />
  </g>
);
const nordic = (bg: string, cross: string, inner?: string) => (
  <><rect width={W} height={H} fill={bg} /><path d={`M52,0V${H}M0,50H${W}`} stroke={cross} strokeWidth="22" />{inner && <path d={`M52,0V${H}M0,50H${W}`} stroke={inner} strokeWidth="10" />}</>
);

const FLAGS: Record<string, ReactNode> = {
  GBR: union(),
  FRA: v3("#2b3f84", "#f2efe6", "#c8333b"),
  ITA: v3("#2f8a4c", "#f2efe6", "#c8333b"),
  MEX: v3("#2f6e45", "#f2efe6", "#c3322f"),
  IRL: v3("#2f8a4c", "#f2efe6", "#e08a3a"),
  BEL: v3("#1c1c1c", "#f2c230", "#c8333b"),
  GER: h3("#1c1c1c", "#f2efe6", "#c8333b"),
  NLD: h3("#b8302c", "#f2efe6", "#2b4a8a"),
  HUN: h3("#c8333b", "#f2efe6", "#2f7a48"),
  BUL: h3("#f2efe6", "#2f8a4c", "#c8333b"),
  LIT: h3("#e8b828", "#2f7a48", "#b8302c"),
  EST: h3("#3a73b8", "#1c1c1c", "#f2efe6"),
  YUG: h3("#2b4a8a", "#f2efe6", "#c8333b"),
  ROM: v3("#2b4a8a", "#f2c230", "#c8333b"),
  ESP: h3("#c8333b", "#f2c230", "#6a3a7a"),
  AUS: h3("#c8333b", "#f2efe6", "#c8333b"),
  LAT: h3("#8a2a2e", "#f2efe6", "#8a2a2e"),
  POL: h2("#f2efe6", "#c8333b"),
  CZE: <><rect width={W} height={H / 2} fill="#f2efe6" /><rect y={H / 2} width={W} height={H / 2} fill="#c8333b" /><path d={`M0,0L${W * 0.5},${H / 2}L0,${H}Z`} fill="#24479a" /></>,
  JPN: <><rect width={W} height={H} fill="#f2efe6" /><circle cx={W / 2} cy={H / 2} r="30" fill="#c0302c" /></>,
  SOV: <><rect width={W} height={H} fill="#c3302a" /><path d="M24,14l3.5,10.5h11l-9,6.5 3.5,10.5-9-6.5-9,6.5 3.5-10.5-9-6.5h11z" fill="#f2c230" /></>,
  CHN: <><rect width={W} height={H} fill="#c3302a" /><rect width={W / 2} height={H / 2} fill="#1f3c88" /><circle cx={W / 4} cy={H / 4} r="11" fill="#f2efe6" /></>,
  CAN: <><rect width={W} height={H} fill="#c3302a" />{union(0, 0, W / 2, H / 2)}</>,
  AST: <><rect width={W} height={H} fill="#24356b" />{union(0, 0, W / 2, H / 2)}<circle cx="110" cy="70" r="8" fill="#f2efe6" /></>,
  NZL: <><rect width={W} height={H} fill="#24356b" />{union(0, 0, W / 2, H / 2)}<circle cx="112" cy="40" r="5" fill="#c3302a" /><circle cx="122" cy="68" r="5" fill="#c3302a" /></>,
  DEN: nordic("#c3302a", "#f2efe6"),
  NOR: nordic("#c3302a", "#f2efe6", "#24356b"),
  SWE: nordic("#2b5f9e", "#f2c230"),
  FIN: nordic("#f2efe6", "#2b5f9e"),
  SWI: <><rect width={W} height={H} fill="#c3302a" /><path d={`M${W / 2},28V72M${W / 2 - 22},50H${W / 2 + 22}`} stroke="#f2efe6" strokeWidth="13" /></>,
  TUR: <><rect width={W} height={H} fill="#c3302a" /><circle cx="56" cy="50" r="22" fill="#f2efe6" /><circle cx="63" cy="50" r="17.5" fill="#c3302a" /></>,
  BRA: <><rect width={W} height={H} fill="#2f8a4c" /><path d={`M${W / 2},10L${W - 14},50L${W / 2},90L14,50Z`} fill="#f2c230" /><circle cx={W / 2} cy={H / 2} r="19" fill="#24479a" /></>,
  ARG: h3("#7ab0dc", "#f2efe6", "#7ab0dc"),
  GRE: <>{Array.from({ length: 9 }, (_, i) => <rect key={i} y={(H / 9) * i} width={W} height={H / 9 + 0.3} fill={i % 2 ? "#f2efe6" : "#2b5f9e"} />)}<rect width="56" height="56" fill="#2b5f9e" /><path d="M28,0V56M0,28H56" stroke="#f2efe6" strokeWidth="11" /></>,
  PRT: <><rect width={W} height={H} fill="#c3302a" /><rect width="58" height={H} fill="#2f7a48" /><circle cx="58" cy="50" r="16" fill="#f2c230" /></>,
  EGY: <><rect width={W} height={H} fill="#2f7a48" /><circle cx="62" cy="50" r="22" fill="#f2efe6" /><circle cx="70" cy="50" r="18" fill="#2f7a48" /></>,
};

export function Flag({ id, className = "cflag" }: { id: string; className?: string }) {
  if (id === "USA") return <UsFlag className={className} />;
  const drawn = FLAGS[id];
  const color = politicalColor(id);
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {drawn ?? <>{h3(color, "#efe8d6", color)}</>}
      <rect width={W} height={H} fill="none" stroke="rgba(0,0,0,.35)" strokeWidth="3" />
    </svg>
  );
}
