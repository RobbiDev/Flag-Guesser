// one country: whose side it is on and how it sees us first, then everything we can do about it,
// grouped by kind, each with its cost beside it. also the "foreign file" tab of a country's folder.

import { useState } from "react";
import { useDispatch, useGame } from "../../../ui/components";
import { Bar3, Chips, Empty, H, Person, Stamp, TONE } from "../../../ui/kit";
import { diplomacyApi, type Trip } from "../index";
import { AllianceTag, Choice, Confirm, Step, nm, signed, standing, whenText } from "./bits";

export const GOV_LABEL: Record<string, string> = {
  democracy: "Democracy", fascist: "Fascist state", communist: "Communist state", monarchy: "Monarchy", authoritarian: "Authoritarian regime", colony: "Dominion",
};
const TREATY_LABEL: Record<string, string> = {
  trade_agreement: "Trade agreement", non_aggression: "Non-aggression pact", defensive_alliance: "Defense pact", military_access: "Military access", guarantee: "Guarantee",
  basing_rights: "Basing rights", puppet: "Runs their government", demilitarized: "Demilitarized", resource_rights: "Resource rights",
};
const GROUPS: Array<[string, string, string[]]> = [
  ["Relations", "slow and cheap", ["open_embassy", "improve_relations", "recall_ambassador", "close_embassy", "insult"]],
  ["Deals", "signed and kept", ["trade_agreement", "non_aggression", "defensive_alliance", "military_access", "guarantee"]],
  ["Money and arms", "buys goodwill", ["aid", "loan", "arms_deal"]],
  ["Pressure", "they remember it", ["sanctions", "embargo", "lift_sanctions", "demand"]],
];
const ENVOYS: Array<[Trip["envoy"], string]> = [["secretary", "Secretary of State"], ["vice_president", "Vice President"], ["president", "The President"]];

export function CountryPage({ id, onAlliance }: { id: string; onAlliance?: (allianceId: string) => void }) {
  const game = useGame();
  const dispatch = useDispatch();
  const [goal, setGoal] = useState<Trip["goal"]>("support");
  const [envoy, setEnvoy] = useState<Trip["envoy"]>("secretary");
  const country = diplomacyApi.getCountry(game, id);
  if (!country) return <Empty>Unknown country.</Empty>;
  if (id === "USA") return <Empty>That is us. Pick another country.</Empty>;
  const rel = diplomacyApi.getRelation(game, id);
  const opinion = diplomacyApi.getOpinionOfUs(game, id);
  const controlled = country.controller !== id;
  const stand = standing(game, id);
  const mine = diplomacyApi.getAllianceOf(game, "USA");
  const theirs = diplomacyApi.getAllianceOf(game, id);
  const defenders = diplomacyApi.getDefenders(game, id).filter((d) => d !== "USA");
  const treaties = diplomacyApi.getTreaties(game).filter((t) => (t.a === id && t.b === "USA") || (t.b === id && t.a === "USA"));
  const atWar = diplomacyApi.getWarsOf(game, "USA").some((w) => (w.attackers.includes(id) && w.defenders.includes("USA")) || (w.defenders.includes(id) && w.attackers.includes("USA")));
  const act = (actionId: string) => {
    const info = diplomacyApi.actions.find((a) => a.id === actionId)!;
    const blocked = diplomacyApi.canDo(game, actionId, id);
    return (
      <button key={actionId} className="dact" disabled={!!blocked} onClick={() => dispatch({ type: "diplomacy/action", action: actionId, target: id })}>
        <span><b>{info.label}</b><small>{info.description}</small></span>
        <em>{blocked ?? `${info.influence ? `${info.influence} influence` : "Free"}${info.money ? `, $${info.money}M` : ""}`}</em>
      </button>
    );
  };
  const hide = (a: string) => (a === "open_embassy" && rel?.embassy) || (a === "close_embassy" && !rel?.embassy) || (a === "lift_sanctions" && !rel?.sanctions) || (a === "improve_relations" && !rel?.embassy) || (a === "recall_ambassador" && !rel?.embassy);
  return (
    <div className="dcountry">
      <div className="dc-top">
        <Person name={country.leader.name} lines={`Leads ${country.name}. ${country.leader.personality[0].toUpperCase()}${country.leader.personality.slice(1)} by temperament.`} />
        <div>
          <h3 className="dtitle">{country.name} <Stamp tone={stand.tone}>{stand.text}</Stamp></h3>
          <p className="note2">{controlled ? `Controlled by ${nm(game, country.controller)}.` : `${GOV_LABEL[country.government]}. Capital ${country.capital}.`}</p>
          {!controlled && <AllianceTag game={game} country={id} onClick={onAlliance} />}
        </div>
      </div>
      {!controlled && (
        <>
          <Bar3 label="Opinion of us" value={(opinion + 100) / 200} text={signed(opinion)} color={opinion >= 0 ? TONE.blue : TONE.bad} />
          {rel && <Bar3 label="Trust in our word" value={rel.trust / 100} text={String(Math.round(rel.trust))} color={TONE.teal} />}
          {rel && <Bar3 label="Our leverage" value={rel.leverage / 100} text={String(Math.round(rel.leverage))} color={TONE.brass} title="What we hold over them: trade they need, money they owe" />}
        </>
      )}
      <div className="dc-facts">
        <span>Economy <b>${country.gdp.toFixed(1)}B</b></span>
        <span>Army <b>{Math.round(country.army)}K</b></span>
        <span>Stability <b>{Math.round(country.stability * 100)}%</b></span>
        {rel && <span>Embassy <b>{rel.embassy ? "Open" : "None"}</b></span>}
        {rel && rel.sanctions > 0 && <span className="bad">{rel.sanctions === 2 ? "Under our embargo" : "Under our sanctions"}</span>}
      </div>
      {country.civilWar && <Bar3 label="Civil war" value={country.civilWar.progress / 100} text={`${Math.round(country.civilWar.progress)}%`} color={TONE.bad} />}
      {treaties.length > 0 && <div className="dtreaties">{treaties.map((t) => <span key={t.id}>{TREATY_LABEL[t.kind] ?? t.kind}{t.startDay > 0 ? `, ${whenText(game, t.startDay)}` : ""}</span>)}</div>}

      {rel && !controlled && (
        <>
          <H sub={`${Math.round(diplomacyApi.getInfluence(game))} influence to spend`}>Alliance</H>
          {mine?.members.includes(id) ? (
            <p className="dfine">{country.name} stands with us in {mine.name}.{mine.leader === "USA" ? " Its report is on the alliance page." : ""}</p>
          ) : mine?.leader === "USA" ? (
            (() => {
              const answer = diplomacyApi.wouldJoin(game, mine.id, id);
              const blocked = diplomacyApi.canInvite(game, id);
              return (
                <div className="dinv1">
                  <div><b className={answer.accept ? "good" : "bad"}>{answer.accept ? `They would join ${mine.name}.` : "They would refuse an invitation."}</b>{!answer.accept && <span> {answer.reason}</span>}</div>
                  <Choice label="Invite" cost={blocked ?? `${diplomacyApi.alliance.costs.invite} influence`} disabled={!!blocked} onClick={() => dispatch({ type: "diplomacy/invite", country: id })} />
                </div>
              );
            })()
          ) : (
            <p className="dfine">{theirs ? `${theirs.leader === id ? "They lead" : "They belong to"} ${theirs.name}.` : "They belong to no alliance."}{mine ? "" : " Found an alliance of your own to invite them."}</p>
          )}
          {defenders.length > 0 && <p className="dfine">If they are attacked, these come to their side: {defenders.map((d) => nm(game, d)).join(", ")}.</p>}

          {GROUPS.map(([title, sub, ids]) => {
            const shown = ids.filter((a) => !hide(a));
            return shown.length ? <div key={title}><H sub={sub}>{title}</H><div className="dacts">{shown.map(act)}</div></div> : null;
          })}

          <H sub="trips take days, and hostile hosts mean trouble">Send someone</H>
          <Step n={1} title="Who goes">
            <div className="dseg">{ENVOYS.map(([e, label]) => <button key={e} aria-pressed={envoy === e} onClick={() => setEnvoy(e)}>{label}</button>)}</div>
          </Step>
          <Step n={2} title="What for">
            <div className="dseg">{Object.entries(diplomacyApi.tripGoals).map(([g, label]) => <button key={g} aria-pressed={goal === g} onClick={() => setGoal(g as Trip["goal"])}>{label}</button>)}</div>
          </Step>
          <Step n={3} title="Send them">
            {(() => { const busy = diplomacyApi.getTrips(game).some((t) => t.envoy === envoy); return <Choice label="Go" cost={busy ? "already abroad" : "Free. A president impresses most, and risks most."} disabled={busy} onClick={() => dispatch({ type: "diplomacy/trip", country: id, goal, envoy })} />; })()}
          </Step>

          <H sub={`where we started ${signed(rel.base)}`}>What they remember</H>
          {diplomacyApi.getMemory(game, id).length === 0 ? <p className="dfine">Nothing yet.</p> : <Chips effects={diplomacyApi.getMemory(game, id).slice(-8).reverse().map((m) => ({ icon: "opinion", good: m.current > 0, text: `${m.label} ${signed(m.current)}` }))} />}

          <H>War</H>
          {atWar ? <p className="dfine">We are at war with {country.name}. See Military.</p> : (
            <Confirm label="Declare war" sure={`Yes, declare war on ${country.name}`}
              warn={`${defenders.length ? `You will also be fighting ${defenders.map((d) => nm(game, d)).join(", ")}. ` : ""}${mine?.members.includes(id) ? "They are in our alliance: every member will trust us less. " : ""}Without a good reason, voters and the world turn on you.`}
              onYes={() => dispatch({ type: "diplomacy/declare_war", target: id })} />
          )}
        </>
      )}
    </div>
  );
}
