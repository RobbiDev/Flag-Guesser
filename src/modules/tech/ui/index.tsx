// research, hoi style: the drawer lists the research slots, each with what it's working on and how
// long it has left. click a slot (empty or busy) and the tech tree opens over the map: years across
// the top, a band for each branch, lines from each tech to what it leads to. pick a tech and it goes
// in that slot. the research budget lives in the budget, not here.

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { techApi, type Branch, type Tech } from "../index";
import { useDispatch, useGame } from "../../../ui/components";
import { Icon, type IconName } from "../../../ui/kit";

const BRANCHES: Array<[Branch, string, IconName]> = [
  ["industry", "Industry", "mbriefcase"],
  ["military", "Military", "military"],
  ["society", "Society", "people"],
  ["information", "Information", "intel"],
];
const COL = 196, NODE_W = 168, NODE_H = 46, LANE = 58, PAD_X = 24, BAND_GAP = 30, HEAD = 34;

export function TechPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const [tree, setTree] = useState<number | null>(null);
  const state = techApi.getState(game);
  if (!state) return <p className="empty">Research is off.</p>;
  const slots = techApi.slots(game);
  const free = techApi.maxSlots - slots.length;
  return (
    <div className="rslots">
      <div className="rs-rate">
        <span><b>{techApi.rate(game).toFixed(2)}</b> points a day in every slot</span>
        <span>{state.researched.length} of {techApi.techs.length} researched</span>
      </div>
      {slots.map((slot, i) => {
        const tech = slot.techId ? techApi.byId[slot.techId] : null;
        const share = tech ? slot.progress / techApi.cost(game, tech) : 0;
        return (
          <button key={i} className={`rslot ${tech ? "" : "empty"}`} onClick={() => setTree(i)}>
            <span className="rslot-ic"><Icon name={tech ? BRANCHES.find(([b]) => b === tech.branch)?.[2] ?? "research" : "research"} /></span>
            <span className="rslot-main">
              <b>{tech ? tech.name : "Pick a technology to research"}</b>
              <small>{tech ? `${tech.year} · ${BRANCHES.find(([b]) => b === tech.branch)?.[1]}` : `Slot ${i + 1} is idle`}</small>
              <i className="rslot-bar"><em style={{ width: `${Math.round(share * 100)}%` }} /></i>
            </span>
            {tech && <span className="rslot-days">{techApi.daysLeft(game, tech, slot.progress)} days</span>}
          </button>
        );
      })}
      {free > 0 && <p className="rs-more">Build research labs (state buildings) or a national research center to open more slots, up to {techApi.maxSlots}.</p>}
      {tree !== null && createPortal(<TechTree slot={tree} onClose={() => setTree(null)} onPick={(techId) => { dispatch({ type: "tech/research", techId, slot: tree }); setTree(null); }} />, document.body)}
    </div>
  );
}

// ---------- the tree ----------
function useLayout() {
  return useMemo(() => {
    const years = [...new Set(techApi.techs.map((t) => t.year))].sort((a, b) => a - b);
    const xOf = (y: number) => PAD_X + years.indexOf(y) * COL;
    const pos = new Map<string, { x: number; y: number }>();
    const bands: Array<{ branch: Branch; name: string; top: number; height: number }> = [];
    let top = HEAD;
    for (const [branch, name] of BRANCHES) {
      const techs = techApi.techs.filter((t) => t.branch === branch).sort((a, b) => a.year - b.year || a.name.localeCompare(b.name));
      // lanes: a tech follows its first prerequisite's lane when there's room, else opens a new one
      const laneEnd: number[] = [], laneOf = new Map<string, number>();
      for (const t of techs) {
        const x = xOf(t.year);
        let lane = -1;
        const pre = t.requires.find((r) => laneOf.has(r));
        if (pre !== undefined && laneEnd[laneOf.get(pre)!] < x) lane = laneOf.get(pre)!;
        if (lane < 0) lane = laneEnd.findIndex((end) => end < x);
        if (lane < 0) lane = laneEnd.length;
        laneEnd[lane] = x + NODE_W;
        laneOf.set(t.id, lane);
        pos.set(t.id, { x, y: top + 26 + lane * LANE });
      }
      const height = 26 + Math.max(1, laneEnd.length) * LANE;
      bands.push({ branch, name, top, height });
      top += height + BAND_GAP;
    }
    return { years, xOf, pos, bands, width: PAD_X * 2 + years.length * COL, height: top };
  }, []);
}

function TechTree({ slot, onClose, onPick }: { slot: number; onClose: () => void; onPick: (techId: string) => void }) {
  const game = useGame();
  const state = techApi.getState(game)!;
  const slots = techApi.slots(game);
  const layout = useLayout();
  const [hover, setHover] = useState<Tech | null>(null);
  const status = (t: Tech) => (state.researched.includes(t.id) ? "done" : slots.some((s) => s.techId === t.id) ? "now" : techApi.available(game, t) ? "open" : "locked");
  const info = hover ?? (slots[slot]?.techId ? techApi.byId[slots[slot].techId!] : null);
  return (
    <div className="ttree" role="dialog" aria-label="Technology tree" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tt-sheet">
        <div className="tt-head">
          <b>Research slot {slot + 1}</b>
          <span>Pick a technology. Gold ones are open now; grey ones need what leads to them.</span>
          <button className="tt-x" onClick={onClose}>Close</button>
        </div>
        <div className="tt-scroll">
          <div className="tt-canvas" style={{ width: layout.width, height: layout.height }}>
            {layout.years.map((y) => <div key={y} className="tt-year" style={{ left: layout.xOf(y), width: NODE_W }}>{y}</div>)}
            {layout.bands.map((b) => <div key={b.branch} className="tt-band" style={{ top: b.top, height: b.height }}><span>{b.name}</span></div>)}
            <svg width={layout.width} height={layout.height} aria-hidden="true">
              {techApi.techs.flatMap((t) => t.requires.map((r) => {
                const a = layout.pos.get(r), b = layout.pos.get(t.id);
                if (!a || !b) return null;
                // elbow lines, like hoi: out of the right side, across, into the left side
                const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x, y2 = b.y + NODE_H / 2, mx = x2 - 12;
                return <path key={`${r}-${t.id}`} d={`M${x1},${y1}H${mx}V${y2}H${x2}`} className={state.researched.includes(r) ? "lit" : ""} />;
              }))}
            </svg>
            {techApi.techs.map((t) => {
              const p = layout.pos.get(t.id)!, st = status(t);
              const inSlot = slots.findIndex((s) => s.techId === t.id);
              return (
                <button key={t.id} className={`tt-node ${st}`} style={{ left: p.x, top: p.y, width: NODE_W, height: NODE_H }}
                  disabled={st === "done" || st === "locked"} onMouseEnter={() => setHover(t)} onMouseLeave={() => setHover(null)}
                  onClick={() => (st === "open" || st === "now") && onPick(t.id)}>
                  <b>{t.name}</b>
                  <small>{st === "done" ? "Researched" : st === "now" ? `In slot ${inSlot + 1}` : `${techApi.daysLeft(game, t)} days`}</small>
                </button>
              );
            })}
          </div>
        </div>
        {info && (
          <div className="tt-info">
            <b>{info.name}</b>
            <span>{info.description}</span>
            <span className="tt-fx">{info.effects.map(effectText).join(" · ")}</span>
            {info.requires.length > 0 && <span className="tt-needs">Needs {info.requires.map((r) => techApi.byId[r]?.name).join(", ")}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

function effectText(e: Tech["effects"][number]): string {
  const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;
  switch (e.kind) {
    case "growth": return `Growth ${e.value > 0 ? "+" : ""}${(e.value * 100).toFixed(2)} pts a year`;
    case "capacity": return `${e.good.replace(/_/g, " ")} output ${pct(e.value)}`;
    case "approval": return `${e.group ? e.group.replace(/_/g, " ") : "everyone's"} approval ${e.value > 0 ? "+" : ""}${e.value}`;
    case "bonus": return `${e.key.replace(/_/g, " ")} ${pct(e.value)}`;
    case "unlock": return `unlocks ${e.key.replace(/_/g, " ")}`;
  }
}
export { techAlerts } from "./alerts";
