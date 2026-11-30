// a state's governor and the emergency tools. supplies the state card's header (the governor line)
// and its guard and curfew actions, and the governor tab of the state file.

import { localgovApi, type MeasureKind } from "../index";
import { regimeApi } from "../../regime";
import { territoryApi } from "../../territory";
import { populationApi } from "../../population";
import { useDispatch, useGame } from "../../../ui/components";
import { Bar3, Card2, H, Person, Stamp, TONE } from "../../../ui/kit";
import type { CardSource, FileTab } from "../../../ui/contrib";
import { pct } from "../../../ui/format";

export function GovernorSection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const gov = localgovApi.getGovernor(game, id);
  const measures = localgovApi.getMeasures(game, id);
  if (!gov) return <p className="empty">No governor.</p>;
  return (
    <div>
      <h2>Governor</h2>
      <p className="lede">The governor can make your life easy or hard in {territoryApi.getStateName(game, id)}.</p>
      <div className="split">
        <Person name={gov.name} lines={`${gov.party === "D" ? "Democrat" : "Republican"}${gov.appointed ? ", appointed by you" : ""}`} />
        <div>
          <Bar3 label="Works with you" value={gov.cooperation} text={pct(gov.cooperation, 0)} color={gov.cooperation < 0.3 ? TONE.bad : gov.cooperation > 0.6 ? TONE.good : TONE.blue} />
        </div>
      </div>
      <div className="acts">
        <button className="act" onClick={() => dispatch({ type: "localgov/work_with", stateId: id })}>Work with them<small>3 capital</small></button>
        <button className="act" onClick={() => dispatch({ type: "localgov/fight", stateId: id })}>Fight them<small>a feud, good for your base</small></button>
        <button className="act" onClick={() => dispatch({ type: "localgov/back_rival", stateId: id })}>Back a rival<small>5 capital</small></button>
        {regimeApi.isDictatorship(game) && <button className="act" onClick={() => dispatch({ type: "localgov/replace_governor", stateId: id })}>Remove and appoint<small>radicals will remember</small></button>}
      </div>
      <H sub="each costs capital and approval here">Emergency tools</H>
      {measures.map((m) => (
        <Card2 key={m.id}>
          <div className="lawc"><div><b>{localgovApi.measures[m.kind].label}</b><small>{localgovApi.measures[m.kind].description}</small></div><button className="pbtn" onClick={() => dispatch({ type: "localgov/lift", measureId: m.id })}>Lift</button></div>
        </Card2>
      ))}
      <div className="acts">
        {(Object.keys(localgovApi.measures) as MeasureKind[]).filter((k) => !measures.some((m) => m.kind === k)).map((kind) => (
          <button key={kind} className="act" title={localgovApi.measures[kind].description} onClick={() => dispatch({ type: "localgov/impose", kind, stateId: id })}>
            {localgovApi.measures[kind].label}<small>{localgovApi.measures[kind].capital} capital, approval {localgovApi.measures[kind].approval}</small>
          </button>
        ))}
      </div>
      {measures.length > 0 && <div style={{ marginTop: 8 }}><Stamp>{measures.length} in force</Stamp></div>}
    </div>
  );
}

// the state card's title and governor line, and the guard and curfew buttons
export const stateCardLocal: CardSource = {
  kind: "state",
  header: (game, id) => {
    const s = territoryApi.getState(game, id);
    if (!s) return null;
    const gov = localgovApi.getGovernor(game, id);
    const hot = populationApi.getStateRadicalism(game, id) / 0.45 > 0.45;
    const measures = localgovApi.getMeasures(game, id);
    return {
      title: s.name,
      sub: gov ? `Gov. ${gov.name} (${gov.party}). Capital ${s.capital}.` : `Capital ${s.capital}.`,
      stamp: hot ? "Unrest" : measures.length ? localgovApi.measures[measures[0].kind].label : s.kind === "territory" ? "Territory" : "State file",
      stampTone: hot || measures.length ? "red" : "black",
    };
  },
  actions: (game, id) => {
    if (!localgovApi.isActive(game)) return [];
    const has = (kind: MeasureKind) => localgovApi.getMeasures(game, id).find((m) => m.kind === kind);
    const name = territoryApi.getStateName(game, id);
    const toggle = (kind: MeasureKind, label: string, hint: string) => {
      const on = has(kind);
      return on
        ? { id: kind, label: `Lift the ${label.toLowerCase()}`, hint: "approval recovers", order: { type: "localgov/lift", measureId: on.id }, orderText: `${localgovApi.measures[kind].label} lifted in ${name}` }
        : { id: kind, label, hint, order: { type: "localgov/impose", kind, stateId: id }, orderText: `${localgovApi.measures[kind].label} ordered in ${name}` };
    };
    return [
      toggle("national_guard", "Send the Guard", `crime down, anger up, ${localgovApi.measures.national_guard.capital} capital`),
      toggle("curfew", "Curfew", `crime down, approval down, ${localgovApi.measures.curfew.capital} capital`),
    ];
  },
};

export const governorFileTabs: FileTab[] = [{ kind: "state", id: "governor", label: "Governor", component: GovernorSection, available: (game, id) => !!localgovApi.getGovernor(game, id) }];
