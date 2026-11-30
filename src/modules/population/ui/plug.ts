// how the population module shows up outside its panel: the approval line on a state's card,
// the people tab of a state file, and approval and stability on the top bar

import type { GameState } from "../../../core";
import type { CardSource, FileTab, TopStat } from "../../../ui/contrib";
import { populationApi } from "../index";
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
    { id: "approval", label: "Approval", value: `${Math.round(a)}%`, num: a, higherIsBetter: true, panel: "people" },
    { id: "stability", label: "Stability", value: `${Math.round(s)}%`, num: s, higherIsBetter: true, panel: "people" },
  ];
}
