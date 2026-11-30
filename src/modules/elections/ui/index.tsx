// the next election, the forecast, and past results

import { electionsApi } from "../index";
import { executiveApi } from "../../executive";
import { territoryApi } from "../../territory";
import { formatDate } from "../../../core";
import { KV, useDispatch, useGame } from "../../../ui/components";
import { pct } from "../../../ui/format";

export function forecastEV(game: Parameters<typeof electionsApi.forecast>[0]) {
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

export function ElectionsPanel() {
  const game = useGame();
  const next = electionsApi.getNextElection(game);
  const challenger = electionsApi.getChallenger(game);
  const forecast = forecastEV(game);
  const results = electionsApi.getResults(game);
  const close = territoryApi
    .getStates(game)
    .filter((s) => s.kind === "state")
    .map((s) => ({ s, share: electionsApi.forecast(game, s.id) }))
    .sort((a, b) => Math.abs(a.share - 0.5) - Math.abs(b.share - 0.5))
    .slice(0, 10);
  return (
    <div>
      {next && <KV k="Next election" v={`${formatDate(next.date)} (${next.presidential ? "presidential" : "midterm"})`} />}
      {next?.presidential && challenger && <KV k="Opponent" v={`${challenger.name} of ${territoryApi.getStateName(game, challenger.homeState)}`} />}
      <KV k="If it were held today" v={`${forecast.mine} to ${forecast.theirs} electoral votes`} tone={forecast.mine >= 266 ? "good" : "bad"} />
      <div className="faint small">Switch the map to Election mode to see every state, and click a state to campaign there.</div>
      <h3>Closest states</h3>
      {close.map(({ s, share }) => <CampaignRow key={s.id} stateId={s.id} share={share} />)}
      {results.length > 0 && <h3>Past results</h3>}
      {[...results].reverse().map((r) => (
        <div key={r.year} className="card small">
          <div className="title">{r.year} {r.presidential ? "Presidential" : "Midterm"}</div>
          {r.presidential && <div>{r.incumbentEV} to {r.challengerEV} electoral votes. Popular vote {pct(r.popularShare)}.</div>}
          {r.houseAfter && <div className="muted">New House: {Object.entries(r.houseAfter).filter(([, n]) => n).map(([p, n]) => `${p} ${n}`).join(", ")}. Senate: {Object.entries(r.senateAfter ?? {}).filter(([, n]) => n).map(([p, n]) => `${p} ${n}`).join(", ")}</div>}
        </div>
      ))}
    </div>
  );
}

function CampaignRow({ stateId, share }: { stateId: string; share: number }) {
  const game = useGame();
  const dispatch = useDispatch();
  const visited = stateId in electionsApi.getCampaignStops(game);
  return (
    <div className="row between small" style={{ padding: "3px 0", borderBottom: "1px solid var(--line)" }}>
      <span>{territoryApi.getStateName(game, stateId)} ({territoryApi.getElectoralVotes(game, stateId)} EV)</span>
      <span className="row">
        <span className={share >= 0.5 ? "good" : "bad"}>{pct(share, 1)}</span>
        <button className="small" disabled={visited || executiveApi.getCapital(game) < electionsApi.campaignCost} onClick={() => dispatch({ type: "elections/campaign", stateId })}>
          {visited ? "Visited" : `Campaign (${electionsApi.campaignCost} PC)`}
        </button>
      </span>
    </div>
  );
}

export function StateElectionSection({ id }: { id: string }) {
  const game = useGame();
  const s = territoryApi.getState(game, id);
  if (!s || s.kind === "territory") return <div className="muted small">Territories don't vote for president.</div>;
  return <CampaignRow stateId={id} share={electionsApi.forecast(game, id)} />;
}
