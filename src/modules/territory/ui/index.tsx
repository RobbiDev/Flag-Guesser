// basic facts about a selected state, and the tools to redraw it

import { useState } from "react";
import { territoryApi, type RedrawRequest } from "../index";
import { regimeApi } from "../../regime";
import { KV, useDispatch, useGame } from "../../../ui/components";
import { pct, people } from "../../../ui/format";

export function StateOverviewSection({ id }: { id: string }) {
  const game = useGame();
  const s = territoryApi.getState(game, territoryApi.resolve(game, id));
  if (!s) return <div className="muted">Unknown state.</div>;
  return (
    <div>
      {s.id !== id && <div className="warn small">Now part of {s.name}.</div>}
      <KV k="Capital" v={s.capital} />
      <KV k="Population" v={people(s.population)} />
      <KV k="Urban" v={pct(s.urban, 0)} />
      <KV k="Seats" v={s.kind === "territory" ? "Territory, no votes" : `${s.houseSeats} House, ${s.senateSeats} Senate, ${territoryApi.getElectoralVotes(game, s.id)} EV`} />
      <KV k="Roads / rail / power" v={`${pct(s.infrastructure.roads, 0)} / ${pct(s.infrastructure.rail, 0)} / ${pct(s.infrastructure.power, 0)}`} />
      {s.zone && <KV k="Special zone" v={s.zone.replace("_", " ")} />}
      {s.mergedFrom?.length ? <KV k="Merged with" v={s.mergedFrom.join(", ")} /> : null}
      {s.splitFrom && <KV k="Carved out of" v={territoryApi.getStateName(game, s.splitFrom)} />}
      {territoryApi.getStates(game).filter((x) => x.splitFrom === s.id).map((x) => <KV key={x.id} k="Split off" v={`${x.name} (${people(x.population)})`} />)}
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
      <div className="small faint" style={{ marginBottom: 4 }}>{decree ? "You rule by decree: changes happen at once, and the people affected will resist." : "Big changes need the states to agree and a vote in Congress."}</div>
      <div className="row" style={{ gap: 4, marginBottom: 4 }}>
        <input placeholder="New name" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 110 }} />
        <button className="small" disabled={!name.trim()} onClick={() => send({ kind: "rename", stateId: id, name })}>Rename</button>
        <button className="small" disabled={!name.trim()} onClick={() => send({ kind: "split", stateId: id, name, share: 0.4 })}>Split off as new state</button>
      </div>
      <div className="row" style={{ gap: 4, marginBottom: 4 }}>
        <input placeholder="New capital" value={capital} onChange={(e) => setCapital(e.target.value)} style={{ width: 110 }} />
        <button className="small" disabled={!capital.trim()} onClick={() => send({ kind: "move_capital", stateId: id, capital })}>Move capital</button>
      </div>
      <div className="row wrap" style={{ gap: 4, marginBottom: 4 }}>
        <select value={other} onChange={(e) => setOther(e.target.value)}>
          {others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <button className="small" onClick={() => send({ kind: "merge", stateId: id, other, name: name.trim() || undefined })}>Merge into this state</button>
        <span className="small muted">Move</span>
        <select value={share} onChange={(e) => setShare(Number(e.target.value))}>
          {[0.1, 0.2, 0.3].map((v) => <option key={v} value={v}>{Math.round(v * 100)}%</option>)}
        </select>
        <button className="small" onClick={() => send({ kind: "move_counties", stateId: id, other, share })}>of counties to them</button>
      </div>
      <div className="row wrap" style={{ gap: 4 }}>
        <button className="small" onClick={() => send({ kind: "zone", stateId: id, zone: s.zone === "military_district" ? null : "military_district" })}>{s.zone === "military_district" ? "End military district" : "Make a military district"}</button>
        <button className="small" onClick={() => send({ kind: "zone", stateId: id, zone: s.zone === "economic_zone" ? null : "economic_zone" })}>{s.zone === "economic_zone" ? "End economic zone" : "Make a special economic zone"}</button>
      </div>
    </div>
  );
}
