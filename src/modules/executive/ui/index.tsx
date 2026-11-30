// the white house: you, your capital, the cabinet, pardons

import { useState } from "react";
import { executiveApi } from "../index";
import { departmentsApi } from "../../departments";
import { Bar, Explained, KV, useDispatch, useGame } from "../../../ui/components";
import { pct, signed } from "../../../ui/format";

export function CabinetPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const president = executiveApi.getPresident(game);
  const vp = executiveApi.getVicePresident(game);
  const capital = executiveApi.explainCapital(game);
  const pardons = executiveApi.getPardonRequests(game);
  return (
    <div>
      <KV k="President" v={`${president?.name} (${president?.party}), ${president?.age}`} />
      <KV k="Vice President" v={`${vp?.name}, ${vp?.age}`} />
      <KV k="Political capital" v={executiveApi.getCapital(game).toFixed(0)} />
      <Explained label="Capital per month" value={`+${capital.value.toFixed(1)}`} modifiers={capital.modifiers} format={(v) => signed(v)} />
      {pardons.length > 0 && (
        <>
          <h3>Pardon requests</h3>
          {pardons.map((p) => (
            <div key={p.id} className="card">
              <div className="small">{p.text}</div>
              <div className="row" style={{ marginTop: 6 }}>
                <button className="small" onClick={() => dispatch({ type: "executive/pardon", requestId: p.id })}>Pardon</button>
                <button className="small ghost" onClick={() => dispatch({ type: "executive/deny_pardon", requestId: p.id })}>Deny</button>
              </div>
            </div>
          ))}
        </>
      )}
      <h3>The cabinet</h3>
      {departmentsApi.getDepartments(game).map((dept) => <DepartmentCard key={dept.id} id={dept.id} />)}
      <h3>Briefings</h3>
      {departmentsApi.getBriefings(game).slice(-6).reverse().map((b, i) => <div key={i} className="small muted" style={{ marginBottom: 4 }}>{b.text}</div>)}
    </div>
  );
}

function DepartmentCard({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [open, setOpen] = useState(false);
  const dept = departmentsApi.getDepartment(game, id)!;
  const info = departmentsApi.infoById[id];
  const eff = departmentsApi.explainEfficiency(game, id);
  const toggle = (priorityId: string) => {
    const has = dept.priorities.includes(priorityId);
    const next = has ? dept.priorities.filter((p) => p !== priorityId) : [...dept.priorities, priorityId].slice(-3);
    if (next.length) dispatch({ type: "departments/set_priorities", deptId: id, priorities: next });
  };
  return (
    <div className={`card ${open ? "selected" : ""}`}>
      <div className="row between" style={{ cursor: "pointer" }} onClick={() => setOpen(!open)}>
        <span className="title">{info.name}</span>
        <span className={dept.vacant ? "bad" : "muted"}>{dept.vacant ? "VACANT" : dept.secretary.name}</span>
      </div>
      <Bar value={eff.value} tone={eff.value < 0.4 ? "bad" : eff.value > 0.7 ? "good" : ""} />
      {open && (
        <div style={{ marginTop: 6 }}>
          {!dept.vacant && (
            <div className="small muted">
              {info.title}, age {dept.secretary.age}. Skill {dept.secretary.skill}, loyalty {pct(dept.secretary.loyalty, 0)}, ambition {pct(dept.secretary.ambition, 0)}
              {dept.secretary.traits.length ? `. ${dept.secretary.traits.join(", ")}` : ""}
            </div>
          )}
          <Explained label="Efficiency" value={pct(eff.value, 0)} modifiers={eff.modifiers} format={(v) => signed(v * 100, 0)} />
          <KV k="Morale / corruption" v={`${pct(dept.morale, 0)} / ${pct(dept.corruption, 0)}`} />
          <h4>Priorities (pick up to 3)</h4>
          {info.priorities.map((p) => (
            <label key={p.id} className="row small" style={{ cursor: "pointer", padding: "2px 0" }}>
              <input type="checkbox" checked={dept.priorities.includes(p.id)} onChange={() => toggle(p.id)} />
              {p.label}
            </label>
          ))}
          {!dept.vacant && (
            <button className="small danger" style={{ marginTop: 6 }} onClick={() => dispatch({ type: "departments/fire", deptId: id })}>Ask for resignation</button>
          )}
          {dept.vacant && (
            <>
              <h4>Candidates</h4>
              {dept.pendingConfirmation && <div className="small warn">Waiting on the Senate to confirm.</div>}
              {dept.candidates.map((c) => (
                <div key={c.id} className="row between small" style={{ padding: "3px 0" }}>
                  <span>{c.name}, {c.age}. Skill {c.skill}, {c.ideology < -0.2 ? "liberal" : c.ideology > 0.2 ? "conservative" : "moderate"}</span>
                  <button className="small" disabled={!!dept.pendingConfirmation} onClick={() => dispatch({ type: "departments/nominate", deptId: id, candidateId: c.id })}>Nominate</button>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
