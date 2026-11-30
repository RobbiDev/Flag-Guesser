// police: the national style, federal forces, and a state's own force

import { policeApi, type PoliceStyle } from "../index";
import { territoryApi } from "../../territory";
import { populationApi } from "../../population";
import { useDispatch, useGame } from "../../../ui/components";
import { Bar3, Card2, H, Person, Slider, Stamp, TONE } from "../../../ui/kit";
import type { CardSource, FileTab } from "../../../ui/contrib";
import { pct } from "../../../ui/format";

export function PolicePanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = policeApi.getState(game);
  if (!state) return <p className="empty">Police module is off.</p>;
  const worst = territoryApi.getStates(game).map((s) => ({ s, f: state.states[s.id] })).filter((x) => x.f).sort((a, b) => b.f.corruption - a.f.corruption).slice(0, 6);
  return (
    <div>
      <H sub="how the police treat people">Policing style</H>
      <div className="acts" style={{ gridTemplateColumns: "1fr" }}>
        {(Object.keys(policeApi.styles) as PoliceStyle[]).map((style) => (
          <button key={style} className="act" aria-pressed={state.style === style} style={state.style === style ? { background: "#2a231a", color: "#d8ceb2" } : undefined} onClick={() => dispatch({ type: "police/set_style", style })}>
            {policeApi.styles[style].label}<small style={state.style === style ? { color: "#cbbf9f" } : undefined}>{policeApi.styles[style].description}</small>
          </button>
        ))}
      </div>
      <H sub="the Bureau and the marshals">Federal law enforcement</H>
      <Slider label="Budget" value={state.federal.budget} min={0} max={200} step={5} text={`$${state.federal.budget}M`} onChange={(value) => dispatch({ type: "police/set_federal", field: "budget", value })} />
      <Slider label="Training" value={state.federal.training} min={0} max={1} step={0.05} text={pct(state.federal.training, 0)} onChange={(value) => dispatch({ type: "police/set_federal", field: "training", value })} />
      <Slider label="Equipment" value={state.federal.equipment} min={0} max={1} step={0.05} text={pct(state.federal.equipment, 0)} onChange={(value) => dispatch({ type: "police/set_federal", field: "equipment", value })} />
      <H sub="corruption">The worst state forces</H>
      {worst.map(({ s, f }) => (
        <Card2 key={s.id}>
          <div className="lawc">
            <div style={{ minWidth: 0 }}>
              <b>{s.name}</b>
              <small>Chief {f.chief.name}</small>
            </div>
            <button className="pbtn" onClick={() => dispatch({ type: "police/purge", stateId: s.id })}>Purge<small>3 capital</small></button>
          </div>
          <Bar3 label="Corruption" value={f.corruption} text={pct(f.corruption, 0)} color={TONE.bad} />
        </Card2>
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
      <h2>State police</h2>
      <p className="lede">Who keeps order in {territoryApi.getStateName(game, id)}.</p>
      <div className="split">
        <Person name={force.chief.name} lines="Chief of the state police" />
        <div>
          <Bar3 label="Strength" value={Math.min(1, policeApi.strength(game, id))} text={pct(Math.min(1, policeApi.strength(game, id)), 0)} color={TONE.blue} />
          <Bar3 label="Corruption" value={force.corruption} text={pct(force.corruption, 0)} color={TONE.bad} />
          <Bar3 label="Crime" value={populationApi.getCrime(game, id)} text={pct(populationApi.getCrime(game, id), 0)} color={TONE.bad} />
        </div>
      </div>
      <Slider label="Funding" value={force.budget} min={0} max={5} text={`level ${force.budget}`} onChange={(value) => dispatch({ type: "police/set_state_budget", stateId: id, value })} />
      <div className="btns">
        <button className="pbtn" onClick={() => dispatch({ type: "police/purge", stateId: id })}>Purge<small>3 capital</small></button>
        <button className="pbtn" onClick={() => dispatch({ type: "police/replace_chief", stateId: id })}>Replace the chief</button>
      </div>
      {force.corruption > 0.35 && <div style={{ marginTop: 8 }}><Stamp>Corrupt</Stamp></div>}
    </div>
  );
}

// the crime line on a state's field card
export const policeCard: CardSource = {
  kind: "state",
  meters: (game, id) => (populationApi.isActive(game) ? [{ label: "Crime", value: populationApi.getCrime(game, id), text: pct(populationApi.getCrime(game, id), 0) }] : []),
};

export const policeFileTabs: FileTab[] = [{ kind: "state", id: "police", label: "Police", component: StatePoliceSection, available: (game, id) => !!policeApi.getStateForce(game, id) }];

export { crimeMode } from "./mapModes";
export { ControlPanel } from "./ControlPanel";
