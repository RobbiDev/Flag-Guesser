// the research board

import { techApi, type Branch } from "../index";
import { Bar, KV, useDispatch, useGame } from "../../../ui/components";

const BRANCHES: Array<[Branch, string]> = [["industry", "Industry"], ["military", "Military"], ["society", "Society"], ["information", "Information"]];

export function TechPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = techApi.getState(game);
  if (!state) return <div className="muted">Research is off.</div>;
  const current = state.current ? techApi.byId[state.current] : null;
  return (
    <div>
      <KV k="Research" v={`${techApi.rate(game).toFixed(2)} points a day`} />
      <div className="row between small" style={{ marginTop: 4 }}><span className="muted">Federal research budget</span><span>${state.budget}M a year</span></div>
      <input type="range" min={0} max={200} step={5} value={state.budget} style={{ width: "100%" }} onChange={(e) => dispatch({ type: "tech/set_budget", value: Number(e.target.value) })} />
      {current && (
        <div className="card selected">
          <div className="row between"><span className="title">{current.name}</span><span className="small muted">{Math.round(state.progress)} / {techApi.cost(game, current)}</span></div>
          <Bar value={state.progress / techApi.cost(game, current)} />
          <div className="small muted">{current.description}</div>
        </div>
      )}
      {BRANCHES.map(([branch, label]) => (
        <div key={branch}>
          <h3>{label}</h3>
          {techApi.techs.filter((t) => t.branch === branch).map((t) => {
            const done = state.researched.includes(t.id);
            const open = techApi.available(game, t);
            return (
              <div key={t.id} className="row between small" style={{ padding: "3px 0", borderBottom: "1px solid var(--line)", opacity: done || open ? 1 : 0.45 }}>
                <span>
                  <span className={done ? "good" : ""}>{t.name}</span> <span className="faint">{t.year}</span>
                  {!done && !open && <span className="faint"> (needs {t.requires.map((r) => techApi.byId[r]?.name).join(", ")})</span>}
                </span>
                {done ? <span className="good">Done</span> : open ? (
                  <button className={`small ${state.current === t.id ? "primary" : ""}`} onClick={() => dispatch({ type: "tech/research", techId: t.id })}>
                    {state.current === t.id ? "Researching" : `Research (${techApi.cost(game, t)})`}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
      <div className="faint small" style={{ marginTop: 8 }}>Universities in your cities add research. Researching ahead of its time costs more.</div>
    </div>
  );
}
