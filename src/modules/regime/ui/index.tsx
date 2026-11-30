// the republic, and how far you've strayed from it

import { regimeApi } from "../index";
import { executiveApi } from "../../executive";
import { Bar, KV, useDispatch, useGame } from "../../../ui/components";
import { pct } from "../../../ui/format";

export function RegimePanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = regimeApi.getState(game);
  if (!state) return <div className="muted">The regime module is off. The republic is safe.</div>;
  const type = regimeApi.getType(game);
  const days = regimeApi.emergencyDaysLeft(game);
  const last = state.steps[state.steps.length - 1];
  return (
    <div>
      <KV k="Government" v={type === "democracy" ? "Constitutional democracy" : type === "emergency rule" ? "Emergency rule" : "Dictatorship"} tone={type === "democracy" ? "good" : "bad"} />
      {days !== null && days >= 0 && type === "emergency rule" && <KV k="Emergency powers lapse in" v={`${days} days`} />}
      <KV k="Anger at home" v={pct(state.backlash, 0)} tone={state.backlash > 0.3 ? "bad" : ""} />
      <Bar value={state.backlash} tone="bad" />
      <KV k="Anger abroad" v={pct(state.foreign, 0)} tone={state.foreign > 0.3 ? "bad" : ""} />
      <Bar value={state.foreign} tone="bad" />
      <div className="small faint" style={{ margin: "6px 0" }}>Each step gives you more power and costs you at home and abroad. You can walk back the most recent step if the country is calm enough.</div>
      {regimeApi.steps.map((step) => {
        const taken = state.steps.includes(step.id);
        const ready = step.requires.every((r) => state.steps.includes(r));
        return (
          <div key={step.id} className={`card ${taken ? "selected" : ""}`} style={{ opacity: taken || ready ? 1 : 0.45 }}>
            <div className="row between">
              <span className="title">{step.label}</span>
              {taken ? (
                step.id === last ? <button className="small" onClick={() => dispatch({ type: "regime/restore", step: step.id })}>Walk it back (25 PC)</button> : <span className="bad small">In force</span>
              ) : (
                <button className="small danger" disabled={!ready || executiveApi.getCapital(game) < step.capital} onClick={() => { if (window.confirm(`${step.label}? ${step.description}`)) dispatch({ type: "regime/take_step", step: step.id }); }}>
                  Do it ({step.capital} PC)
                </button>
              )}
            </div>
            <div className="small muted">{step.description}</div>
          </div>
        );
      })}
    </div>
  );
}
