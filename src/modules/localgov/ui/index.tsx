// a state's governor, and the emergency tools

import { localgovApi, type MeasureKind } from "../index";
import { regimeApi } from "../../regime";
import { KV, useDispatch, useGame } from "../../../ui/components";
import { pct } from "../../../ui/format";

export function GovernorSection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const gov = localgovApi.getGovernor(game, id);
  const measures = localgovApi.getMeasures(game, id);
  if (!gov) return null;
  return (
    <div>
      <KV k="Governor" v={`${gov.name} (${gov.party})${gov.appointed ? ", appointed" : ""}`} />
      <KV k="Works with you" v={pct(gov.cooperation, 0)} tone={gov.cooperation < 0.3 ? "bad" : gov.cooperation > 0.6 ? "good" : ""} />
      <div className="row wrap" style={{ gap: 4 }}>
        <button className="small" onClick={() => dispatch({ type: "localgov/work_with", stateId: id })}>Work with them (3 PC)</button>
        <button className="small" onClick={() => dispatch({ type: "localgov/fight", stateId: id })}>Fight them</button>
        <button className="small" onClick={() => dispatch({ type: "localgov/back_rival", stateId: id })}>Back a rival (5 PC)</button>
        {regimeApi.isDictatorship(game) && <button className="small danger" onClick={() => dispatch({ type: "localgov/replace_governor", stateId: id })}>Remove and appoint</button>}
      </div>
      <h4>Emergency tools</h4>
      {measures.map((m) => (
        <div key={m.id} className="row between small">
          <span className="bad">{localgovApi.measures[m.kind].label} in force</span>
          <button className="small" onClick={() => dispatch({ type: "localgov/lift", measureId: m.id })}>Lift</button>
        </div>
      ))}
      <div className="row wrap" style={{ gap: 4 }}>
        {(Object.keys(localgovApi.measures) as MeasureKind[]).filter((k) => !measures.some((m) => m.kind === k)).map((kind) => (
          <button key={kind} className="small" title={localgovApi.measures[kind].description} onClick={() => dispatch({ type: "localgov/impose", kind, stateId: id })}>
            {localgovApi.measures[kind].label} ({localgovApi.measures[kind].capital} PC)
          </button>
        ))}
      </div>
    </div>
  );
}
