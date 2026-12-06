// the diplomacy screen: an overview of the blocs and the powers, the alliances (ours to run, theirs
// to read), every country's page, and the wars and crises. plus the country field card and top stats.

import { useState } from "react";
import { diplomacyApi } from "../index";
import { useDispatch, useGame } from "../../../ui/components";
import { ArcGauge, Bar3, BigStat, Card2, Chips, Empty, H, Stamp, Tabs, TONE } from "../../../ui/kit";
import { Flag } from "../../../ui/flags";
import type { CardSource, FileTab, TopStat } from "../../../ui/contrib";
import { signed as sgn } from "../../../ui/statkit";
import type { GameState } from "../../../core";
import { AlliancesView } from "./Alliances";
import { CountryPage, GOV_LABEL } from "./CountryPage";
import { AllianceTag, Choice, FlagName, NEUTRAL, nm, signed, standing, whenText } from "./bits";

const POWERS = ["GBR", "FRA", "GER", "ITA", "SOV", "JPN", "CHN", "CAN", "MEX"];
const name = nm;
type Tab = "overview" | "alliances" | "countries" | "wars";

export function WorldPanel() {
  const game = useGame();
  const [tab, setTab] = useState<Tab>("overview");
  const [alliance, setAlliance] = useState<string | null>(null);
  const [country, setCountry] = useState<string>("GBR");
  const crises = diplomacyApi.getCrises(game);
  const wars = diplomacyApi.getWars(game);
  const toAlliance = (id: string | null) => { setAlliance(id); setTab("alliances"); };
  const toCountry = (id: string) => { if (id !== "USA") { setCountry(id); setTab("countries"); } };
  const waiting = diplomacyApi.getBadge(game);
  return (
    <div className="dip">
      <Tabs tabs={[["overview", "Overview"], ["alliances", `Alliances${waiting ? ` (${waiting})` : ""}`], ["countries", "Countries"], ["wars", `Wars and crises (${wars.length + crises.length})`]]} value={tab} onChange={setTab} />
      {tab === "overview" && <Overview toAlliance={toAlliance} toCountry={toCountry} />}
      {tab === "alliances" && <AlliancesView pick={alliance} onPick={setAlliance} onCountry={toCountry} />}
      {tab === "countries" && <Countries pick={country} onPick={setCountry} onAlliance={toAlliance} />}
      {tab === "wars" && <WarsAndCrises />}
    </div>
  );
}

function Overview({ toAlliance, toCountry }: { toAlliance: (id: string | null) => void; toCountry: (id: string) => void }) {
  const game = useGame();
  const dispatch = useDispatch();
  const tension = diplomacyApi.getTension(game);
  const diplomats = diplomacyApi.getDiplomats(game);
  const alliances = diplomacyApi.getAlliances(game);
  const mine = diplomacyApi.getAllianceOf(game, "USA");
  const top = Math.max(...alliances.map((a) => diplomacyApi.getAlliancePower(game, a.id)), 1);
  const offers = diplomacyApi.getOffers(game);
  const warned = mine?.records.USA?.warnedDay;
  const trips = diplomacyApi.getTrips(game);
  return (
    <div className="dover">
      <div>
        <BigStat
          gauge={<ArcGauge value={tension / 100} label="WORLD TENSION" text={String(Math.round(tension))} />}
          rows={[
            ["Influence", `${Math.round(diplomacyApi.getInfluence(game))}, +${diplomacyApi.explainInfluence(game).value.toFixed(1)} a month`],
            ["Diplomats out", `${diplomats.busy} of ${diplomats.total}`],
            ["World opinion of us", signed(diplomacyApi.getWorldOpinion(game))],
            ["Wars in the world", String(diplomacyApi.getWars(game).length)],
          ]}
        />
        {(offers.length > 0 || (warned !== undefined && game.meta.day - warned < 60)) && (
          <>
            <H>Waiting on you</H>
            {offers.map((o) => {
              const a = diplomacyApi.getAlliance(game, o.allianceId);
              return a ? (
                <Card2 key={o.allianceId}>
                  <div className="lawc"><div><b>{name(game, a.leader)} asks us into {a.name}</b><small>Their wars would become ours. Open until {whenText(game, o.day + 180)}.</small></div><Stamp>Invitation</Stamp></div>
                  <div className="btns">
                    <button className="pbtn" onClick={() => toAlliance(a.id)}>Read the terms</button>
                    <button className="pbtn" onClick={() => dispatch({ type: "diplomacy/answer_offer", allianceId: a.id, accept: false })}>Decline</button>
                  </div>
                </Card2>
              ) : null;
            })}
            {mine && warned !== undefined && game.meta.day - warned < 60 && (
              <Card2 onClick={() => toAlliance(mine.id)}><div className="lawc"><div><b>{name(game, mine.leader)} says we are not keeping our promises</b><small>Catch up, or they will throw us out of {mine.name}.</small></div><Stamp>Warning</Stamp></div></Card2>
            )}
          </>
        )}
        <H sub="click one to open it">The alliances</H>
        {!mine && (
          <button className="dbloc none" onClick={() => toAlliance("new")}>
            <i style={{ background: "transparent", border: "2px dashed #2a231a" }} />
            <span><b>We stand alone</b><small>Found an alliance, or ask to join one.</small></span>
          </button>
        )}
        {alliances.map((a) => {
          const power = diplomacyApi.getAlliancePower(game, a.id);
          return (
            <button key={a.id} className="dbloc" onClick={() => toAlliance(a.id)}>
              <i style={{ background: a.color }} />
              <span>
                <b>{a.name}{a === mine ? (a.leader === "USA" ? " (yours)" : " (we are in it)") : ""}</b>
                <small>Led by {name(game, a.leader)}. {a.members.length} {a.members.length === 1 ? "member" : "members"}.</small>
                <span className="dflags">{a.members.slice(0, 14).map((m) => <Flag key={m} id={m} className="dflag" />)}{a.members.length > 14 && <em>+{a.members.length - 14}</em>}</span>
                <span className="dpower" title="Strength in arms, against the strongest alliance"><u style={{ width: `${Math.round((power / top) * 100)}%`, background: a.color }} /></span>
              </span>
            </button>
          );
        })}
      </div>
      <div>
        <H sub="click one for its page">The powers</H>
        <div className="dpowers">
          {POWERS.filter((id) => diplomacyApi.getCountry(game, id)).map((id) => {
            const o = diplomacyApi.getOpinionOfUs(game, id);
            const stand = standing(game, id);
            return (
              <button key={id} className="dp-row" onClick={() => toCountry(id)}>
                <FlagName game={game} id={id} />
                <AllianceTag game={game} country={id} />
                <span className="dp-bar" title={`Opinion of us ${signed(o)}`}><u style={{ width: `${(o + 100) / 2}%`, background: o >= 0 ? TONE.blue : TONE.bad }} /></span>
                <b>{signed(o)}</b>
                <em className={stand.tone === "red" ? "bad" : stand.tone === "blue" ? "blue" : ""}>{stand.text}</em>
              </button>
            );
          })}
        </div>
        <H>Trips abroad</H>
        {trips.length === 0 && <Empty>Nobody is traveling. Send someone from a country's page.</Empty>}
        {trips.map((t) => (
          <Card2 key={t.id}>
            <div className="lawc">
              <div><b>{t.envoy === "secretary" ? "The Secretary of State" : t.envoy === "president" ? "The President" : "The Vice President"} to {name(game, t.country)}</b><small>{diplomacyApi.tripGoals[t.goal]}. {game.meta.day < t.arriveDay ? `Arrives in ${t.arriveDay - game.meta.day} days.` : t.result ?? "In talks."}</small></div>
              <Stamp tone="blue">{game.meta.day < t.arriveDay ? "En route" : "Abroad"}</Stamp>
            </div>
          </Card2>
        ))}
      </div>
    </div>
  );
}

function Countries({ pick, onPick, onAlliance }: { pick: string; onPick: (id: string) => void; onAlliance: (id: string) => void }) {
  const game = useGame();
  const [find, setFind] = useState("");
  const list = diplomacyApi.getCountries(game)
    .filter((c) => c.id !== "USA" && c.name.toLowerCase().includes(find.trim().toLowerCase()))
    .sort((a, b) => Number(b.major) - Number(a.major) || b.gdp - a.gdp);
  return (
    <div className="dsplit">
      <nav className="dside" aria-label="Countries">
        <input type="text" placeholder="Find a country" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Find a country" />
        <div className="dlist">
          {list.map((c) => {
            const o = diplomacyApi.getOpinionOfUs(game, c.id);
            const a = diplomacyApi.getAllianceOf(game, c.id);
            return (
              <button key={c.id} className="dl-row" aria-pressed={c.id === pick} onClick={() => onPick(c.id)}>
                <Flag id={c.id} className="dflag" />
                <span>{c.name}</span>
                <i className="dsq" title={a?.name ?? "Unaligned"} style={{ background: c.controller !== c.id ? "transparent" : a?.color ?? NEUTRAL }} />
                <b className={o >= 0 ? "" : "bad"}>{signed(o)}</b>
              </button>
            );
          })}
        </div>
      </nav>
      <div className="dpage"><CountryPage key={pick} id={pick} onAlliance={onAlliance} /></div>
    </div>
  );
}

function Side({ ids }: { ids: string[] }) {
  const game = useGame();
  return <span className="dwside">{ids.length ? ids.map((id) => <FlagName key={id} game={game} id={id} />) : <em>nobody left</em>}</span>;
}

function WarsAndCrises() {
  const game = useGame();
  const dispatch = useDispatch();
  const crises = diplomacyApi.getCrises(game);
  const wars = diplomacyApi.getWars(game);
  const past = diplomacyApi.getPastWars(game);
  const influence = diplomacyApi.getInfluence(game);
  return (
    <div className="dover">
      <div>
        <H sub="at 100 it ends in war, unless someone gives in">Crises</H>
        {crises.length === 0 && <Empty>No open crises.</Empty>}
        {crises.map((c) => (
          <Card2 key={c.id}>
            <div className="lawc"><div><b>{c.label}</b><small>{name(game, c.aggressor)} against {name(game, c.target)}.</small></div><Stamp>{c.tension > 70 ? "Urgent" : "Crisis"}</Stamp></div>
            <Bar3 label="Tension" value={c.tension / 100} text={String(Math.round(c.tension))} color={TONE.bad} />
            <div className="btns"><Choice label="Mediate" cost={influence < diplomacyApi.mediateCost ? `needs ${diplomacyApi.mediateCost} influence` : `${diplomacyApi.mediateCost} influence. Cools it by 12.`} disabled={influence < diplomacyApi.mediateCost} onClick={() => dispatch({ type: "diplomacy/mediate", crisisId: c.id })} /></div>
          </Card2>
        ))}
        <H sub="what moved world tension lately">Tension</H>
        <Chips effects={diplomacyApi.getTensionLog(game).filter((l) => Math.abs(l.value) >= 1).slice(-8).reverse().map((l) => ({ icon: "opinion", good: l.value < 0, text: `${l.label} ${signed(l.value)}` }))} />
      </div>
      <div>
        <H>Wars</H>
        {wars.length === 0 && <Empty>The world is at peace. For now.</Empty>}
        {wars.map((w) => (
          <Card2 key={w.id}>
            <div className="lawc"><div><b>{w.name}</b><small>Since {whenText(game, w.startDay)}.</small></div><Stamp>{w.capitulated ? "Waiting for terms" : "At war"}</Stamp></div>
            <div className="dwar"><Side ids={w.attackers} /><b>against</b><Side ids={w.defenders} /></div>
            <Bar3 label="Who is winning" value={(w.score + 100) / 200} text={w.score > 5 ? "Attackers" : w.score < -5 ? "Defenders" : "Even"} color={w.score > 0 ? TONE.bad : TONE.blue} />
          </Card2>
        ))}
        {past.length > 0 && <H>Past wars</H>}
        {past.slice(-6).reverse().map((w) => (
          <Card2 key={w.id}><div className="lawc"><div><b>{w.name}</b><small>Began {whenText(game, w.startDay)}. {w.score >= 100 ? "The attackers won." : w.score <= -100 ? "The defenders held." : "It ended in a draw."}</small></div><Stamp tone="black">Over</Stamp></div></Card2>
        ))}
      </div>
    </div>
  );
}

// the foreign file tab in a country's folder: the same page, without the screen around it
export function CountrySection({ id }: { id: string }) {
  return <CountryPage id={id} />;
}

export const diplomacyBadge = (game: GameState) => diplomacyApi.getBadge(game);

// ---------- the country field card ----------
export const countryCard: CardSource = {
  kind: "country",
  header: (game, id) => {
    const c = diplomacyApi.getCountry(game, id);
    if (!c) return null;
    const rel = diplomacyApi.getRelation(game, id);
    return {
      title: c.name,
      leader: c.leader.name,
      sub: `${GOV_LABEL[c.government] ?? "Nation"}. ${diplomacyApi.getAllianceOf(game, id)?.name ?? "Unaligned"}. ${rel?.embassy ? "Embassy open." : "No embassy."}`,
      stamp: standing(game, id).text,
      stampTone: standing(game, id).tone,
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

export { diplomacyMode, alliancesMode } from "./mapModes";
export { EmbassyLayer, embassyRowCard } from "./Embassies";
