// how the population module shows up outside its panel: the approval line on a state's card,
// the people tab of a state file, and approval and stability on the top bar (with what moves them)

import type { GameState } from "../../../core";
import type { CardSource, FileTab, TopStat } from "../../../ui/contrib";
import { reasonsFrom, signed } from "../../../ui/statkit";
import { unrestApi } from "../../unrest";
import { GROUPS, populationApi } from "../index";
import { StatePeopleSection } from "./PeoplePanel";

export const populationCard: CardSource = {
  kind: "state",
  meters: (game, id) => (populationApi.isActive(game) ? [{ label: "Approval", value: populationApi.getStateMood(game, id) / 100, text: `${Math.round(populationApi.getStateMood(game, id))}%` }] : []),
};

export const peopleFileTabs: FileTab[] = [{ kind: "state", id: "people", label: "People", component: StatePeopleSection }];

export function populationStats(game: GameState): TopStat[] {
  if (!populationApi.isActive(game)) return [];
  const a = populationApi.getApproval(game), s = populationApi.getStability(game);
  return [
    {
      id: "approval", label: "Approval", hint: "Voters who approve of you", icon: "thumb", value: `${Math.round(a)}%`, num: a, higherIsBetter: true, panel: "people", delta: (d) => `${signed(d)} pts`,
      detail: (g) => {
        const national = populationApi.getApproval(g);
        const groups = GROUPS.map((info) => ({ info, x: populationApi.getGroupNational(g, info.id).approval })).sort((p, q) => (q.x - national) - (p.x - national));
        return {
          about: "How many voters approve of you, from eight groups in every state, weighted by how much each group votes. Each group drifts toward what your laws, the economy and events give it.",
          history: populationApi.getHistory(g).map((h) => h.approval),
          reasonsTitle: "Groups pulling it",
          reasons: [...groups.slice(0, 2), ...groups.slice(-3)].map(({ info, x }) => ({ label: info.label, text: `${Math.round(x)}%`, good: x >= national, weight: x / 100 })),
          foot: "Click for the people",
        };
      },
    },
    {
      id: "stability", label: "Stability", hint: "How calm the country is", icon: "shieldcheck", value: `${Math.round(s)}%`, num: s, higherIsBetter: true, panel: "people", delta: (d) => `${signed(d)} pts`,
      detail: (g) => {
        const why = populationApi.explainStability(g);
        const revolts = unrestApi.getActive(g).length;
        return {
          about: "How calm the country is. It starts at 100 and loses points to radicals and crime; some laws add or take a few. Low stability costs political capital and feeds uprisings.",
          history: populationApi.getHistory(g).map((h) => h.stability),
          reasonsTitle: "What sets it",
          reasons: [
            ...reasonsFrom(why.modifiers.filter((m) => m.source !== "base"), (v) => `${signed(v)} pts`, { min: 0.1 }),
            ...(revolts ? [{ label: "Uprisings now", text: String(revolts), good: false }] : []),
          ],
          foot: "Click for the people",
        };
      },
    },
  ];
}
