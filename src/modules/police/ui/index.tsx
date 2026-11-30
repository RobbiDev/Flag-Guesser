// police: the national style, federal forces, and a state's own force

import { policeApi, type PoliceStyle } from "../index";
import { territoryApi } from "../../territory";
import { KV, useDispatch, useGame } from "../../../ui/components";
import { pct } from "../../../ui/format";

export function PolicePanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = policeApi.getState(game);
  if (!state) return <div className="muted">Police module is off.</div>;
  const worst = territoryApi.getStates(game).map((s) => ({ s, f: state.states[s.id] })).filter((x) => x.f).sort((a, b) => b.f.corruption - a.f.corruption).slice(0, 6);
  return (
    <div>
      <h4>Policing style</h4>
      {(Object.keys(policeApi.styles) as PoliceStyle[]).map((style) => (
        <label key={style} className="row small" style={{ padding: "3px 0", cursor: "pointer" }}>
          <input type="radio" checked={state.style === style} onChange={() => dispatch({ type: "police/set_style", style })} />
          <span><b>{policeApi.styles[style].label}.</b> <span className="muted">{policeApi.styles[style].description}</span></span>
        </label>
      ))}
      <h4>Federal law enforcement</h4>
      <div className="row between small"><span className="muted">Budget</span><span>${state.federal.budget}M a year</span></div>
      <input type="range" min={0} max={200} step={5} value={state.federal.budget} style={{ width: "100%" }} onChange={(e) => dispatch({ type: "police/set_federal", field: "budget", value: Number(e.target.value) })} />
      <div className="row between small"><span className="muted">Training</span><span>{pct(state.federal.training, 0)}</span></div>
      <input type="range" min={0} max={1} step={0.05} value={state.federal.training} style={{ width: "100%" }} onChange={(e) => dispatch({ type: "police/set_federal", field: "training", value: Number(e.target.value) })} />
      <div className="row between small"><span className="muted">Equipment</span><span>{pct(state.federal.equipment, 0)}</span></div>
      <input type="range" min={0} max={1} step={0.05} value={state.federal.equipment} style={{ width: "100%" }} onChange={(e) => dispatch({ type: "police/set_federal", field: "equipment", value: Number(e.target.value) })} />
      <h4>Most corrupt state forces</h4>
      {worst.map(({ s, f }) => (
        <div key={s.id} className="row between small" style={{ padding: "2px 0" }}>
          <span>{s.name} <span className="faint">chief {f.chief.name}</span></span>
          <span className="row"><span className={f.corruption > 0.35 ? "bad" : ""}>{pct(f.corruption, 0)}</span><button className="small" onClick={() => dispatch({ type: "police/purge", stateId: s.id })}>Purge</button></span>
        </div>
      ))}
    </div>
  );
}

export function StatePoliceSection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const force = policeApi.getStateForce(game, id);
  if (!force) return null;
  return (
    <div>
      <KV k="Chief" v={force.chief.name} />
      <KV k="Corruption" v={pct(force.corruption, 0)} tone={force.corruption > 0.35 ? "bad" : ""} />
      <KV k="Strength" v={pct(Math.min(1, policeApi.strength(game, id)), 0)} />
      <div className="row between small"><span className="muted">State police funding</span><span>level {force.budget}</span></div>
      <input type="range" min={0} max={5} step={1} value={force.budget} style={{ width: "100%" }} onChange={(e) => dispatch({ type: "police/set_state_budget", stateId: id, value: Number(e.target.value) })} />
      <div className="row" style={{ gap: 4 }}>
        <button className="small" onClick={() => dispatch({ type: "police/purge", stateId: id })}>Purge (3 PC)</button>
        <button className="small ghost" onClick={() => dispatch({ type: "police/replace_chief", stateId: id })}>Replace the chief</button>
      </div>
    </div>
  );
}
