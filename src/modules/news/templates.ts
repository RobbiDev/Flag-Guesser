// turning bus events into headlines. casual and punchy, like a real paper.

import type { BusEvent, GameState } from "../../core";
import { departmentsApi } from "../departments";
import { LAWS_BY_ID } from "../policy";
import type { Story } from "./state";

type Draft = Omit<Story, "id" | "day">;

export function storyFor(_game: GameState, event: BusEvent): Draft | null {
  const p = event.payload ?? {};
  switch (event.type) {
    case "events/fired":
      return { headline: String(p.headline ?? ""), body: String(p.summary ?? ""), kind: "event", weight: p.important ? 3 : 2 };
    case "congress/law_signed":
      return { headline: `${String(p.title).toUpperCase()} IS NOW LAW`, body: `The President signed it this afternoon with a handful of pens for the sponsors.`, kind: "congress", weight: 2 };
    case "congress/bill_failed":
      return { headline: `BILL DIES: ${String(p.title).toUpperCase()}`, body: String(p.reason ?? ""), kind: "congress", weight: 1 };
    case "congress/bill_passed":
      if (p.chamber !== "house") return null;
      return { headline: `HOUSE PASSES ${String(p.title).toUpperCase()}, ${p.yes} TO ${p.no}`, body: "The bill now goes to the Senate, where the real fight begins.", kind: "congress", weight: 1 };
    case "congress/bill_on_desk":
      return { headline: `${String(p.title).toUpperCase()} HEADS TO THE WHITE HOUSE`, body: "Will he sign it? The President's men aren't saying.", kind: "congress", weight: 1 };
    case "congress/veto_overridden":
      return { headline: `CONGRESS OVERRIDES VETO ON ${String(p.title).toUpperCase()}`, body: "A stinging rebuke to the White House.", kind: "congress", weight: 2 };
    case "policy/law_changed": {
      if (p.how !== "executive order") return null;
      const law = LAWS_BY_ID[String(p.lawId)];
      return { headline: `BY EXECUTIVE ORDER: ${law?.name.toUpperCase() ?? "NEW RULES"}`, body: `The President acted without Congress. Critics call it one-man government.`, kind: "politics", weight: 1 };
    }
    case "courts/case_filed":
      return { headline: `LAWSUIT TAKES AIM AT ${String(p.lawName).toUpperCase()}`, body: "Lawyers expect the case to reach the Supreme Court within the year.", kind: "court", weight: 1 };
    case "courts/vacancy":
      return { headline: `JUSTICE ${String(p.name).toUpperCase()} ${p.reason === "died" ? "DIES" : "RETIRES"}`, body: "The President gets to fill a seat on the Supreme Court.", kind: "court", weight: 2 };
    case "courts/justice_confirmed":
      return { headline: `SENATE CONFIRMS ${String(p.name).toUpperCase()} TO HIGH COURT`, body: "", kind: "court", weight: 1 };
    case "departments/secretary_changed": {
      const dept = departmentsApi.infoById[String(p.deptId)];
      const verb = p.how === "appointed" ? "TAKES OVER AT" : p.how === "fired" ? "OUSTED FROM" : p.how === "died" ? "DIES, LEAVING" : "QUITS";
      return { headline: `${String(p.name).toUpperCase()} ${verb} ${dept?.name.toUpperCase() ?? "THE CABINET"}`, body: "", kind: "politics", weight: 1 };
    }
    case "congress/confirmation_result":
      return { headline: `SENATE ${p.confirmed ? "CONFIRMS" : "REJECTS"} ${String(p.name).toUpperCase()}, ${p.yes} TO ${p.no}`, body: "", kind: "politics", weight: 1 };
    case "elections/results":
      return p.presidential
        ? { headline: `IT'S OFFICIAL: ${p.incumbentEV} TO ${p.challengerEV}`, body: "Electoral votes are in. The new Congress has been elected too.", kind: "politics", weight: 3 }
        : { headline: "THE NEW CONGRESS IS SET", body: "", kind: "politics", weight: 2 };
    case "executive/president_changed":
      return { headline: `${String(p.name).toUpperCase()} SWORN IN AS PRESIDENT`, body: p.how === "death" ? "The nation mourns." : "A new administration takes office.", kind: "politics", weight: 3 };
    case "executive/pardon_granted":
      return p.scandal ? { headline: "PARDON SCANDAL ROCKS WHITE HOUSE", body: "Questions about who asked for it, and why.", kind: "politics", weight: 2 } : null;
    case "economy/bonds_issued":
      return { headline: "TREASURY SELLS ANOTHER BILLION IN BONDS", body: "The debt keeps climbing.", kind: "economy", weight: 0 };
    case "diplomacy/war_declared":
      return { headline: `WAR: ${String(p.attackerName ?? p.attacker).toUpperCase()} ATTACKS ${String(p.defenderName ?? p.defender).toUpperCase()}`, body: "Europe holds its breath.", kind: "world", weight: 3 };
    case "diplomacy/peace":
      return { headline: `PEACE BETWEEN ${String(p.aName ?? p.a).toUpperCase()} AND ${String(p.bName ?? p.b).toUpperCase()}`, body: "", kind: "world", weight: 2 };
    case "diplomacy/capitulated":
      return { headline: `${String(p.countryName ?? p.country).toUpperCase()} SURRENDERS`, body: "Their generals ask for terms. The peace conference waits on the President.", kind: "world", weight: 3 };
    case "diplomacy/treaty_signed":
      return { headline: `U.S. SIGNS ${String(p.label ?? "TREATY").toUpperCase()} WITH ${String(p.countryName ?? p.country).toUpperCase()}`, body: "", kind: "world", weight: 1 };
    case "diplomacy/alliance_founded":
      return { headline: `PRESIDENT FOUNDS ${String(p.name).toUpperCase()}`, body: "Isolationists call it an entanglement. The White House calls it insurance.", kind: "world", weight: 2 };
    case "diplomacy/alliance_joined":
      return { headline: `${String(p.countryName).toUpperCase()} JOINS ${String(p.name).toUpperCase()}`, body: "", kind: "world", weight: p.country === "USA" ? 3 : 1 };
    case "diplomacy/alliance_left":
      return { headline: `${String(p.countryName).toUpperCase()} ${p.expelled ? "THROWN OUT OF" : "QUITS"} ${String(p.name).toUpperCase()}`, body: "", kind: "world", weight: 1 };
    case "diplomacy/alliance_offer":
      return { headline: `${String(p.leaderName).toUpperCase()} INVITES U.S. INTO ${String(p.name).toUpperCase()}`, body: "The offer waits on the President's desk.", kind: "world", weight: 2 };
    case "diplomacy/trip_result":
      return { headline: String(p.headline ?? "SECRETARY RETURNS FROM ABROAD"), body: String(p.text ?? ""), kind: "world", weight: 1 };
    case "military/battle":
      return { headline: String(p.headline ?? "FIGHTING ON THE FRONT"), body: "", kind: "world", weight: 2 };
    case "intel/exposed":
      return { headline: String(p.headline ?? "SPY RING EXPOSED"), body: "", kind: "world", weight: 2 };
    case "projects/completed":
      return { headline: `${String(p.name).toUpperCase()} IS FINISHED`, body: "Thousands turned out for the ribbon cutting.", kind: "economy", weight: 2 };
    case "unrest/siege_ended":
      return { headline: String(p.headline ?? "SIEGE ENDS"), body: "", kind: "politics", weight: 3 };
    default:
      return null;
  }
}
