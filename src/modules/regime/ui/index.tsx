// the republic, and how far you've strayed from it

import { regimeApi } from "../index";
import { executiveApi } from "../../executive";
import { useDispatch, useGame } from "../../../ui/components";
import { ArcGauge, Bar3, BigStat, Card2, Stamp, TONE } from "../../../ui/kit";
import { pct } from "../../../ui/format";

export function RegimePanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = regimeApi.getState(game);
  if (!state) return <p className="empty">The regime module is off. The republic is safe.</p>;
  const type = regimeApi.getType(game);
  const days = regimeApi.emergencyDaysLeft(game);
  const last = state.steps[state.steps.length - 1];
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={state.legitimacy ?? 1} label="LEGITIMACY" />}
        rows={[
          ["Government", type === "democracy" ? "Democracy" : type === "emergency rule" ? "Emergency rule" : "Dictatorship"],
          ["Steps taken", `${state.steps.length} of ${regimeApi.steps.length}`],
          ["Emergency ends", days !== null && days >= 0 && type === "emergency rule" ? `${days} days` : "None"],
        ]}
      />
      <Bar3 label="Anger at home" value={state.backlash} text={pct(state.backlash, 0)} color={TONE.bad} />
      <Bar3 label="Anger abroad" value={state.foreign} text={pct(state.foreign, 0)} color={TONE.bad} />
      <p className="note2">Each step gives you more power and costs you at home and abroad. You can walk back the most recent step if the country is calm enough.</p>
      {regimeApi.steps.map((step) => {
        const taken = state.steps.includes(step.id);
        const ready = step.requires.every((r) => state.steps.includes(r));
        return (
          <Card2 key={step.id} style={{ opacity: taken || ready ? 1 : 0.5 }}>
            <div className="lawc">
              <div><b>{step.label}</b><small>{step.description}</small></div>
              {taken ? (
                step.id === last ? <button className="pbtn" onClick={() => dispatch({ type: "regime/restore", step: step.id })}>Walk it back<small>25 capital</small></button> : <Stamp>In force</Stamp>
              ) : (
                <button className="pbtn danger" disabled={!ready || executiveApi.getCapital(game) < step.capital} onClick={() => { if (window.confirm(`${step.label}? ${step.description}`)) dispatch({ type: "regime/take_step", step: step.id }); }}>
                  Do it<small>{step.capital} capital</small>
                </button>
              )}
            </div>
          </Card2>
        );
      })}
    </div>
  );
}
