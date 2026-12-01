// public works: each project with a progress bar and what it does, then new ones to start

import { useState } from "react";
import { projectsApi } from "../index";
import { techApi } from "../../tech";
import { territoryApi } from "../../territory";
import { useDispatch, useGame } from "../../../ui/components";
import { Bar3, Card2, Empty, H, Stamp, TONE } from "../../../ui/kit";
import { money } from "../../../ui/format";

export function ProjectsPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const [stateId, setStateId] = useState("TN");
  const projects = projectsApi.getProjects(game);
  const live = projects.filter((p) => p.status === "building" || p.status === "awaiting_funding");
  const done = projects.filter((p) => p.status === "done");
  return (
    <div>
      <H sub={`${live.length} under way`}>Being built</H>
      {live.length === 0 && <Empty>Nothing being built. Start a project below.</Empty>}
      {live.map((p) => (
        <Card2 key={p.id}>
          <Bar3 label={p.name} value={p.progress} text={p.status === "awaiting_funding" ? "Waiting" : `${Math.round(p.progress * 100)}%`} color={TONE.brass} />
          <div className="lawc">
            <small className="mini">
              {money(p.cost * (1 + p.overrun))}{p.overrun > 0 ? `, was ${money(p.cost)}` : ""}. {p.status === "awaiting_funding" ? "Congress has to fund it first." : p.scandal ? "Under investigation." : "On schedule."}
            </small>
            {p.status === "building" && <button className="pbtn" onClick={() => dispatch({ type: "projects/cancel", projectId: p.id })}>Cancel</button>}
          </div>
        </Card2>
      ))}
      <H sub="Congress has to fund each one">Start something</H>
      <div className="row" style={{ marginBottom: 4 }}>
        <span className="mini">Where</span>
        <select value={stateId} onChange={(e) => setStateId(e.target.value)}>
          {territoryApi.getStates(game).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      {projectsApi.templates.map((t) => {
        const unlocked = techApi.isUnlocked(game, t.id);
        const allowed = t.national || !t.allowed || t.allowed.includes(stateId);
        return (
          <Card2 key={t.id}>
            <div className="lawc">
              <div>
                <b>{t.national ? t.name : `${territoryApi.getStateName(game, stateId)} ${t.name}`}</b>
                <small>{t.description} {money(t.cost)} over {(t.days / 365).toFixed(1)} years.</small>
              </div>
              {!unlocked ? <Stamp tone="black">Needs research</Stamp> : !allowed ? <Stamp tone="black">Not here</Stamp> : (
                <button className="pbtn" onClick={() => dispatch({ type: "projects/propose", templateId: t.id, stateId })}>Ask Congress</button>
              )}
            </div>
          </Card2>
        );
      })}
      {done.length > 0 && <H sub={`${done.length} finished`}>Built</H>}
      {done.map((p) => (
        <Card2 key={p.id}><div className="lawc"><div><b>{p.name}</b></div><Stamp tone="blue">Done</Stamp></div></Card2>
      ))}
    </div>
  );
}
export { projectAlerts } from "./alerts";
