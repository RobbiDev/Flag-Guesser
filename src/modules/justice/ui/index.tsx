// courts and prisons: the death penalty, conditions, and the dark options

import { justiceApi, type CapitalCrime } from "../index";
import { regimeApi } from "../../regime";
import { GROUP_IDS } from "../../policy";
import { useDispatch, useGame } from "../../../ui/components";
import { Bar3, H, Slider, Stamp, TONE } from "../../../ui/kit";
import { pct } from "../../../ui/format";

export function JusticePanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = justiceApi.getState(game);
  if (!state) return <p className="empty">Justice module is off.</p>;
  const inmates = justiceApi.inmates(game) + state.politicalPrisoners;
  const dictator = regimeApi.isDictatorship(game);
  const dp = state.deathPenalty;
  const toggleCrime = (crime: CapitalCrime) => {
    const crimes = dp.crimes.includes(crime) ? dp.crimes.filter((c) => c !== crime) : [...dp.crimes, crime];
    dispatch({ type: "justice/set_death_penalty", enabled: dp.enabled, crimes });
  };
  return (
    <div>
      <H sub={dp.enabled ? (dp.states.length ? `in ${dp.states.length} states` : "nationwide") : "abolished"}>The death penalty</H>
      <label className="check"><input type="checkbox" checked={dp.enabled} onChange={(e) => dispatch({ type: "justice/set_death_penalty", enabled: e.target.checked })} /> In force</label>
      <div className="row2">
        {justiceApi.crimes.map((crime) => (
          <button key={crime} className={`pbtn ${dp.crimes.includes(crime) ? "on" : ""}`} disabled={!dp.enabled} onClick={() => toggleCrime(crime)}>{crime}</button>
        ))}
      </div>
      <H sub={`${Math.round(inmates)}K in ${state.prisonCapacity}K beds`}>Prisons</H>
      <Bar3 label="Full" value={inmates / Math.max(1, state.prisonCapacity)} text={pct(inmates / Math.max(1, state.prisonCapacity), 0)} color={inmates > state.prisonCapacity ? TONE.bad : TONE.ink} />
      <Slider label="Conditions" value={state.conditions} min={0} max={1} step={0.05} text={state.conditions < 0.3 ? "Brutal" : state.conditions < 0.6 ? "Hard" : "Humane"} onChange={(value) => dispatch({ type: "justice/set_conditions", value })} />
      <label className="check"><input type="checkbox" checked={state.labor} onChange={(e) => dispatch({ type: "justice/set_labor", on: e.target.checked })} /> Prison labor programs</label>
      <div className="btns"><button className="pbtn" onClick={() => dispatch({ type: "justice/build_prison" })}>Build a federal prison<small>$30M</small></button></div>
      <H sub={dictator ? `${state.politicalPrisoners}K held` : "only in a dictatorship"}>Political prisoners</H>
      {!dictator ? (
        <p className="note2">In a democracy, the courts would never allow it.</p>
      ) : (
        <>
          <Bar3 label="Martyrs' pull" value={state.martyrs} text={pct(state.martyrs, 0)} color={TONE.bad} />
          <p className="note2">Arrests scare people quiet for a while. The jailed and the dead become symbols, the world turns away, and sanctions follow.</p>
          <div className="row2">
            {GROUP_IDS.map((g) => <button key={g} className="pbtn danger" onClick={() => dispatch({ type: "justice/arrest_dissidents", group: g })}>Arrest {g.replace(/_/g, " ")} leaders</button>)}
          </div>
          <div className="btns">
            <button className="pbtn" onClick={() => dispatch({ type: "justice/release_prisoners" })}>Amnesty</button>
            <button className="pbtn danger" disabled={state.politicalPrisoners <= 0} onClick={() => { if (window.confirm("Order executions? The world will not forget this.")) dispatch({ type: "justice/execute_prisoners" }); }}>Executions</button>
            {state.politicalPrisoners > 0 && <Stamp>Held</Stamp>}
          </div>
        </>
      )}
    </div>
  );
}
