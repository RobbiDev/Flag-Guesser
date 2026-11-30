// the intelligence desk, and the spy section on each country

import { intelApi, type AgencyId } from "../index";
import { diplomacyApi } from "../../diplomacy";
import { Bar, KV, useDispatch, useGame } from "../../../ui/components";
import { pct } from "../../../ui/format";

export function IntelPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const agencies = intelApi.getAgencies(game);
  const networks = intelApi.getNetworks(game);
  return (
    <div>
      <KV k="Counterintelligence" v={pct(intelApi.getCounterintel(game), 0)} />
      <KV k="Foreign intelligence" v={pct(intelApi.getForeignCapability(game), 0)} />
      <label className="row small" style={{ margin: "6px 0", cursor: "pointer" }}>
        <input type="checkbox" checked={intelApi.getSurveillance(game)} onChange={(e) => dispatch({ type: "intel/set_surveillance", on: e.target.checked })} />
        Domestic surveillance (catches spies and plotters faster; a scandal if it leaks)
      </label>
      <button className="small" onClick={() => dispatch({ type: "intel/sweep" })}>Mole hunt ($5M)</button>
      {agencies.map((a) => (
        <div key={a.id} className="card">
          <div className="row between">
            <span className="title">{a.name}</span>
            <span className="muted small">{a.founded ? `Director ${a.director.name}` : "Not founded"}</span>
          </div>
          {a.founded ? (
            <>
              <KV k="Capability" v={pct(a.capability, 0)} />
              <Bar value={a.capability} />
              <div className="row between small" style={{ marginTop: 4 }}><span className="muted">Budget</span><span>${a.budget}M a year</span></div>
              <input type="range" min={1} max={150} value={a.budget} style={{ width: "100%" }} onChange={(e) => dispatch({ type: "intel/set_budget", agency: a.id as AgencyId, value: Number(e.target.value) })} />
              <div className="row between small"><span className="muted">Oversight</span><span>{pct(a.oversight, 0)}</span></div>
              <input type="range" min={0} max={1} step={0.05} value={a.oversight} style={{ width: "100%" }} onChange={(e) => dispatch({ type: "intel/set_oversight", agency: a.id as AgencyId, value: Number(e.target.value) })} />
              {a.files > 0.3 && <div className="small warn">The director's private files are getting thick.</div>}
            </>
          ) : a.id === "oss" ? (
            <button className="small" disabled={!diplomacyApi.isAtWar(game)} title="Comes with a war" onClick={() => dispatch({ type: "intel/found_oss" })}>Found the OSS</button>
          ) : (
            <div className="small faint">Comes later.</div>
          )}
        </div>
      ))}
      <h3>Networks abroad</h3>
      {networks.length === 0 && <div className="muted small">No networks. Click a country on the map to start one.</div>}
      {networks.map((n) => (
        <div key={n.country} className="row between small" style={{ padding: "3px 0", borderBottom: "1px solid var(--line)" }}>
          <span>{diplomacyApi.getCountryName(game, n.country)}{n.building ? "" : " (dormant)"}</span>
          <span>{pct(n.strength, 0)} <span className={n.exposure > 0.4 ? "bad" : "faint"}>risk {pct(n.exposure, 0)}</span></span>
        </div>
      ))}
      <h3>Moles caught</h3>
      {intelApi.getMolesFound(game).length === 0 && <div className="muted small">None yet. That doesn't mean there aren't any.</div>}
      {intelApi.getMolesFound(game).map((m) => <div key={m.id} className="small muted">A {diplomacyApi.getCountryName(game, m.country)} agent in the {m.agency.toUpperCase()}</div>)}
      {intelApi.getPlots(game).length > 0 && (
        <>
          <h3>Plots we know about</h3>
          {intelApi.getPlots(game).map((p) => (
            <div key={p.id} className="card small">
              <div>{p.leader}, angry about {p.grievance}. Stage {p.stage} of 3.</div>
              <button className="small" onClick={() => dispatch({ type: "intel/investigate_plot", plotId: p.id })}>Investigate</button>
            </div>
          ))}
        </>
      )}
      <h3>Recent</h3>
      {intelApi.getLog(game).slice(-6).reverse().map((l, i) => <div key={i} className="small muted">{l.text}</div>)}
    </div>
  );
}

export function CountryIntelSection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  if (id === "USA") return null;
  const network = intelApi.getNetwork(game, id);
  const country = diplomacyApi.getCountry(game, id);
  const k = network?.strength ?? 0;
  if (!network?.building) {
    return <button className="small" onClick={() => dispatch({ type: "intel/build_network", country: id })}>Start a spy network</button>;
  }
  return (
    <div>
      <KV k="Network" v={pct(k, 0)} />
      <Bar value={k} />
      <KV k="Risk of exposure" v={pct(network.exposure, 0)} tone={network.exposure > 0.4 ? "bad" : ""} />
      {country && k >= 0.25 && <KV k="Their army (estimate)" v={`${Math.round(country.army * (1 + (1 - k) * 0.3))}K`} />}
      {country && k >= 0.4 && <KV k="Leader's real temperament" v={country.leader.personality} />}
      <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
        {intelApi.covert.map((c) => (
          <button key={c.id} className="small" disabled={k < c.needs} title={`${c.description} Needs ${pct(c.needs, 0)} network. ${c.cost} million dollars.`} onClick={() => dispatch({ type: "intel/covert", action: c.id, country: id })}>
            {c.label}
          </button>
        ))}
        <button className="small ghost" onClick={() => dispatch({ type: "intel/stop_network", country: id })}>Go dormant</button>
      </div>
    </div>
  );
}
