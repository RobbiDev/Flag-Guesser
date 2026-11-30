import { daysFromCivil, type BusEvent, type ModuleContext } from "../../core";
import { charactersApi } from "../characters";
import { clockApi, CLOCK_EVENTS } from "../clock";
import { congressApi } from "../congress";
import { executiveApi, type Party } from "../executive";
import { territoryApi } from "../territory";
import { regimeApi } from "../regime";
import { incumbentShare, electionDay } from "./model";
import type { ElectionResult, ElectionsState } from "./state";

export const ELECTIONS_EVENTS = {
  held: "elections/held", // payload: { year, democraticShare, senateClass, presidential, presidentialMargin, incumbentWon }
  results: "elections/results",
  inaugurated: "elections/inaugurated",
} as const;

export function senateClassFor(year: number): 1 | 2 | 3 {
  const cycle = (((year - 1936) / 2) % 3 + 3) % 3;
  return ([2, 3, 1] as const)[cycle];
}

export function tickElections(state: ElectionsState, ctx: ModuleContext): ElectionsState {
  const game = ctx.game;
  const today = clockApi.getDate(game);
  if (state.pendingInauguration && game.meta.day >= state.pendingInauguration.day) {
    ctx.emit({ type: "executive/replace_president", payload: { party: state.pendingInauguration.party, name: state.pendingInauguration.name, how: "election" } });
    ctx.emit({ type: ELECTIONS_EVENTS.inaugurated, payload: { name: state.pendingInauguration.name } });
    state.pendingInauguration = null;
  }
  const day = electionDay(state.nextYear);
  if (today.year === day.year && today.month === day.month && today.day === day.day) {
    if (regimeApi.electionsDelayed(game)) {
      ctx.emit({ type: "elections/cancelled", payload: { year: state.nextYear } });
      state.nextYear += 2;
    } else {
      hold(state, ctx);
    }
  }
  return state;
}

function hold(state: ElectionsState, ctx: ModuleContext) {
  const game = ctx.game;
  const year = state.nextYear;
  const presidential = year % 4 === 0;
  const party: Party = executiveApi.getParty(game);
  const results: ElectionResult = {
    year, presidential, incumbentParty: party, states: [], incumbentEV: 0, challengerEV: 0, popularShare: 0, day: game.meta.day,
  };
  const democraticShare: Record<string, number> = {};
  let votes = 0;
  let incumbentVotes = 0;
  for (const s of territoryApi.getStates(game)) {
    if (s.kind === "territory") continue;
    let share = incumbentShare(game, s.id, !presidential) + ctx.rng.normal(0, 0.02);
    // campaign stops in the last two months help a little
    if (state.campaignStops[s.id] !== undefined && game.meta.day - state.campaignStops[s.id] < 70) share += 0.015;
    if (presidential && s.id === state.challenger.homeState) share -= 0.03;
    if (regimeApi.electionsRigged(game)) share += 0.08;
    share = Math.max(0.05, Math.min(0.95, share));
    democraticShare[s.id] = Math.round((party === "D" ? share : 1 - share) * 1000) / 1000;
    const ev = territoryApi.getElectoralVotes(game, s.id);
    const winner: Party = share >= 0.5 ? party : party === "D" ? "R" : "D";
    results.states.push({ stateId: s.id, incumbentShare: Math.round(share * 1000) / 1000, electoralVotes: ev, winner });
    if (winner === party) results.incumbentEV += ev;
    else results.challengerEV += ev;
    votes += s.population;
    incumbentVotes += s.population * share;
  }
  results.popularShare = votes ? Math.round((incumbentVotes / votes) * 1000) / 1000 : 0.5;
  const incumbentWon = results.incumbentEV > results.challengerEV;
  if (presidential) results.challenger = state.challenger.name;

  ctx.emit({
    type: ELECTIONS_EVENTS.held,
    payload: {
      year, presidential, democraticShare, senateClass: senateClassFor(year),
      presidentialMargin: results.popularShare - 0.5, incumbentWon,
    },
  });
  if (presidential && !incumbentWon) {
    const inauguration = daysFromCivil({ year: year + 1, month: 1, day: 20 }) - daysFromCivil(clockApi.getDate(game));
    state.pendingInauguration = { day: game.meta.day + inauguration, party: party === "D" ? "R" : "D", name: state.challenger.name.replace(/^Governor /, "") };
  }
  state.results.push(results);
  if (state.results.length > 20) state.results.shift();
  state.nextYear += 2;
  state.campaignStops = {};
  if (presidential) state.challenger = { name: `Governor ${charactersApi.name(ctx.rng)}`, homeState: ctx.rng.pick(territoryApi.getStateIds(game).length ? territoryApi.getStateIds(game) : ["OH"]) };
  state.pauseRequestedDay = game.meta.day;
}

export function onElectionsEvent(state: ElectionsState, event: BusEvent, ctx: ModuleContext): ElectionsState {
  // fill in the new congress once it has been seated
  if (event.type === "congress/composition_changed" && event.payload?.reason === "election") {
    const last = state.results[state.results.length - 1];
    if (last && last.day === ctx.game.meta.day - 1) {
      last.houseAfter = congressApi.getSeatCounts(ctx.game, "house");
      last.senateAfter = congressApi.getSeatCounts(ctx.game, "senate");
      ctx.emit({ type: ELECTIONS_EVENTS.results, payload: { year: last.year, presidential: last.presidential, incumbentEV: last.incumbentEV, challengerEV: last.challengerEV } });
    }
  }
  if (event.type === CLOCK_EVENTS.newYear) {
    // nothing yearly yet; kept so term limits can hook in
  }
  return state;
}
