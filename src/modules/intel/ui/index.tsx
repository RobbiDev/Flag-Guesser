// intelligence: how far our networks reach (bars by country), the agencies, and what we found at home.
// plus the spy tab of a foreign file and the spy line on a country's field card.

import { intelApi, type AgencyId } from "../index";
import { diplomacyApi } from "../../diplomacy";
import { useDispatch, useGame } from "../../../ui/components";
import { ArcGauge, Bar3, BigStat, Card2, Empty, H, Person, Slider, Stamp, TONE } from "../../../ui/kit";
import type { CardSource, FileTab } from "../../../ui/contrib";
import { pct } from "../../../ui/format";

export function IntelPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const agencies = intelApi.getAgencies(game);
  const networks = [...intelApi.getNetworks(game)].sort((a, b) => b.strength - a.strength);
  const bureau = agencies.find((a) => a.founded);
  const moles = intelApi.getMolesFound(game);
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={intelApi.getCounterintel(game)} label="COUNTERINTELLIGENCE" />}
        rows={[
          ["Bureau director", bureau?.director.name ?? "None"],
          ["Foreign reach", pct(intelApi.getForeignCapability(game), 0)],
          ["Moles found", String(moles.length)],
          ["Plots we know of", String(intelApi.getPlots(game).length)],
        ]}
      />
      <H sub="how deep each network goes">Networks abroad</H>
      {networks.length === 0 && <Empty>No networks. Click a country on the map to start one.</Empty>}
      {networks.map((n) => (
        <Bar3 key={n.country} label={diplomacyApi.getCountryName(game, n.country)} value={n.strength} text={`${pct(n.strength, 0)}${n.building ? "" : " idle"}`} color={n.exposure > 0.4 ? TONE.bad : TONE.teal} title={`Risk of exposure ${pct(n.exposure, 0)}`} />
      ))}
      <H sub="the agencies">Who does the work</H>
      {agencies.map((a) => (
        <Card2 key={a.id}>
          {a.founded ? (
            <>
              <Person name={a.director.name} lines={`Director, ${a.name}.${a.files > 0.3 ? " His private files are getting thick." : ""}`} />
              <Bar3 label="Capability" value={a.capability} text={pct(a.capability, 0)} color={TONE.teal} />
              <Slider label="Budget" value={a.budget} min={1} max={150} text={`$${a.budget}M`} onChange={(value) => dispatch({ type: "intel/set_budget", agency: a.id as AgencyId, value })} />
              <Slider label="Oversight" value={a.oversight} min={0} max={1} step={0.05} text={pct(a.oversight, 0)} onChange={(value) => dispatch({ type: "intel/set_oversight", agency: a.id as AgencyId, value })} />
            </>
          ) : (
            <div className="lawc">
              <div><b>{a.name}</b><small>{a.id === "oss" ? "Comes with a war." : "Comes later."}</small></div>
              {a.id === "oss" ? <button className="pbtn" disabled={!diplomacyApi.isAtWar(game)} onClick={() => dispatch({ type: "intel/found_oss" })}>Found it</button> : <Stamp tone="black">Not yet</Stamp>}
            </div>
          )}
        </Card2>
      ))}
      <H>At home</H>
      <label className="check"><input type="checkbox" checked={intelApi.getSurveillance(game)} onChange={(e) => dispatch({ type: "intel/set_surveillance", on: e.target.checked })} /> Domestic surveillance. Catches spies and plotters faster, and it's a scandal if it leaks.</label>
      <div className="btns"><button className="pbtn" onClick={() => dispatch({ type: "intel/sweep" })}>Mole hunt<small>$5M</small></button></div>
      {moles.map((m) => <Card2 key={m.id}><div className="lawc"><div><b>{diplomacyApi.getCountryName(game, m.country)} agent</b><small>Caught inside the {m.agency.toUpperCase()}</small></div><Stamp>Caught</Stamp></div></Card2>)}
      {intelApi.getPlots(game).map((p) => (
        <Card2 key={p.id}>
          <div className="lawc"><div><b>{p.leader}</b><small>Angry about {p.grievance}. Stage {p.stage} of 3.</small></div><button className="pbtn" onClick={() => dispatch({ type: "intel/investigate_plot", plotId: p.id })}>Investigate</button></div>
          <Bar3 label="How far along" value={p.stage / 3} text={`${p.stage} of 3`} color={TONE.bad} />
        </Card2>
      ))}
      <H>Recent</H>
      {intelApi.getLog(game).slice(-6).reverse().map((l, i) => <p key={i} className="log">{l.text}</p>)}
    </div>
  );
}

export function CountryIntelSection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const network = intelApi.getNetwork(game, id);
  const country = diplomacyApi.getCountry(game, id);
  const k = network?.strength ?? 0;
  return (
    <div>
      <h2>Intelligence</h2>
      <p className="lede">{network?.building ? "Our people inside, and what they can do." : "We have nobody there yet."}</p>
      {!network?.building ? (
        <button className="pbtn" onClick={() => dispatch({ type: "intel/build_network", country: id })}>Start a spy network</button>
      ) : (
        <>
          <Bar3 label="Network" value={k} text={pct(k, 0)} color={TONE.teal} />
          <Bar3 label="Risk of exposure" value={network.exposure} text={pct(network.exposure, 0)} color={TONE.bad} />
          {country && k >= 0.25 && <Bar3 label="Their army, est." value={Math.min(1, country.army / 3000)} text={`${Math.round(country.army * (1 + (1 - k) * 0.3))}K`} color={TONE.ink} />}
          {country && k >= 0.4 && <p className="note2">Their leader's real temperament: {country.leader.personality}.</p>}
          <H sub="each needs a deep enough network">Operations</H>
          <div className="acts">
            {intelApi.covert.map((c) => (
              <button key={c.id} className="act" disabled={k < c.needs} title={c.description} onClick={() => dispatch({ type: "intel/covert", action: c.id, country: id })}>
                {c.label}<small>{k < c.needs ? `needs ${pct(c.needs, 0)} network` : `$${c.cost}M`}</small>
              </button>
            ))}
            <button className="act" onClick={() => dispatch({ type: "intel/stop_network", country: id })}>Go dormant<small>lower the risk</small></button>
          </div>
        </>
      )}
    </div>
  );
}

// the spy line and button on a country's field card
export const intelCard: CardSource = {
  kind: "country",
  meters: (game, id) => {
    const n = intelApi.getNetwork(game, id)?.strength ?? 0;
    return intelApi.isActive(game) ? [{ label: "Our spy network", value: n, text: pct(n, 0) }] : [];
  },
  actions: (game, id) => {
    if (!intelApi.isActive(game)) return [];
    const building = intelApi.getNetwork(game, id)?.building;
    return [
      building
        ? { id: "intel_file", label: "Spy operations", hint: "what our network can do", ui: "file" }
        : { id: "spies", label: "Grow spy network", hint: "slow, and they may notice", order: { type: "intel/build_network", country: id }, orderText: `A spy network goes into ${diplomacyApi.getCountryName(game, id)}` },
      { id: "dfile", label: "Diplomacy file", hint: "treaties, history, every action", ui: "file" },
    ];
  },
};

export const intelFileTabs: FileTab[] = [{ kind: "country", id: "intel", label: "Intelligence", component: CountryIntelSection }];

export { intelMode } from "./mapModes";
