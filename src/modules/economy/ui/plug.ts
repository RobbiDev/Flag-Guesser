// how the economy shows up outside its panel: unemployment on a state's card, the economy tab of a
// state file, and the treasury and unemployment on the top bar

import type { GameState } from "../../../core";
import type { CardSource, FileTab, TopStat } from "../../../ui/contrib";
import { money } from "../../../ui/format";
import { economyApi } from "../index";
import { StateEconomySection } from "./StateEconomy";

export const economyCard: CardSource = {
  kind: "state",
  meters: (game, id) => {
    if (!economyApi.isActive(game)) return [];
    const u = economyApi.getStateUnemployment(game, id);
    return [{ label: "Unemployment", value: u / 0.35, text: `${(u * 100).toFixed(0)}%` }];
  },
};

export const economyFileTabs: FileTab[] = [{ kind: "state", id: "economy", label: "Economy", component: StateEconomySection }];

export function economyStats(game: GameState): TopStat[] {
  if (!economyApi.isActive(game)) return [];
  const t = economyApi.getTreasury(game), u = economyApi.getNationalUnemployment(game);
  return [
    { id: "treasury", label: "Treasury", value: money(t), num: t, higherIsBetter: true, panel: "budget", title: `Deficit ${money(economyApi.getDeficit(game))} a year` },
    { id: "unemployment", label: "Unemployment", value: `${(u * 100).toFixed(1)}%`, num: u * 100, higherIsBetter: false, panel: "people" },
  ];
}
