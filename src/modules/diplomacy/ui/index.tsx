// the world panel (tension, crises, wars, trips, the league) and the
// country section shown when you click a foreign country

import { useState } from "react";
import { diplomacyApi, type Trip } from "../index";
import { Bar, KV, Tabs, useDispatch, useGame } from "../../../ui/components";

function name(game: ReturnType<typeof useGame>, id: string) {
  return diplomacyApi.getCountryName(game, id);
}

export function WorldPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const [tab, setTab] = useState<"overview" | "wars" | "treaties">("overview");
  const tension = diplomacyApi.getTension(game);
  const diplomats = diplomacyApi.getDiplomats(game);
  const assembly = diplomacyApi.getAssembly(game);
  return (
    <div>
      <div className="row between"><span className="muted">World tension</span><span className={tension > 70 ? "bad" : tension > 45 ? "warn" : ""}>{tension.toFixed(0)} / 100</span></div>
      <Bar value={tension / 100} tone={tension > 70 ? "bad" : ""} />
      <KV k="Influence" v={diplomacyApi.getInfluence(game).toFixed(0)} />
      <KV k="Diplomats on mission" v={`${diplomats.busy} of ${diplomats.total}`} />
      <KV k="How the world sees us" v={diplomacyApi.getWorldOpinion(game).toFixed(0)} />
      <Tabs tabs={[["overview", "Overview"], ["wars", "Wars"], ["treaties", "Treaties"]]} value={tab} onChange={setTab} />
      {tab === "overview" && (
        <>
          <h3>Crises</h3>
          {diplomacyApi.getCrises(game).length === 0 && <div className="muted small">No open crises.</div>}
          {diplomacyApi.getCrises(game).map((c) => (
            <div key={c.id} className="card">
              <div className="row between"><span className="title">{c.label}</span><span className="bad">{c.tension.toFixed(0)}</span></div>
              <div className="small muted">{name(game, c.aggressor)} against {name(game, c.target)}. At 100 it ends in war, unless someone gives in.</div>
              <Bar value={c.tension / 100} tone="bad" />
              <button className="small" style={{ marginTop: 6 }} disabled={diplomacyApi.getInfluence(game) < diplomacyApi.mediateCost} onClick={() => dispatch({ type: "diplomacy/mediate", crisisId: c.id })}>
                Mediate ({diplomacyApi.mediateCost} influence)
              </button>
            </div>
          ))}
          <h3>Trips abroad</h3>
          {diplomacyApi.getTrips(game).map((t) => (
            <div key={t.id} className="small muted">
              {t.envoy.replace("_", " ")} to {name(game, t.country)}: {diplomacyApi.tripGoals[t.goal]}.{" "}
              {game.meta.day < t.arriveDay ? `Arrives in ${t.arriveDay - game.meta.day} days.` : t.result ?? "In talks."}
            </div>
          ))}
          {diplomacyApi.getTrips(game).length === 0 && <div className="muted small">Nobody is traveling. Click a country on the map to send someone.</div>}
          <h3>Recent tension</h3>
          {diplomacyApi.getTensionLog(game).filter((l) => Math.abs(l.value) >= 1).slice(-8).reverse().map((l, i) => (
            <div key={i} className="small row between"><span className="muted">{l.label}</span><span className={l.value > 0 ? "bad" : "good"}>{l.value > 0 ? "+" : ""}{l.value}</span></div>
          ))}
          <h3>{assembly.name}</h3>
          <div className="small muted">{assembly.members.length} members. {assembly.members.includes("USA") ? "We are a member." : "The United States is not a member."}</div>
        </>
      )}
      {tab === "wars" && (
        <>
          {diplomacyApi.getWars(game).length === 0 && <div className="muted small">The world is at peace. For now.</div>}
          {diplomacyApi.getWars(game).map((w) => (
            <div key={w.id} className="card">
              <div className="title">{w.name}</div>
              <div className="small">{w.attackers.map((id) => name(game, id)).join(", ")} <span className="faint">vs</span> {w.defenders.map((id) => name(game, id)).join(", ")}</div>
              <div className="small muted">War score {w.score.toFixed(0)} (positive favors the attackers)</div>
              <Bar value={(w.score + 100) / 200} />
            </div>
          ))}
          {diplomacyApi.getPastWars(game).length > 0 && <h3>Past wars</h3>}
          {diplomacyApi.getPastWars(game).slice(-6).reverse().map((w) => (
            <div key={w.id} className="small muted">{w.name}: {w.score >= 100 ? `${name(game, w.attackers[0])} won` : w.score <= -100 ? `${name(game, w.target)} held` : "a stalemate"}</div>
          ))}
        </>
      )}
      {tab === "treaties" && (
        <table className="data">
          <thead><tr><th>Treaty</th><th>Between</th></tr></thead>
          <tbody>
            {diplomacyApi.getTreaties(game).map((t) => (
              <tr key={t.id}><td>{t.kind.replace(/_/g, " ")}</td><td>{name(game, t.a)} and {name(game, t.b)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const GOV_LABEL: Record<string, string> = {
  democracy: "Democracy", fascist: "Fascist state", communist: "Communist state", monarchy: "Monarchy", authoritarian: "Authoritarian regime", colony: "Dominion",
};

export function CountrySection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [goal, setGoal] = useState<Trip["goal"]>("support");
  const [envoy, setEnvoy] = useState<Trip["envoy"]>("secretary");
  const country = diplomacyApi.getCountry(game, id);
  if (!country) return <div className="muted">Unknown country.</div>;
  if (id === "USA") return <div className="muted">That's us. Click a state for details.</div>;
  const rel = diplomacyApi.getRelation(game, id);
  const opinion = diplomacyApi.getOpinionOfUs(game, id);
  const controlled = country.controller !== id;
  return (
    <div>
      {controlled && <div className="bad" style={{ marginBottom: 6 }}>Controlled by {name(game, country.controller)}</div>}
      <KV k="Government" v={GOV_LABEL[country.government]} />
      <KV k="Leader" v={`${country.leader.name} (${country.leader.personality})`} />
      <KV k="Capital" v={country.capital} />
      <KV k="Economy" v={`$${country.gdp.toFixed(1)}B`} />
      <KV k="Army" v={`${Math.round(country.army)}K men`} />
      <KV k="Bloc" v={country.alignment === "none" ? "Unaligned" : country.alignment} />
      <KV k="Stability" v={`${Math.round(country.stability * 100)}%`} />
      {country.civilWar && <KV k="Civil war" v={`${Math.round(country.civilWar.progress)}% to the end`} tone="bad" />}
      {rel && !controlled && (
        <>
          <h4>Relations with us</h4>
          <KV k="Opinion" v={opinion.toFixed(0)} tone={opinion > 20 ? "good" : opinion < -20 ? "bad" : ""} />
          <KV k="Trust / leverage" v={`${rel.trust.toFixed(0)} / ${rel.leverage.toFixed(0)}`} />
          <KV k="Embassy" v={rel.embassy ? "Yes" : "No"} />
          {rel.sanctions > 0 && <KV k="Our sanctions" v={rel.sanctions === 2 ? "Full embargo" : "Sanctions"} tone="bad" />}
          <h4>What they remember</h4>
          <div className="small">
            <div className="kv"><span className="k">Where we started</span><span>{rel.base}</span></div>
            {diplomacyApi.getMemory(game, id).slice(-6).reverse().map((m, i) => (
              <div key={i} className="kv"><span className="k">{m.label}</span><span className={m.current > 0 ? "good" : "bad"}>{m.current > 0 ? "+" : ""}{m.current.toFixed(0)}</span></div>
            ))}
          </div>
          <h4>Actions ({diplomacyApi.getInfluence(game).toFixed(0)} influence)</h4>
          <div className="row wrap" style={{ gap: 4 }}>
            {diplomacyApi.actions.map((action) => {
              const blocked = diplomacyApi.canDo(game, action.id, id);
              return (
                <button key={action.id} className="small" disabled={!!blocked} title={blocked ?? action.description} onClick={() => dispatch({ type: "diplomacy/action", action: action.id, target: id })}>
                  {action.label}{action.influence ? ` ${action.influence}` : ""}
                </button>
              );
            })}
          </div>
          <h4>Send someone</h4>
          <div className="row wrap">
            <select value={envoy} onChange={(e) => setEnvoy(e.target.value as Trip["envoy"])}>
              <option value="secretary">Secretary of State</option>
              <option value="vice_president">Vice President</option>
              <option value="president">The President</option>
            </select>
            <select value={goal} onChange={(e) => setGoal(e.target.value as Trip["goal"])}>
              {Object.entries(diplomacyApi.tripGoals).map(([g, label]) => <option key={g} value={g}>{label}</option>)}
            </select>
            <button className="small" disabled={diplomacyApi.getTrips(game).some((t) => t.envoy === envoy)} onClick={() => dispatch({ type: "diplomacy/trip", country: id, goal, envoy })}>Go</button>
          </div>
          <div className="faint small">Trips take days. Unstable or hostile hosts mean protests, incidents, or worse.</div>
          <h4>War</h4>
          {diplomacyApi.getWarsOf(game, "USA").some((w) => w.attackers.includes(id) || w.defenders.includes(id)) ? (
            <div className="bad small">We are at war with {country.name}. See the War Department.</div>
          ) : (
            <button className="small danger" onClick={() => { if (window.confirm(`Declare war on ${country.name}? Without a good reason, voters and the world will turn on you.`)) dispatch({ type: "diplomacy/declare_war", target: id }); }}>
              Declare war
            </button>
          )}
        </>
      )}
    </div>
  );
}
