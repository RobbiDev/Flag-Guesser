// the developer menu (press ` to open). every button sends a normal order,
// so cheating never breaks determinism: a replay of the same orders gives the same game.

import { useState, type ReactNode } from "react";
import type { Order } from "../core";
import { aiApi } from "../modules/ai";
import { congressApi } from "../modules/congress";
import { diplomacyApi } from "../modules/diplomacy";
import { eventsApi } from "../modules/events";
import { militaryApi, type UnitType } from "../modules/military";
import { projectsApi } from "../modules/projects";
import { regimeApi, type StepId } from "../modules/regime";
import { techApi } from "../modules/tech";
import { territoryApi } from "../modules/territory";
import { useDispatch, useGame } from "./components";
import { useGameStore } from "./store";
import { mapHandle } from "./shell/MapStage";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <h4>{title}</h4>
      <div className="row">{children}</div>
    </div>
  );
}

export function DevMenu() {
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const advanceDays = useGameStore((s) => s.advanceDays);
  const game = useGame();
  const dispatch = useDispatch();
  const [eventId, setEventId] = useState("sit_down_strike");
  const [stateId, setStateId] = useState("PA");
  const [a, setA] = useState("GER");
  const [b, setB] = useState("POL");
  const [opinion, setOpinion] = useState(50);
  const [approval, setApproval] = useState(60);
  const [unitType, setUnitType] = useState<UnitType>("infantry");
  const [goalId, setGoalId] = useState("anschluss");
  const [techId, setTechId] = useState("radar");
  if (openPanel !== "dev") return null;

  const send = (...orders: Order[]) => orders.forEach((o) => dispatch(o));
  const countries = diplomacyApi.getCountries(game).filter((c) => c.controller === c.id);
  const states = territoryApi.getStates(game);
  const liveBills = congressApi.getBills(game).filter((x) => ["committee", "house", "senate", "desk", "override"].includes(x.status));
  const liveProjects = projectsApi.getProjects(game).filter((p) => p.status === "building" || p.status === "awaiting_funding");
  const countrySelect = (value: string, set: (v: string) => void) => (
    <select value={value} onChange={(e) => set(e.target.value)}>{countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
  );

  return (
    <div className="dev steel">
      <div>
        <div className="row between">
          <div>
            <h3>Developer menu</h3>
            <p>Press ` to close. Every button is a normal order, so replays stay deterministic.</p>
          </div>
          <button className="sbtn" onClick={() => setOpenPanel(null)}>Close</button>
        </div>
        <div>
          <Section title="Give yourself stuff">
            <button className="sbtn" onClick={() => send({ type: "economy/dev_add_money", amount: 1000 })}>+$1B</button>
            <button className="sbtn" onClick={() => send({ type: "economy/dev_add_money", amount: 10000 })}>+$10B</button>
            <button className="sbtn" onClick={() => send({ type: "executive/dev_add_capital", amount: 100 })}>+100 capital</button>
            <button className="sbtn" onClick={() => send({ type: "diplomacy/dev_influence", amount: 50 })}>+50 influence</button>
            <span className="muted">Approval</span>
            <input type="range" min={0} max={100} value={approval} onChange={(e) => setApproval(Number(e.target.value))} />
            <button className="sbtn" onClick={() => send({ type: "population/dev_set_approval", value: approval })}>Set to {approval}%</button>
          </Section>

          <Section title="Map">
            <button className="sbtn" onClick={() => { const m = mapHandle.map; if (m) { m.showIds = !m.showIds; m.schedule(); } }}>Province ID map (I)</button>
          </Section>

          <Section title="Time">
            {[1, 7, 30, 90, 365].map((d) => <button key={d} className="sbtn" onClick={() => advanceDays(d)}>+{d} {d === 1 ? "day" : "days"}</button>)}
            <span className="muted">(stops early when something needs you)</span>
          </Section>

          <Section title="Fire an event">
            <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
              {eventsApi.allEvents().filter((e) => e.trigger.kind !== "bus").map((e) => <option key={e.id} value={e.id}>{e.id.replace(/_/g, " ")}</option>)}
            </select>
            <span className="muted">in</span>
            <select value={stateId} onChange={(e) => setStateId(e.target.value)}>{states.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            <button className="sbtn" onClick={() => send({ type: "events/dev_fire", eventId, stateId })}>Fire</button>
          </Section>

          <Section title="Push the AI around">
            {countrySelect(a, setA)}
            <span className="muted">and</span>
            {countrySelect(b, setB)}
            <button className="sbtn danger" onClick={() => send({ type: "diplomacy/dev_war", attacker: a, defender: b })}>Declare war</button>
            <button className="sbtn" onClick={() => send({ type: "diplomacy/dev_crisis", aggressor: a, target: b })}>Start a crisis</button>
            <button className="sbtn" onClick={() => send({ type: "diplomacy/dev_annex", annexer: a, target: b })}>First annexes second</button>
          </Section>
          <Section title="Opinions and tension">
            {countrySelect(a, setA)}
            <input type="number" value={opinion} onChange={(e) => setOpinion(Number(e.target.value))} style={{ width: 70 }} />
            <button className="sbtn" onClick={() => send({ type: "diplomacy/dev_opinion", country: a, value: opinion })}>Add to their opinion of us</button>
            {[10, 50, 90].map((t) => <button key={t} className="sbtn" onClick={() => send({ type: "diplomacy/dev_tension", value: t })}>Tension {t}</button>)}
          </Section>
          <Section title="Make an AI go for its goal now">
            <select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              {aiApi.getGoals(game).map((g) => <option key={g.id} value={g.id}>{g.label}{aiApi.getDone(game).includes(g.id) ? " (done)" : ""}</option>)}
            </select>
            <button className="sbtn" onClick={() => send({ type: "ai/dev_trigger", goalId })}>Go</button>
          </Section>

          <Section title="Military">
            <select value={unitType} onChange={(e) => setUnitType(e.target.value as UnitType)}>{militaryApi.unitTypes.map((t) => <option key={t} value={t}>{militaryApi.units[t].label}</option>)}</select>
            {[1, 5, 10].map((n) => <button key={n} className="sbtn" onClick={() => send({ type: "military/dev_add_units", unitType, count: n })}>+{n}</button>)}
          </Section>

          <Section title="Government">
            {liveBills.map((bill) => <button key={bill.id} className="sbtn" onClick={() => send({ type: "congress/dev_pass", billId: bill.id })}>Pass: {bill.title}</button>)}
            {liveBills.length === 0 && <span className="muted">No bills in Congress.</span>}
            <select onChange={(e) => e.target.value && send({ type: "executive/dev_add_capital", amount: 50 }, { type: "regime/take_step", step: e.target.value as StepId })} value="">
              <option value="">Take a regime step...</option>
              {regimeApi.steps.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </Section>

          <Section title="Research, projects, spies, unrest">
            <select value={techId} onChange={(e) => setTechId(e.target.value)}>{techApi.techs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <button className="sbtn" onClick={() => send({ type: "tech/dev_unlock", techId })}>Unlock</button>
            {liveProjects.map((p) => <button key={p.id} className="sbtn" onClick={() => send({ type: "projects/dev_finish", projectId: p.id })}>Finish {p.name}</button>)}
            <button className="sbtn" onClick={() => send({ type: "intel/dev_plant_mole", country: a })}>Plant a {diplomacyApi.getCountryName(game, a)} mole</button>
            <button className="sbtn danger" onClick={() => send({ type: "unrest/dev_spark", stateId })}>Spark a revolt in {territoryApi.getStateName(game, stateId)}</button>
          </Section>

          <div className="muted">Seed {game.meta.seed}, day {game.meta.day}, save size {Math.round(JSON.stringify(game).length / 1024)} KB.</div>
        </div>
      </div>
    </div>
  );
}
