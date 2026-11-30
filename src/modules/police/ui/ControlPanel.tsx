// police and control: the forces you have, what's in force right now (curfews, guards, perimeters),
// and the hard tools with what each one costs. deeper tabs for police, the republic, justice and uprisings.

import { useState } from "react";
import { policeApi } from "../index";
import { localgovApi } from "../../localgov";
import { unrestApi } from "../../unrest";
import { regimeApi } from "../../regime";
import { executiveApi } from "../../executive";
import { territoryApi } from "../../territory";
import { useDispatch, useGame } from "../../../ui/components";
import { ArcGauge, BigStat, Card2, Empty, H, Stamp, Tabs } from "../../../ui/kit";
import { PolicePanel } from "./index";
import { RegimePanel } from "../../regime/ui";
import { JusticePanel } from "../../justice/ui";
import { UnrestPanel } from "../../unrest/ui";

export function ControlPanel() {
  const [tab, setTab] = useState<"now" | "police" | "republic" | "justice" | "unrest">("now");
  return (
    <div>
      <Tabs tabs={[["now", "Overview"], ["police", "Police"], ["republic", "The republic"], ["justice", "Justice"], ["unrest", "Uprisings"]]} value={tab} onChange={setTab} />
      {tab === "now" && <Overview />}
      {tab === "police" && <PolicePanel />}
      {tab === "republic" && <RegimePanel />}
      {tab === "justice" && <JusticePanel />}
      {tab === "unrest" && <UnrestPanel />}
    </div>
  );
}

function Overview() {
  const game = useGame();
  const dispatch = useDispatch();
  const police = policeApi.getState(game);
  const measures = localgovApi.getMeasures(game);
  const revolts = unrestApi.getActive(game);
  const perimeters = revolts.filter((r) => r.perimeter.active);
  const regime = regimeApi.getState(game);
  const type = regimeApi.getType(game);
  const avgStrength = territoryApi.getStateIds(game).reduce((t, id) => t + Math.min(1, policeApi.strength(game, id)), 0) / Math.max(1, territoryApi.getStateIds(game).length);
  const count = (kind: string) => measures.filter((m) => m.kind === kind).length;
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={avgStrength} label="POLICE STRENGTH" />}
        rows={[
          ["Federal police", police ? `$${police.federal.budget}M a year` : "None"],
          ["Guard deployed", `${count("national_guard")} state${count("national_guard") === 1 ? "" : "s"}`],
          ["Curfews in force", String(count("curfew"))],
          ["Perimeters", String(perimeters.length)],
        ]}
      />
      <H sub="lift them from the state's file">In force now</H>
      {measures.length === 0 && perimeters.length === 0 && <Empty>No curfews, no troops in the streets, no perimeters.</Empty>}
      {measures.map((m) => (
        <Card2 key={m.id}>
          <div className="lawc">
            <div><b>{localgovApi.measures[m.kind].label}</b><small>{territoryApi.getStateName(game, m.stateId)}, since day {m.startDay}. {localgovApi.measures[m.kind].description}</small></div>
            <button className="pbtn" onClick={() => dispatch({ type: "localgov/lift", measureId: m.id })}>Lift</button>
          </div>
        </Card2>
      ))}
      {revolts.map((r) => (
        <Card2 key={r.id}>
          <div className="lawc"><div><b>{r.place}</b><small>Led by {r.leader}, angry about {r.cause}.</small></div><Stamp>{r.perimeter.active ? "Perimeter" : "Revolt"}</Stamp></div>
        </Card2>
      ))}
      <H sub={type === "democracy" ? "the harder ones cost stability" : type}>Tools</H>
      <div className="acts">
        <button className="act" disabled>Martial law<small>pick a state on the map, {localgovApi.measures.martial_law.capital} capital</small></button>
        {regime && regimeApi.steps.filter((st) => ["emergency_powers", "control_press", "secret_police", "ignore_courts", "delay_elections"].includes(st.id)).map((step) => {
          const taken = regime.steps.includes(step.id);
          const ready = step.requires.every((r) => regime.steps.includes(r));
          return (
            <button key={step.id} className="act" disabled={taken || !ready || executiveApi.getCapital(game) < step.capital} title={step.description}
              onClick={() => { if (window.confirm(`${step.label}? ${step.description}`)) dispatch({ type: "regime/take_step", step: step.id }); }}>
              {step.label}<small>{taken ? "in force" : !ready ? `needs ${step.requires.map((r) => regimeApi.steps.find((s) => s.id === r)?.label).join(", ")}` : `${step.capital} capital, anger at home and abroad`}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
