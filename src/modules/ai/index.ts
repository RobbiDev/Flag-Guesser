// ai: what the other powers want and when they go for it.
// the majors chase their goals (historically on schedule, dynamically when
// they think they can get away with it). everyone else just tries to survive
// and leans toward whoever they like when the world gets dangerous.

import { z } from "zod";
import { daysFromCivil, readSlice, type BusEvent, type GameModule, type GameState, type ModuleContext } from "../../core";
import { clockApi, CLOCK_EVENTS } from "../clock";
import { diplomacyApi } from "../diplomacy";

const goalSchema = z.object({
  id: z.string(),
  country: z.string(),
  kind: z.enum(["annex", "crisis", "war", "guarantee"]),
  target: z.string(),
  date: z.object({ year: z.number(), month: z.number(), day: z.number() }),
  label: z.string(),
  requires: z.string().optional(),
});
type Goal = z.infer<typeof goalSchema>;

export interface AiState {
  goals: Goal[];
  done: string[];
  failed: string[];
  log: Array<{ day: number; text: string }>;
}

const BOLDNESS: Record<string, number> = { aggressive: 0.09, greedy: 0.06, paranoid: 0.035, cautious: 0.012, idealist: 0.008 };

function log(state: AiState, ctx: ModuleContext, text: string) {
  state.log.push({ day: ctx.game.meta.day, text });
  if (state.log.length > 30) state.log.shift();
}

function act(state: AiState, goal: Goal, ctx: ModuleContext) {
  state.done.push(goal.id);
  const name = diplomacyApi.getCountryName(ctx.game, goal.country);
  switch (goal.kind) {
    case "annex": {
      // only works on a weak target nobody will fight for
      const target = diplomacyApi.getCountry(ctx.game, goal.target);
      const defenders = diplomacyApi.getAllies(ctx.game, goal.target).reduce((sum, id) => sum + diplomacyApi.getPower(ctx.game, id), 0);
      if (target && defenders < diplomacyApi.getPower(ctx.game, goal.country) * 0.5) {
        ctx.emit({ type: "diplomacy/annex", payload: { annexer: goal.country, target: goal.target } });
        log(state, ctx, `${name}: ${goal.label}`);
      } else {
        ctx.emit({ type: "diplomacy/start_crisis", payload: { aggressor: goal.country, target: goal.target, label: goal.label, goalId: goal.id } });
        log(state, ctx, `${name} pushes for ${goal.label}`);
      }
      break;
    }
    case "crisis":
      ctx.emit({ type: "diplomacy/start_crisis", payload: { aggressor: goal.country, target: goal.target, label: goal.label, goalId: goal.id } });
      log(state, ctx, `${name} opens a crisis: ${goal.label}`);
      break;
    case "war":
      ctx.emit({ type: "diplomacy/declare_war", payload: { attacker: goal.country, defender: goal.target, goal: "annex", label: goal.label } });
      log(state, ctx, `${name} goes to war: ${goal.label}`);
      break;
    case "guarantee":
      ctx.emit({ type: "diplomacy/add_treaty", payload: { kind: "guarantee", a: goal.country, b: goal.target } });
      log(state, ctx, `${name}: ${goal.label}`);
      break;
  }
}

function ready(state: AiState, goal: Goal, game: GameState): boolean {
  if (state.done.includes(goal.id) || state.failed.includes(goal.id)) return false;
  if (goal.requires && !state.done.includes(goal.requires)) return false;
  if (diplomacyApi.getController(game, goal.country) !== goal.country) return false;
  if (diplomacyApi.getController(game, goal.target) !== goal.target) return false;
  return true;
}

function tickAi(state: AiState, ctx: ModuleContext): AiState {
  if (!diplomacyApi.isActive(ctx.game) || clockApi.getMode(ctx.game) !== "historical") return state;
  // historical mode: the big moves happen on their real dates
  const today = daysFromCivil(clockApi.getDate(ctx.game));
  for (const goal of state.goals) {
    if (daysFromCivil(goal.date) === today && ready(state, goal, ctx.game)) act(state, goal, ctx);
  }
  return state;
}

function monthly(state: AiState, ctx: ModuleContext) {
  const game = ctx.game;
  const tension = diplomacyApi.getTension(game);
  const dynamic = clockApi.getMode(game) === "dynamic";
  const today = daysFromCivil(clockApi.getDate(game));

  for (const country of diplomacyApi.getCountries(game)) {
    if (country.id === "USA" || country.controller !== country.id) continue;
    // aggressive regimes build up; everyone rearms once the world gets scary
    const rearm = (country.leader.personality === "aggressive" ? 0.012 : 0) + (tension > 50 && country.major ? 0.008 : 0);
    if (rearm > 0) ctx.emit({ type: "diplomacy/army_change", payload: { country: country.id, factor: rearm } });
  }

  if (dynamic) {
    // dynamic mode: a goal is on the table from a year before its real date, and the ai rolls for it
    for (const goal of state.goals) {
      if (!ready(state, goal, game) || today < daysFromCivil(goal.date) - 365) continue;
      const country = diplomacyApi.getCountry(game, goal.country)!;
      const ours = diplomacyApi.getPower(game, goal.country);
      const theirs = diplomacyApi.getPower(game, goal.target) + diplomacyApi.getAllies(game, goal.target).reduce((sum, id) => sum + diplomacyApi.getPower(game, id), 0);
      const odds = Math.min(2, ours / Math.max(1, theirs));
      const chance = goal.kind === "guarantee" ? 0.08 : (BOLDNESS[country.leader.personality] ?? 0.02) * odds * (0.6 + tension / 100);
      if (ctx.rng.chance(chance)) act(state, goal, ctx);
      // too long overdue in a calm world: they give up on it
      else if (today > daysFromCivil(goal.date) + 1095 && tension < 30) state.failed.push(goal.id);
    }
  }

  // japan answers an american oil embargo
  const japan = diplomacyApi.getRelation(game, "JPN");
  if (japan?.sanctions === 2 && clockApi.getDate(game).year >= 1940 && !diplomacyApi.getWarsOf(game, "JPN").some((w) => w.attackers.includes("USA") || w.defenders.includes("USA"))) {
    if (ctx.rng.chance(0.07)) {
      ctx.emit({ type: "diplomacy/declare_war", payload: { attacker: "JPN", defender: "USA", goal: "territory", label: "The Pacific War" } });
      log(state, ctx, "Japan strikes the United States");
    }
  }

  // small countries lean toward the bloc they like once things get dangerous
  if (tension > 55) {
    for (const country of diplomacyApi.getCountries(game)) {
      if (country.major || country.alignment !== "none" || country.controller !== country.id) continue;
      let best = "none";
      let bestOpinion = 35;
      for (const [major, bloc] of [["GER", "axis"], ["GBR", "allies"], ["SOV", "comintern"]] as const) {
        const opinion = diplomacyApi.getAiOpinion(game, major, country.id);
        if (opinion > bestOpinion) { best = bloc; bestOpinion = opinion; }
      }
      if (best !== "none" && ctx.rng.chance(0.05)) {
        ctx.emit({ type: "diplomacy/set_alignment", payload: { country: country.id, alignment: best } });
        log(state, ctx, `${country.name} leans toward the ${best}`);
      }
    }
  }
}

function onAiEvent(state: AiState, event: BusEvent, ctx: ModuleContext): AiState {
  if (event.type === CLOCK_EVENTS.newMonth && diplomacyApi.isActive(ctx.game)) monthly(state, ctx);
  // a crisis that ends in a climbdown counts as a failed goal
  if (event.type === "diplomacy/crisis_resolved" && event.payload?.how === "backdown") {
    const goalId = String(event.payload.goalId ?? "");
    if (goalId) {
      state.done = state.done.filter((id) => id !== goalId);
      state.failed.push(goalId);
    }
  }
  return state;
}

export const aiModule: GameModule<AiState> = {
  id: "ai",
  dependsOn: ["diplomacy", "clock"],
  initState: ({ scenario }) => ({
    goals: z.object({ goals: z.array(goalSchema) }).parse(scenario.data.ai ?? { goals: [] }).goals,
    done: [],
    failed: [],
    log: [],
  }),
  tick: tickAi,
  onEvent: onAiEvent,
  // the dev menu can make the ai go for a goal right now
  handleOrder: (state, order, ctx) => {
    if (order.type === "ai/dev_trigger") {
      const goal = state.goals.find((g) => g.id === order.goalId);
      if (goal && ready(state, goal, ctx.game)) act(state, goal, ctx);
    }
    return state;
  },
};

export const aiApi = {
  getLog: (game: GameState) => readSlice<AiState>(game, "ai")?.log ?? [],
  getGoals: (game: GameState) => readSlice<AiState>(game, "ai")?.goals ?? [],
  getDone: (game: GameState) => readSlice<AiState>(game, "ai")?.done ?? [],
};
