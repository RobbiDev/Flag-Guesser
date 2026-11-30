// how the economy shows up outside its panel: unemployment on a state's card, the economy tab of a
// state file, and the treasury and unemployment on the top bar (with what moves them)

import type { GameState } from "../../../core";
import type { CardSource, FileTab, TopStat } from "../../../ui/contrib";
import { money } from "../../../ui/format";
import { reasonsFrom, signed } from "../../../ui/statkit";
import { territoryApi } from "../../territory";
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

const moneyDelta = (d: number) => `${d > 0 ? "+" : d < 0 ? "-" : ""}${money(Math.abs(d))}`;

export function economyStats(game: GameState): TopStat[] {
  if (!economyApi.isActive(game)) return [];
  const t = economyApi.getTreasury(game), u = economyApi.getNationalUnemployment(game);
  return [
    {
      id: "treasury", label: "Treasury", hint: "Cash on hand", icon: "money", value: money(t), num: t, higherIsBetter: true, panel: "budget", delta: moneyDelta,
      detail: (g) => {
        const b = economyApi.getBudget(g);
        const top = Math.max(b.totalRevenue, b.totalSpending, 1);
        const deficit = b.totalSpending - b.totalRevenue;
        return {
          about: "Cash the government holds. Taxes come in and spending goes out every day; when it runs low, the Treasury sells bonds and the debt grows.",
          history: economyApi.getHistory(g).map((h) => h.treasury),
          reasonsTitle: "Every year",
          reasons: [
            { label: "Taxes and tariffs", text: `+${money(b.totalRevenue)}`, good: true, weight: b.totalRevenue / top },
            { label: "Spending", text: `-${money(b.totalSpending)}`, good: false, weight: b.totalSpending / top },
            { label: deficit > 0 ? "Deficit" : "Surplus", text: moneyDelta(-deficit), good: deficit <= 0, weight: Math.abs(deficit) / top },
            { label: "National debt", text: money(economyApi.getDebt(g)), good: null },
          ],
          foot: "Click for the budget",
        };
      },
    },
    {
      id: "unemployment", label: "Unemployment", hint: "Share of workers out of a job", icon: "jobless", value: `${(u * 100).toFixed(1)}%`, num: u * 100, higherIsBetter: false, panel: "people", delta: (d) => `${signed(d)} pts`,
      detail: (g) => {
        const states = territoryApi.getStates(g).filter((s) => s.kind === "state").map((s) => ({ s, u: economyApi.getStateUnemployment(g, s.id) })).sort((a, b) => b.u - a.u);
        const growth = economyApi.explainGrowth(g);
        return {
          about: "Share of the labor force out of work, state by state. Each state drifts toward a target set by the Depression, its industries, public works and the laws.",
          history: economyApi.getHistory(g).map((h) => h.unemployment * 100),
          reasonsTitle: "Hardest hit",
          reasons: [
            ...states.slice(0, 3).map(({ s, u: x }) => ({ label: s.name, text: `${(x * 100).toFixed(1)}%`, good: false, weight: x / 0.4 })),
            ...states.slice(-1).map(({ s, u: x }) => ({ label: `Best: ${s.name}`, text: `${(x * 100).toFixed(1)}%`, good: true, weight: x / 0.4 })),
            { label: "Depression left", text: `${Math.round((economyApi.getSlump(g) / 0.25) * 100)}%`, good: null, weight: economyApi.getSlump(g) / 0.25 },
            ...reasonsFrom(growth.modifiers, (v) => `${signed(v * 100, 2)}% growth`, { min: 0.0005, limit: 2 }),
          ],
          foot: "Click for the people",
        };
      },
    },
  ];
}
