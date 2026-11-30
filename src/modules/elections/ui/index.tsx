// elections: the next one, the days left, the opponent, an electoral vote bar, the close states
// where a campaign stop helps, and past results. plus the campaign button on a state's card.

import { electionsApi } from "../index";
import { executiveApi } from "../../executive";
import { territoryApi } from "../../territory";
import { clockApi } from "../../clock";
import { daysFromCivil, type GameState } from "../../../core";
import { useDispatch, useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { Bar3, BigStat, Card2, ArcGauge, H, Person, SeatChart, Stack, Stamp, TONE } from "../../../ui/kit";
import type { CardSource, FileTab } from "../../../ui/contrib";
import { demShare } from "./mapModes";
import { pct } from "../../../ui/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function forecastEV(game: GameState) {
  let mine = 0;
  let theirs = 0;
  for (const s of territoryApi.getStates(game)) {
    if (s.kind === "territory") continue;
    const ev = territoryApi.getElectoralVotes(game, s.id);
    if (electionsApi.forecast(game, s.id) >= 0.5) mine += ev;
    else theirs += ev;
  }
  return { mine, theirs };
}

export function daysToElection(game: GameState) {
  const next = electionsApi.getNextElection(game);
  return next ? daysFromCivil(next.date) - daysFromCivil(clockApi.getDate(game)) : null;
}

export function ElectionsPanel() {
  const game = useGame();
  const setMapMode = useGameStore((s) => s.setMapMode);
  const next = electionsApi.getNextElection(game);
  const challenger = electionsApi.getChallenger(game);
  const forecast = forecastEV(game);
  const results = electionsApi.getResults(game);
  const days = daysToElection(game);
  const party = executiveApi.getParty(game);
  const total = forecast.mine + forecast.theirs || 1;
  const close = territoryApi.getStates(game).filter((s) => s.kind === "state")
    .map((s) => ({ s, share: electionsApi.forecast(game, s.id) }))
    .sort((a, b) => Math.abs(a.share - 0.5) - Math.abs(b.share - 0.5)).slice(0, 8);
  const mineColor = party === "D" ? "#2f4f7a" : "#a3352a", theirColor = party === "D" ? "#a3352a" : "#2f4f7a";
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={forecast.mine / total} label="ELECTORAL VOTES" text={String(forecast.mine)} />}
        rows={[
          ["Next election", next ? `${MONTHS[next.date.month - 1]} ${next.date.day}, ${next.year}` : "None"],
          ["Days left", days !== null ? String(Math.max(0, days)) : "--"],
          ["Kind", next?.presidential ? "Presidential" : "Midterm"],
          ["Your opponent", next?.presidential && challenger ? `${challenger.name}` : "The other party"],
        ]}
      />
      <H sub="electoral votes, if it were today">The forecast</H>
      <Stack parts={[{ value: forecast.mine, color: mineColor, label: `${party} ${forecast.mine}` }, { value: forecast.theirs, color: theirColor, label: `${party === "D" ? "R" : "D"} ${forecast.theirs}` }]} />
      <small className="mini">{Math.floor(total / 2) + 1} needed to win.</small>
      {next?.presidential && challenger && <div style={{ marginTop: 8 }}><Person name={challenger.name} lines={`The challenger, from ${territoryApi.getStateName(game, challenger.homeState)}.`} /></div>}
      <div className="acts" style={{ gridTemplateColumns: "1fr" }}>
        <button className="act" onClick={() => setMapMode("elections")}>See every state on the map<small>the Votes map mode, key 0</small></button>
      </div>
      <H sub={`a stop costs ${electionsApi.campaignCost} capital`}>Closest states</H>
      {close.map(({ s, share }) => <CampaignRow key={s.id} stateId={s.id} share={share} />)}
      {results.length > 0 && <H>Past results</H>}
      {[...results].reverse().map((r) => (
        <Card2 key={r.year}>
          <div className="lawc">
            <div><b>{r.year} {r.presidential ? "presidential" : "midterm"}</b><small>{r.presidential ? `${r.incumbentEV} to ${r.challengerEV} electoral votes. Popular vote ${pct(r.popularShare)}.` : "The new Congress is seated."}</small></div>
            <Stamp tone={r.presidential ? (r.incumbentEV > r.challengerEV ? "blue" : "red") : "black"}>{r.presidential ? (r.incumbentEV > r.challengerEV ? "Won" : "Lost") : "Midterm"}</Stamp>
          </div>
          {r.houseAfter && <SeatChart seats={Object.entries(r.houseAfter).filter(([, n]) => n).map(([p, n]) => [n as number, p === "D" ? "#2f4f7a" : p === "R" ? "#a3352a" : "#6b5f4a"] as [number, string])} total={Object.values(r.houseAfter).reduce((t: number, n) => t + (n as number), 0)} />}
        </Card2>
      ))}
    </div>
  );
}

function CampaignRow({ stateId, share }: { stateId: string; share: number }) {
  const game = useGame();
  const dispatch = useDispatch();
  const visited = stateId in electionsApi.getCampaignStops(game);
  return (
    <div className="row">
      <div style={{ flex: 1 }}>
        <Bar3 label={`${territoryApi.getStateName(game, stateId)} (${territoryApi.getElectoralVotes(game, stateId)})`} value={share} text={pct(share, 1)} color={share >= 0.5 ? TONE.blue : TONE.bad} />
      </div>
      <button className="pbtn" disabled={visited || executiveApi.getCapital(game) < electionsApi.campaignCost} onClick={() => dispatch({ type: "elections/campaign", stateId })}>{visited ? "Visited" : "Campaign"}</button>
    </div>
  );
}

export function StateElectionSection({ id }: { id: string }) {
  const game = useGame();
  const s = territoryApi.getState(game, id);
  if (!s || s.kind === "territory") return <p className="empty">Territories don't vote for president.</p>;
  const d = demShare(game, id);
  return (
    <div>
      <h2>Next election</h2>
      <p className="lede">{territoryApi.getElectoralVotes(game, id)} electoral votes. {d >= 0.5 ? `Leans Democratic by ${Math.round((d - 0.5) * 200)}.` : `Leans Republican by ${Math.round((0.5 - d) * 200)}.`}</p>
      <CampaignRow stateId={id} share={electionsApi.forecast(game, id)} />
    </div>
  );
}

// in the last months before an election, a campaign stop shows up on a state's card
export const electionsCard: CardSource = {
  kind: "state",
  actions: (game, id) => {
    const days = daysToElection(game);
    const s = territoryApi.getState(game, id);
    if (!electionsApi.isActive(game) || days === null || days > 120 || days < 0 || !s || s.kind === "territory") return [];
    const visited = id in electionsApi.getCampaignStops(game);
    return [{ id: "campaign", label: "Campaign here", hint: visited ? "already visited" : `${electionsApi.campaignCost} capital, ${territoryApi.getElectoralVotes(game, id)} electoral votes`, disabled: visited || !executiveApi.canAfford(game, electionsApi.campaignCost), order: { type: "elections/campaign", stateId: id }, orderText: `Campaign stop in ${s.name}` }];
  },
};

export const electionFileTabs: FileTab[] = [{ kind: "state", id: "election", label: "Election", component: StateElectionSection }];

export { votesMode } from "./mapModes";
