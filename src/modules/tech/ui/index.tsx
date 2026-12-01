// the research screen: a full-screen tech tree. a column per branch, techs placed down the column by
// the year they really came along, lines to what they need. click a tech to see it, research it
// from the details card. the research budget and the current project sit on top.

import { useMemo, useState } from "react";
import { techApi, type Branch } from "../index";
import { useDispatch, useGame } from "../../../ui/components";
import { ArcGauge, Slider } from "../../../ui/kit";

const BRANCHES: Array<[Branch, string, string]> = [
  ["industry", "Industry", "Factories, fuel and power"],
  ["military", "Military", "Weapons and doctrine"],
  ["society", "Society", "Medicine, schools and welfare"],
  ["information", "Information", "Radio, codes and computing"],
];
const COL_W = 250, NODE_W = 214, NODE_H = 56, ROW_H = 76, TOP = 18;

export function TechPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = techApi.getState(game);
  const [picked, setPicked] = useState<string | null>(null);
  // lay the tree out once: down each column by year, one row per tech, and never above what it needs
  const layout = useMemo(() => {
    const pos = new Map<string, { x: number; y: number; row: number }>();
    BRANCHES.forEach(([branch], col) => {
      let last = -1;
      for (const t of techApi.techs.filter((q) => q.branch === branch).sort((a, b) => a.year - b.year || a.name.localeCompare(b.name))) {
        const needs = t.requires.map((r) => pos.get(r)?.row ?? -1);
        const row = Math.max(last + 1, ...needs.map((n) => n + 1));
        last = row;
        pos.set(t.id, { x: col * COL_W + (COL_W - NODE_W) / 2, y: TOP + row * ROW_H, row });
      }
    });
    const height = Math.max(...[...pos.values()].map((p) => p.y)) + NODE_H + 24;
    return { pos, height };
  }, []);
  if (!state) return <p className="empty">Research is off.</p>;
  const current = state.current ? techApi.byId[state.current] : null;
  const share = current ? state.progress / techApi.cost(game, current) : 0;
  const rate = techApi.rate(game);
  const sel = picked ? techApi.byId[picked] : current;
  const status = (id: string) => (state.researched.includes(id) ? "done" : state.current === id ? "now" : techApi.available(game, techApi.byId[id]) ? "open" : "locked");
  return (
    <div className="research">
      <div className="rs-top">
        <div className="rs-now">
          <div className="rs-gauge"><ArcGauge value={share} label={current ? "IN PROGRESS" : "NOTHING CHOSEN"} /></div>
          <div>
            <b>{current?.name ?? "Pick something to research"}</b>
            <span>{current ? `${Math.round(share * 100)}% · about ${Math.max(1, Math.ceil((techApi.cost(game, current) - state.progress) / Math.max(0.01, rate)))} days left` : "Click any open tech in the tree"}</span>
            <span>{rate.toFixed(2)} points a day · {state.researched.length} of {techApi.techs.length} researched</span>
          </div>
        </div>
        <div className="rs-budget">
          <Slider label="Research budget" value={state.budget} min={0} max={200} step={5} text={`$${state.budget}M a year`} onChange={(value) => dispatch({ type: "tech/set_budget", value })} />
          <small>Universities in your cities add research. Researching ahead of its time costs more.</small>
        </div>
      </div>
      <div className="rs-body">
        <div className="rs-tree">
          <div className="rs-heads">
            {BRANCHES.map(([b, name, note]) => <div key={b} style={{ width: COL_W }}><b>{name}</b><small>{note}</small></div>)}
          </div>
          <div className="rs-canvas" style={{ width: COL_W * BRANCHES.length, height: layout.height }}>
            <svg width={COL_W * BRANCHES.length} height={layout.height} aria-hidden="true">
              {techApi.techs.flatMap((t) => t.requires.map((r) => {
                const a = layout.pos.get(r), b = layout.pos.get(t.id);
                if (!a || !b) return null;
                const x1 = a.x + NODE_W / 2, y1 = a.y + NODE_H, x2 = b.x + NODE_W / 2, y2 = b.y, my = (y1 + y2) / 2;
                const lit = state.researched.includes(r);
                return <path key={`${r}-${t.id}`} d={`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`} className={lit ? "lit" : ""} />;
              }))}
            </svg>
            {techApi.techs.map((t) => {
              const p = layout.pos.get(t.id)!, st = status(t.id);
              return (
                <button key={t.id} className={`rs-node ${st} ${sel?.id === t.id ? "sel" : ""}`} style={{ left: p.x, top: p.y, width: NODE_W, height: NODE_H }} onClick={() => setPicked(t.id)}>
                  <b>{t.name}<span className="rs-y">{t.year}</span></b>
                  <small>{st === "done" ? "Researched" : st === "now" ? `${Math.round(share * 100)}% done` : st === "open" ? `${techApi.cost(game, t)} points` : `Needs ${t.requires.map((r) => techApi.byId[r]?.name).join(", ")}`}</small>
                  {st === "now" && <i style={{ width: `${Math.round(share * 100)}%` }} />}
                </button>
              );
            })}
          </div>
        </div>
        {sel && (
          <aside className="rs-detail paper">
            <span className="rs-branch">{BRANCHES.find(([b]) => b === sel.branch)?.[1]} · {sel.year}</span>
            <h3>{sel.name}</h3>
            <p>{sel.description}</p>
            <div className="rs-effects">
              {sel.effects.map((e, i) => <span key={i}>{effectText(e)}</span>)}
            </div>
            {sel.requires.length > 0 && <p className="rs-needs">Needs: {sel.requires.map((r) => techApi.byId[r]?.name).join(", ")}</p>}
            {status(sel.id) === "done" ? <div className="rs-state">Researched</div>
              : status(sel.id) === "now" ? <div className="rs-state">In progress, {Math.round(share * 100)}%</div>
              : status(sel.id) === "open" ? <button className="pbtn rs-go" onClick={() => dispatch({ type: "tech/research", techId: sel.id })}>Research this<small>{techApi.cost(game, sel)} points</small></button>
              : <div className="rs-state locked">Locked</div>}
          </aside>
        )}
      </div>
    </div>
  );
}

function effectText(e: (typeof techApi.techs)[number]["effects"][number]): string {
  const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;
  switch (e.kind) {
    case "growth": return `Economic growth ${v2(e.value * 100)} pts a year`;
    case "capacity": return `${e.good.replace(/_/g, " ")} output ${pct(e.value)}`;
    case "approval": return `${e.group ? e.group.replace(/_/g, " ") : "Everyone's"} approval ${e.value > 0 ? "+" : ""}${e.value}`;
    case "bonus": return `${e.key.replace(/_/g, " ")} ${pct(e.value)}`;
    case "unlock": return `Unlocks ${e.key.replace(/_/g, " ")}`;
  }
}
const v2 = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
