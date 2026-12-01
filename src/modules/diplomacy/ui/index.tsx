// the world: how the major powers see us (bars, blue friendly, red hostile), tension, crises,
// wars and trips. and the foreign file shown when you open a country from its field card.

import { useState } from "react";
import { diplomacyApi, type Trip } from "../index";
import { useDispatch, useGame } from "../../../ui/components";
import { ArcGauge, Bar3, BigStat, Card2, Chips, Empty, H, Person, Stamp, Tabs, TONE } from "../../../ui/kit";
import type { CardSource, FileTab, TopStat } from "../../../ui/contrib";
import { signed as sgn } from "../../../ui/statkit";
import type { GameState } from "../../../core";

const MAJORS = ["GBR", "FRA", "GER", "JPN", "ITA", "SOV", "CAN", "MEX", "CHN"];
const name = (game: GameState, id: string) => diplomacyApi.getCountryName(game, id);
const signed = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}`;

export function WorldPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const [tab, setTab] = useState<"powers" | "crises" | "wars" | "treaties">("powers");
  const tension = diplomacyApi.getTension(game);
  const diplomats = diplomacyApi.getDiplomats(game);
  const crises = diplomacyApi.getCrises(game);
  const wars = diplomacyApi.getWars(game);
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={tension / 100} label="WORLD TENSION" text={String(Math.round(tension))} />}
        rows={[
          ["Influence", Math.round(diplomacyApi.getInfluence(game)).toString()],
          ["Diplomats out", `${diplomats.busy} of ${diplomats.total}`],
          ["World opinion", signed(diplomacyApi.getWorldOpinion(game))],
          ["Wars", String(wars.length)],
        ]}
      />
      <Tabs tabs={[["powers", "The powers"], ["crises", `Crises (${crises.length})`], ["wars", "Wars"], ["treaties", "Treaties"]]} value={tab} onChange={setTab} />
      {tab === "powers" && (
        <>
          <H sub="opinion of the United States">The major powers</H>
          {MAJORS.filter((id) => diplomacyApi.getCountry(game, id)).map((id) => {
            const o = diplomacyApi.getOpinionOfUs(game, id);
            return <Bar3 key={id} label={name(game, id)} value={(o + 100) / 200} text={signed(o)} color={o >= 0 ? TONE.blue : TONE.bad} />;
          })}
          <H>Trips abroad</H>
          {diplomacyApi.getTrips(game).length === 0 && <Empty>Nobody is traveling. Click a country on the map to send someone.</Empty>}
          {diplomacyApi.getTrips(game).map((t) => (
            <Card2 key={t.id}>
              <div className="lawc">
                <div><b>{t.envoy.replace("_", " ")} to {name(game, t.country)}</b><small>{diplomacyApi.tripGoals[t.goal]}. {game.meta.day < t.arriveDay ? `Arrives in ${t.arriveDay - game.meta.day} days.` : t.result ?? "In talks."}</small></div>
                <Stamp tone="blue">{game.meta.day < t.arriveDay ? "En route" : "Abroad"}</Stamp>
              </div>
            </Card2>
          ))}
          <p className="note2">Click any country on the map to act on it.</p>
        </>
      )}
      {tab === "crises" && (
        <>
          {crises.length === 0 && <Empty>No open crises.</Empty>}
          {crises.map((c) => (
            <Card2 key={c.id}>
              <div className="lawc"><div><b>{c.label}</b><small>{name(game, c.aggressor)} against {name(game, c.target)}. At 100 it ends in war, unless someone gives in.</small></div><Stamp>{c.tension > 70 ? "Urgent" : "Crisis"}</Stamp></div>
              <Bar3 label="Tension" value={c.tension / 100} text={String(Math.round(c.tension))} color={TONE.bad} />
              <div className="btns"><button className="pbtn" disabled={diplomacyApi.getInfluence(game) < diplomacyApi.mediateCost} onClick={() => dispatch({ type: "diplomacy/mediate", crisisId: c.id })}>Mediate<small>{diplomacyApi.mediateCost} influence</small></button></div>
            </Card2>
          ))}
          <H sub="what moved it lately">Tension</H>
          <Chips effects={diplomacyApi.getTensionLog(game).filter((l) => Math.abs(l.value) >= 1).slice(-8).reverse().map((l) => ({ icon: "opinion", good: l.value < 0, text: `${l.label} ${signed(l.value)}` }))} />
        </>
      )}
      {tab === "wars" && (
        <>
          {wars.length === 0 && <Empty>The world is at peace. For now.</Empty>}
          {wars.map((w) => (
            <Card2 key={w.id}>
              <div className="lawc"><div><b>{w.name}</b><small>{w.attackers.map((id) => name(game, id)).join(", ")} against {w.defenders.map((id) => name(game, id)).join(", ")}</small></div><Stamp>At war</Stamp></div>
              <Bar3 label="War score" value={(w.score + 100) / 200} text={signed(w.score)} color={w.score > 0 ? TONE.bad : TONE.blue} title="Positive favors the attackers" />
            </Card2>
          ))}
          {diplomacyApi.getPastWars(game).length > 0 && <H>Past wars</H>}
          {diplomacyApi.getPastWars(game).slice(-6).reverse().map((w) => (
            <Card2 key={w.id}><div className="lawc"><div><b>{w.name}</b><small>{w.score >= 100 ? `${name(game, w.attackers[0])} won` : w.score <= -100 ? `${name(game, w.target)} held` : "A stalemate"}</small></div><Stamp tone="black">Over</Stamp></div></Card2>
          ))}
        </>
      )}
      {tab === "treaties" && (
        <>
          <H sub={diplomacyApi.getAssembly(game).members.includes("USA") ? "we are a member" : "we are not a member"}>{diplomacyApi.getAssembly(game).name}</H>
          <Bar3 label="Members" value={diplomacyApi.getAssembly(game).members.length / 60} text={String(diplomacyApi.getAssembly(game).members.length)} color={TONE.blue} />
          {diplomacyApi.getTreaties(game).length === 0 && <Empty>No treaties.</Empty>}
          {diplomacyApi.getTreaties(game).map((t) => (
            <Card2 key={t.id}><div className="lawc"><div><b>{t.kind.replace(/_/g, " ")}</b><small>{name(game, t.a)} and {name(game, t.b)}</small></div><Stamp tone="blue">Signed</Stamp></div></Card2>
          ))}
        </>
      )}
    </div>
  );
}

const GOV_LABEL: Record<string, string> = {
  democracy: "Democracy", fascist: "Fascist state", communist: "Communist state", monarchy: "Monarchy", authoritarian: "Authoritarian regime", colony: "Dominion",
};

// the foreign file: who they are, how they see us, and what we can do
export function CountrySection({ id }: { id: string }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [goal, setGoal] = useState<Trip["goal"]>("support");
  const [envoy, setEnvoy] = useState<Trip["envoy"]>("secretary");
  const country = diplomacyApi.getCountry(game, id);
  if (!country) return <Empty>Unknown country.</Empty>;
  const rel = diplomacyApi.getRelation(game, id);
  const opinion = diplomacyApi.getOpinionOfUs(game, id);
  const controlled = country.controller !== id;
  return (
    <div>
      <h2>{country.name}</h2>
      <p className="lede">{controlled ? `Controlled by ${name(game, country.controller)}.` : `${GOV_LABEL[country.government]}. Capital ${country.capital}.`}</p>
      <div className="split">
        <Person name={country.leader.name} lines={`Leads ${country.name}. Temperament: ${country.leader.personality}.`} />
        <div>
          <Bar3 label="Opinion of us" value={(opinion + 100) / 200} text={signed(opinion)} color={opinion >= 0 ? TONE.blue : TONE.bad} />
          <Bar3 label="Stability" value={country.stability} text={`${Math.round(country.stability * 100)}%`} color={TONE.ink} />
          <Bar3 label="Economy" value={Math.min(1, country.gdp / 90)} text={`$${country.gdp.toFixed(1)}B`} color={TONE.good} />
          <Bar3 label="Army" value={Math.min(1, country.army / 3000)} text={`${Math.round(country.army)}K`} color={TONE.bad} />
        </div>
      </div>
      {country.civilWar && <Bar3 label="Civil war" value={country.civilWar.progress / 100} text={`${Math.round(country.civilWar.progress)}%`} color={TONE.bad} />}
      {rel && !controlled && (
        <>
          <H sub={`${Math.round(diplomacyApi.getInfluence(game))} influence to spend`}>What we can do</H>
          <div className="acts">
            {diplomacyApi.actions.map((action) => {
              const blocked = diplomacyApi.canDo(game, action.id, id);
              return (
                <button key={action.id} className="act" disabled={!!blocked} title={blocked ?? action.description} onClick={() => dispatch({ type: "diplomacy/action", action: action.id, target: id })}>
                  {action.label}<small>{blocked ?? `${action.influence} influence${action.money ? `, $${action.money}M` : ""}`}</small>
                </button>
              );
            })}
          </div>
          <H sub={`trust ${Math.round(rel.trust)}, leverage ${Math.round(rel.leverage)}${rel.embassy ? ", embassy open" : ", no embassy"}`}>What they remember</H>
          <Chips effects={[{ icon: "opinion", good: rel.base >= 0, text: `Where we started ${signed(rel.base)}` }, ...diplomacyApi.getMemory(game, id).slice(-6).reverse().map((m) => ({ icon: "opinion", good: m.current > 0, text: `${m.label} ${signed(m.current)}` }))]} />
          <H sub="trips take days, and hostile hosts mean trouble">Send someone</H>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <select value={envoy} onChange={(e) => setEnvoy(e.target.value as Trip["envoy"])}>
              <option value="secretary">Secretary of State</option>
              <option value="vice_president">Vice President</option>
              <option value="president">The President</option>
            </select>
            <select value={goal} onChange={(e) => setGoal(e.target.value as Trip["goal"])}>
              {Object.entries(diplomacyApi.tripGoals).map(([g, label]) => <option key={g} value={g}>{label}</option>)}
            </select>
            <button className="pbtn" disabled={diplomacyApi.getTrips(game).some((t) => t.envoy === envoy)} onClick={() => dispatch({ type: "diplomacy/trip", country: id, goal, envoy })}>Go</button>
          </div>
          <H>War</H>
          {diplomacyApi.getWarsOf(game, "USA").some((w) => w.attackers.includes(id) || w.defenders.includes(id)) ? (
            <p className="note2">We are at war with {country.name}. See Military.</p>
          ) : (
            <button className="pbtn danger" onClick={() => { if (window.confirm(`Declare war on ${country.name}? Without a good reason, voters and the world will turn on you.`)) dispatch({ type: "diplomacy/declare_war", target: id }); }}>Declare war</button>
          )}
        </>
      )}
    </div>
  );
}

// ---------- the country field card ----------
export const countryCard: CardSource = {
  kind: "country",
  header: (game, id) => {
    const c = diplomacyApi.getCountry(game, id);
    if (!c) return null;
    const o = diplomacyApi.getOpinionOfUs(game, id);
    const atWar = diplomacyApi.getWarsOf(game, "USA").some((w) => w.attackers.includes(id) || w.defenders.includes(id));
    const rel = diplomacyApi.getRelation(game, id);
    return {
      title: c.name,
      leader: c.leader.name,
      sub: `${GOV_LABEL[c.government] ?? "Nation"}. ${rel?.embassy ? "Embassy open." : "No embassy."}`,
      stamp: atWar ? "At war" : o > 30 ? "Friendly" : o < -20 ? "Hostile" : "Neutral",
      stampTone: atWar || o < -20 ? "red" : o > 30 ? "blue" : "black",
    };
  },
  meters: (game, id) => {
    const o = diplomacyApi.getOpinionOfUs(game, id);
    return [{ label: "Opinion of us", value: (o + 100) / 200, text: signed(o) }];
  },
  actions: (game, id) => {
    const act = (action: string, label: string, hint: string) => {
      const blocked = diplomacyApi.canDo(game, action, id);
      const info = diplomacyApi.actions.find((a) => a.id === action);
      return { id: action, label, hint: blocked ?? hint ?? `${info?.influence ?? 0} influence`, disabled: !!blocked, order: { type: "diplomacy/action", action, target: id }, orderText: `${label}: ${name(game, id)}` };
    };
    const rel = diplomacyApi.getRelation(game, id);
    const busy = diplomacyApi.getTrips(game).some((t) => t.envoy === "secretary");
    return [
      rel?.embassy ? act("improve_relations", "Improve relations", "4 influence, uses a diplomat") : act("open_embassy", "Open embassy", "8 influence, most actions need one"),
      act("trade_agreement", "Trade deal", "15 influence, both economies grow"),
      { id: "trip", label: "Send the Secretary", hint: busy ? "already abroad" : "a trip, with some risk", disabled: busy, order: { type: "diplomacy/trip", country: id, goal: "support", envoy: "secretary" }, orderText: `The Secretary of State leaves for ${name(game, id)}` },
      act("sanctions", "Sanction", "10 influence, hurts both sides"),
    ];
  },
};

export const countryFileTabs: FileTab[] = [{ kind: "country", id: "country", label: "Foreign file", component: CountrySection }];

export function diplomacyStats(game: GameState): TopStat[] {
  if (!diplomacyApi.isActive(game)) return [];
  const t = diplomacyApi.getTension(game);
  const influence = diplomacyApi.getInfluence(game);
  return [
    {
      id: "tension", label: "World tension", hint: "How close the world is to war", icon: "swords", value: Math.round(t).toString(), num: t, higherIsBetter: false, panel: "world", delta: (d) => sgn(d),
      detail: (g) => {
        const log = diplomacyApi.getTensionLog(g);
        // rebuild the recent curve by walking the log back from today
        const history: number[] = [];
        let level = diplomacyApi.getTension(g);
        for (const entry of [...log].reverse().slice(0, 40)) { history.unshift(level); level -= entry.value; }
        const crises = diplomacyApi.getCrises(g);
        return {
          about: "How close the world is to a big war, 0 to 100. Crises, annexations and wars push it up; mediation and treaties bring it down. Above 70, wars spread.",
          history: history.length > 1 ? history : undefined,
          reasonsTitle: "What moved it lately",
          reasons: [
            ...crises.slice(0, 2).map((c) => ({ label: `Crisis: ${c.label}`, text: String(Math.round(c.tension)), good: false, weight: c.tension / 100 })),
            ...log.filter((l) => Math.abs(l.value) >= 1).slice(-5).reverse().map((l) => ({ label: l.label, text: sgn(l.value), good: l.value < 0 })),
          ],
          foot: "Click for the world",
        };
      },
    },
    {
      id: "influence", label: "Influence", hint: "Diplomatic pull to spend abroad", icon: "handshake", value: Math.round(influence).toString(), num: influence, higherIsBetter: true, panel: "world", delta: (d) => sgn(d, 0),
      detail: (g) => {
        const income = diplomacyApi.explainInfluence(g);
        const diplomats = diplomacyApi.getDiplomats(g);
        return {
          about: `What diplomacy runs on: embassies, deals, envoys and pressure all cost influence. You earn about ${income.value.toFixed(1)} a month, up to 150.`,
          reasonsTitle: "Earned each month",
          reasons: [
            ...income.modifiers.map((m) => ({ label: m.label, text: `${sgn(m.value)} a month`, good: m.value > 0, weight: Math.min(1, Math.abs(m.value) / 4) })),
            { label: "Diplomats out", text: `${diplomats.busy} of ${diplomats.total}`, good: null },
          ],
          foot: "Click for the world",
        };
      },
    },
  ];
}

export { diplomacyMode } from "./mapModes";
export { EmbassyLayer, embassyRowCard } from "./Embassies";
