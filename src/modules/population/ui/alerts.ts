// the people: approval and stability falling
import type { AlertDef } from "../../../ui/contrib";
import { populationApi } from "../index";

export const populationAlerts: AlertDef[] = [
  { id: "approval_low", icon: "thumb", tone: "bad", panel: "people",
    when: (game) => populationApi.getApproval(game) < 40,
    title: () => "Approval is low",
    text: (game) => `Only ${Math.round(populationApi.getApproval(game))}% approve of you. Low approval loses elections and feeds unrest.` },
  { id: "stability_low", icon: "shieldcheck", tone: "bad", panel: "people",
    when: (game) => populationApi.getStability(game) < 45,
    title: () => "The country is unstable",
    text: (game) => `Stability is ${Math.round(populationApi.getStability(game))}%. Below half, strikes and uprisings get likely.` },
];
