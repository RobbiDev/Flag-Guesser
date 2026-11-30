// news: the ticker and the daily paper react to everything on the bus

import { readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext } from "../../core";
import { CLOCK_EVENTS } from "../clock";
import { economyApi } from "../economy";
import { populationApi } from "../population";
import { initNewsState, type NewsState, type Story } from "./state";
import { storyFor } from "./templates";

function add(state: NewsState, day: number, draft: Omit<Story, "id" | "day">) {
  if (!draft.headline) return;
  state.stories.push({ ...draft, id: state.nextId++, day });
  if (state.stories.length > 80) state.stories.shift();
}

function onNewsEvent(state: NewsState, event: BusEvent, ctx: ModuleContext): NewsState {
  const day = ctx.game.meta.day;
  if (event.type === CLOCK_EVENTS.newMonth) {
    // the gallup poll and the jobs report, every month
    if (populationApi.isActive(ctx.game)) {
      const approval = populationApi.getApproval(ctx.game);
      add(state, day, {
        headline: `POLL: ${Math.round(approval)} PERCENT APPROVE OF THE PRESIDENT`,
        body: approval > 55 ? "The President remains popular." : approval < 45 ? "Trouble for the administration." : "The country is split.",
        kind: "poll", weight: 1,
      });
    }
    if (economyApi.isActive(ctx.game)) {
      const u = economyApi.getNationalUnemployment(ctx.game);
      add(state, day, { headline: `JOBLESS RATE AT ${(u * 100).toFixed(1)} PERCENT`, body: "", kind: "economy", weight: 0 });
    }
    return state;
  }
  const draft = storyFor(ctx.game, event);
  if (draft) add(state, day, draft);
  return state;
}

export const newsModule: GameModule<NewsState> = {
  id: "news",
  dependsOn: ["population", "economy", "departments"],
  initState: initNewsState,
  onEvent: onNewsEvent,
};

export const newsApi = {
  isActive: (game: GameState) => readSlice(game, "news") !== undefined,
  getStories: (game: GameState) => readSlice<NewsState>(game, "news")?.stories ?? [],
  getPaperName: (game: GameState) => readSlice<NewsState>(game, "news")?.paperName ?? "The Ledger",
  // what's on the front page: the last few days, biggest first
  getFrontPage(game: GameState): Story[] {
    const stories = newsApi.getStories(game);
    const recent = stories.filter((s) => game.meta.day - s.day <= 7);
    const pool = recent.length >= 3 ? recent : stories.slice(-8);
    return [...pool].sort((a, b) => b.weight - a.weight || b.day - a.day).slice(0, 7);
  },
};

export type { NewsState, Story } from "./state";
