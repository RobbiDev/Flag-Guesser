// courts and prisons: the death penalty, conditions, and the dark options

import { justiceApi, type CapitalCrime } from "../index";
import { regimeApi } from "../../regime";
import { GROUP_IDS } from "../../policy";
import { Bar, KV, useDispatch, useGame } from "../../../ui/components";
import { pct } from "../../../ui/format";

export function JusticePanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = justiceApi.getState(game);
  if (!state) return <div className="muted">Justice module is off.</div>;
  const inmates = justiceApi.inmates(game) + state.politicalPrisoners;
  const dictator = regimeApi.isDictatorship(game);
  const dp = state.deathPenalty;
  const toggleCrime = (crime: CapitalCrime) => {
    const crimes = dp.crimes.includes(crime) ? dp.crimes.filter((c) => c !== crime) : [...dp.crimes, crime];
    dispatch({ type: "justice/set_death_penalty", enabled: dp.enabled, crimes });
  };
  return (
    <div>
      <h4>The death penalty</h4>
      <label className="row small" style={{ cursor: "pointer" }}>
        <input type="checkbox" checked={dp.enabled} onChange={(e) => dispatch({ type: "justice/set_death_penalty", enabled: e.target.checked })} />
        In force {dp.states.length ? `in ${dp.states.length} states` : "nationwide"}
      </label>
      <div className="row wrap" style={{ gap: 8, marginTop: 4 }}>
        {justiceApi.crimes.map((crime) => (
          <label key={crime} className="row small" style={{ cursor: "pointer" }}>
            <input type="checkbox" checked={dp.crimes.includes(crime)} disabled={!dp.enabled} onChange={() => toggleCrime(crime)} /> {crime}
          </label>
        ))}
      </div>
      <h4>Prisons</h4>
      <KV k="Inmates" v={`${Math.round(inmates)}K in ${state.prisonCapacity}K beds`} tone={inmates > state.prisonCapacity ? "bad" : ""} />
      <Bar value={inmates / Math.max(1, state.prisonCapacity)} tone={inmates > state.prisonCapacity ? "bad" : ""} />
      <div className="row between small" style={{ marginTop: 4 }}><span className="muted">Conditions</span><span>{state.conditions < 0.3 ? "Brutal" : state.conditions < 0.6 ? "Hard" : "Humane"}</span></div>
      <input type="range" min={0} max={1} step={0.05} value={state.conditions} style={{ width: "100%" }} onChange={(e) => dispatch({ type: "justice/set_conditions", value: Number(e.target.value) })} />
      <label className="row small" style={{ cursor: "pointer" }}>
        <input type="checkbox" checked={state.labor} onChange={(e) => dispatch({ type: "justice/set_labor", on: e.target.checked })} /> Prison labor programs
      </label>
      <button className="small" style={{ marginTop: 6 }} onClick={() => dispatch({ type: "justice/build_prison" })}>Build a federal prison ($30M)</button>
      <h4>Political prisoners</h4>
      {!dictator ? (
        <div className="small faint">Only possible in a dictatorship. In a democracy, the courts would never allow it.</div>
      ) : (
        <>
          <KV k="Held" v={`${state.politicalPrisoners}K`} />
          <KV k="Martyrs' pull" v={pct(state.martyrs, 0)} tone={state.martyrs > 0.3 ? "bad" : ""} />
          <div className="small faint">Arrests scare people quiet for a while. The jailed and the dead become symbols, the world turns away, and sanctions follow.</div>
          <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
            {GROUP_IDS.map((g) => <button key={g} className="small danger" onClick={() => dispatch({ type: "justice/arrest_dissidents", group: g })}>Arrest {g.replace(/_/g, " ")} leaders</button>)}
          </div>
          <div className="row" style={{ gap: 4, marginTop: 6 }}>
            <button className="small" onClick={() => dispatch({ type: "justice/release_prisoners" })}>Amnesty</button>
            <button className="small danger" disabled={state.politicalPrisoners <= 0} onClick={() => { if (window.confirm("Order executions? The world will not forget this.")) dispatch({ type: "justice/execute_prisoners" }); }}>Executions</button>
          </div>
        </>
      )}
    </div>
  );
}
