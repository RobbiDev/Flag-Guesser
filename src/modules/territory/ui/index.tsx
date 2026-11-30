// the overview and redraw tabs of a state file, and the state card's fallback header and file button

import { useState } from "react";
import { territoryApi, type RedrawRequest } from "../index";
import { regimeApi } from "../../regime";
import { useDispatch, useGame } from "../../../ui/components";
import { Bar3, H, Stamp, TONE, Tile } from "../../../ui/kit";
import type { CardSource, FileTab } from "../../../ui/contrib";
import { pct, people } from "../../../ui/format";

export function StateOverviewSection({ id }: { id: string }) {
  const game = useGame();
  const s = territoryApi.getState(game, territoryApi.resolve(game, id));
  if (!s) return <p className="empty">Unknown state.</p>;
  return (
    <div>
      <h2>{s.name}</h2>
      <p className="lede">{s.kind === "territory" ? "A territory. No votes in Congress or for president." : `Capital ${s.capital}. ${s.houseSeats} House seats, ${s.senateSeats} senators, ${territoryApi.getElectoralVotes(game, s.id)} electoral votes.`}</p>
      {s.id !== id && <Stamp>Now part of {s.name}</Stamp>}
      <div className="split">
        <Tile label="Population" value={people(s.population)} />
        <Tile label="Living in towns" value={pct(s.urban, 0)} />
      </div>
      <H>Infrastructure</H>
      <Bar3 label="Roads" value={s.infrastructure.roads} text={pct(s.infrastructure.roads, 0)} color={TONE.brass} />
      <Bar3 label="Rail" value={s.infrastructure.rail} text={pct(s.infrastructure.rail, 0)} color={TONE.brass} />
      <Bar3 label="Power" value={s.infrastructure.power} text={pct(s.infrastructure.power, 0)} color={TONE.brass} />
      {(s.zone || s.mergedFrom?.length || s.splitFrom) && <H>Changes</H>}
      <div className="row2">
        {s.zone && <Stamp tone="black">{s.zone.replace("_", " ")}</Stamp>}
        {s.mergedFrom?.length ? <Stamp tone="black">Merged with {s.mergedFrom.join(", ")}</Stamp> : null}
        {s.splitFrom && <Stamp tone="black">Carved out of {territoryApi.getStateName(game, s.splitFrom)}</Stamp>}
      </div>
    </div>
  );
}

export function RedrawSection({ id: rawId }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const id = territoryApi.resolve(game, rawId);
  const s = territoryApi.getState(game, id);
  const [name, setName] = useState("");
  const [capital, setCapital] = useState("");
  const [other, setOther] = useState(territoryApi.getNeighbors(game, id)[0] ?? "");
  const [share, setShare] = useState(0.2);
  if (!s) return null;
  const decree = regimeApi.canDecree(game);
  const send = (request: RedrawRequest) => dispatch(decree ? { type: "regime/decree_redraw", request } : { type: "territory/propose", request });
  const others = territoryApi.getStates(game).filter((x) => x.id !== id);
  return (
    <div>
      <h2>Redraw the map</h2>
      <p className="lede">{decree ? "You rule by decree: changes happen at once, and the people affected will resist." : "Big changes need the states to agree and a vote in Congress."}</p>
      <H>Name and capital</H>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <input placeholder="New name" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 150 }} />
        <button className="pbtn" disabled={!name.trim()} onClick={() => send({ kind: "rename", stateId: id, name })}>Rename</button>
        <button className="pbtn" disabled={!name.trim()} onClick={() => send({ kind: "split", stateId: id, name, share: 0.4 })}>Split off a new state</button>
      </div>
      <div className="row" style={{ marginTop: 6 }}>
        <input placeholder="New capital" value={capital} onChange={(e) => setCapital(e.target.value)} style={{ width: 150 }} />
        <button className="pbtn" disabled={!capital.trim()} onClick={() => send({ kind: "move_capital", stateId: id, capital })}>Move the capital</button>
      </div>
      <H>With a neighbor</H>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <select value={other} onChange={(e) => setOther(e.target.value)}>{others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button className="pbtn" onClick={() => send({ kind: "merge", stateId: id, other, name: name.trim() || undefined })}>Merge into this state</button>
        <select value={share} onChange={(e) => setShare(Number(e.target.value))}>{[0.1, 0.2, 0.3].map((v) => <option key={v} value={v}>{Math.round(v * 100)}%</option>)}</select>
        <button className="pbtn" onClick={() => send({ kind: "move_counties", stateId: id, other, share })}>Give them counties</button>
      </div>
      <H>Special zones</H>
      <div className="btns">
        <button className="pbtn" onClick={() => send({ kind: "zone", stateId: id, zone: s.zone === "military_district" ? null : "military_district" })}>{s.zone === "military_district" ? "End the military district" : "Make a military district"}</button>
        <button className="pbtn" onClick={() => send({ kind: "zone", stateId: id, zone: s.zone === "economic_zone" ? null : "economic_zone" })}>{s.zone === "economic_zone" ? "End the economic zone" : "Make an economic zone"}</button>
      </div>
    </div>
  );
}

export const territoryCard: CardSource = {
  kind: "state",
  header: (game, id) => {
    const s = territoryApi.getState(game, id);
    return s ? { title: s.name, sub: `Capital ${s.capital}.`, stamp: "State file", stampTone: "black" } : null;
  },
  actions: () => [{ id: "file", label: "Open state file", hint: "governor, people, budget, police", ui: "file" }],
};

export const territoryFileTabs: FileTab[] = [
  { kind: "state", id: "overview", label: "Overview", component: StateOverviewSection },
  { kind: "state", id: "redraw", label: "Redraw", component: RedrawSection },
];

export { politicalMode, statesMode, infraMode, terrainMode } from "./mapModes";
