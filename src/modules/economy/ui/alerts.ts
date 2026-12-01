// money trouble
import type { AlertDef } from "../../../ui/contrib";
import { money } from "../../../ui/format";
import { economyApi } from "../index";

export const economyAlerts: AlertDef[] = [
  { id: "treasury_empty", icon: "money", art: "budget", tone: "bad", panel: "budget",
    when: (game) => economyApi.getTreasury(game) < 0,
    title: () => "The treasury is empty",
    text: (game) => `We are ${money(-economyApi.getTreasury(game))} in the red and borrowing to pay the bills. Raise taxes or cut spending.` },
  { id: "unemployment_high", icon: "jobless", tone: "bad", panel: "budget",
    when: (game) => economyApi.getNationalUnemployment(game) > 0.2,
    title: () => "Mass unemployment",
    text: (game) => `${Math.round(economyApi.getNationalUnemployment(game) * 100)}% of workers have no job. Public works and the economy panel can help.` },
];
