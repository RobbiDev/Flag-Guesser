// big projects: propose, watch them get built

import { useState } from "react";
import { projectsApi } from "../index";
import { techApi } from "../../tech";
import { territoryApi } from "../../territory";
import { Bar, useDispatch, useGame } from "../../../ui/components";
import { money } from "../../../ui/format";

export function ProjectsPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const [stateId, setStateId] = useState("TN");
  const projects = projectsApi.getProjects(game);
  const live = projects.filter((p) => p.status === "building" || p.status === "awaiting_funding");
  return (
    <div>
      <h3>Under way</h3>
      {live.length === 0 && <div className="muted small">Nothing being built.</div>}
      {live.map((p) => (
        <div key={p.id} className="card">
          <div className="row between">
            <span className="title">{p.name}</span>
            <span className={p.status === "awaiting_funding" ? "warn small" : "muted small"}>{p.status === "awaiting_funding" ? "Waiting on Congress" : `${Math.round(p.progress * 100)}%`}</span>
          </div>
          <Bar value={p.progress} />
          <div className="small muted">
            {money(p.cost * (1 + p.overrun))}{p.overrun > 0 ? ` (was ${money(p.cost)})` : ""}. {p.scandal ? "Under investigation." : ""}
          </div>
          {p.status === "building" && <button className="small ghost" onClick={() => dispatch({ type: "projects/cancel", projectId: p.id })}>Cancel</button>}
        </div>
      ))}
      <h3>Start something</h3>
      <div className="row" style={{ marginBottom: 6 }}>
        <span className="small muted">Where:</span>
        <select value={stateId} onChange={(e) => setStateId(e.target.value)}>
          {territoryApi.getStates(game).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      {projectsApi.templates.map((t) => {
        const unlocked = techApi.isUnlocked(game, t.id);
        const allowed = t.national || !t.allowed || t.allowed.includes(stateId);
        return (
          <div key={t.id} className="card">
            <div className="row between">
              <span className="title">{t.national ? t.name : `${territoryApi.getStateName(game, stateId)} ${t.name}`}</span>
              <button className="small" disabled={!unlocked || !allowed} onClick={() => dispatch({ type: "projects/propose", templateId: t.id, stateId })}>
                Ask Congress
              </button>
            </div>
            <div className="small muted">{t.description}</div>
            <div className="small faint">{money(t.cost)} over {(t.days / 365).toFixed(1)} years. {!unlocked ? "Needs research first. " : ""}{!allowed ? "Can't be built in this state." : ""}</div>
          </div>
        );
      })}
      {projects.some((p) => p.status === "done") && <h3>Finished</h3>}
      {projects.filter((p) => p.status === "done").map((p) => <div key={p.id} className="small muted">{p.name}</div>)}
    </div>
  );
}
