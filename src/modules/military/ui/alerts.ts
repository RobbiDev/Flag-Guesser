// war: we're in one, and an enemy that would give in
import type { AlertDef } from "../../../ui/contrib";
import { diplomacyApi } from "../../diplomacy";
import { militaryApi } from "../index";

const ourWars = (game: Parameters<AlertDef["when"]>[0]) => diplomacyApi.getWarsOf(game, "USA");
const enemyOf = (game: Parameters<AlertDef["when"]>[0], w: ReturnType<typeof ourWars>[number]) => diplomacyApi.getCountryName(game, (w.attackers.includes("USA") ? w.defenders : w.attackers)[0] ?? "");

export const militaryAlerts: AlertDef[] = [
  { id: "at_war", icon: "war", tone: "bad", panel: "military",
    when: (game) => ourWars(game).length > 0,
    title: () => "We are at war",
    text: (game) => `At war with ${ourWars(game).map((w) => enemyOf(game, w)).join(", ")}. The military overlay (8) shows the front.` },
  { id: "peace_possible", icon: "handshake", art: "diplomacy", tone: "good", panel: "military",
    when: (game) => ourWars(game).some((w) => militaryApi.ourScore(game, w.id) >= militaryApi.peaceTerms.reparations.needs),
    title: () => "The enemy would give in",
    text: (game) => { const w = ourWars(game).find((x) => militaryApi.ourScore(game, x.id) >= militaryApi.peaceTerms.reparations.needs)!; return `${enemyOf(game, w)} is beaten badly enough to concede. War score ${Math.round(militaryApi.ourScore(game, w.id))}: make peace on our terms.`; } },
];
