// the chief of staff: a short tip about whatever needs you most. ui only,
// reads module apis, can be switched off from the game menu.

import { useState } from "react";
import type { GameState } from "../core";
import { congressApi } from "../modules/congress";
import { courtsApi } from "../modules/courts";
import { diplomacyApi } from "../modules/diplomacy";
import { economyApi } from "../modules/economy";
import { electionsApi } from "../modules/elections";
import { executiveApi } from "../modules/executive";
import { populationApi } from "../modules/population";
import { territoryApi } from "../modules/territory";
import { useGameStore } from "./store";
import { clockApi } from "../modules/clock";
import { daysFromCivil } from "../core";

export function advisorEnabled(): boolean {
  try {
    return localStorage.getItem("mandate.advisor") !== "off";
  } catch {
    return true;
  }
}

export function setAdvisorEnabled(on: boolean) {
  try {
    localStorage.setItem("mandate.advisor", on ? "on" : "off");
  } catch {
    // not important
  }
}

// the most useful thing to say right now, in priority order
export function adviceFor(game: GameState): { text: string; panel?: string } | null {
  const desk = congressApi.getBillsOnDesk(game);
  if (desk.length) return { text: `"${desk[0].title}" is on your desk. Sign it or veto it.`, panel: "congress" };
  const crisis = diplomacyApi.getCrises(game).sort((a, b) => b.tension - a.tension)[0];
  if (crisis && crisis.tension > 60) return { text: `The ${crisis.label} crisis is at ${Math.round(crisis.tension)}. If it hits 100 it's war. You could mediate.`, panel: "world" };
  const next = electionsApi.getNextElection(game);
  if (next) {
    const days = daysFromCivil(next.date) - daysFromCivil(clockApi.getDate(game));
    if (days > 0 && days < 70) return { text: `${days} days to the election. Campaign stops in close states help.`, panel: "elections" };
  }
  const docket = courtsApi.getDocket(game).find((c) => courtsApi.forecast(game, c).strikeVotes > courtsApi.getSeats(game) / 2);
  if (docket) return { text: `The clerks think ${docket.name} will strike down a law. There isn't much you can do about the Court, short of something drastic.`, panel: "court" };
  if (economyApi.getTreasury(game) < 400 && economyApi.getDeficit(game) > 3000) return { text: "The Treasury is selling bonds every few weeks. The deficit can't run this hot forever.", panel: "economy" };
  if (populationApi.getApproval(game) < 45) return { text: "Your approval is slipping. Check which groups are angriest in the People panel.", panel: "people" };
  const worst = territoryApi.getStates(game).sort((a, b) => economyApi.getStateUnemployment(game, b.id) - economyApi.getStateUnemployment(game, a.id))[0];
  if (worst && economyApi.getStateUnemployment(game, worst.id) > 0.22) return { text: `${worst.name} has ${Math.round(economyApi.getStateUnemployment(game, worst.id) * 100)}% unemployment. A project there would put people to work.`, panel: "projects" };
  if (executiveApi.getCapital(game) > 120) return { text: "You're sitting on a lot of political capital. Spend it on a bill before Congress forgets who you are.", panel: "laws" };
  if (diplomacyApi.getInfluence(game) > 80) return { text: "You have influence to spare. A trade deal or two would help the economy.", panel: "world" };
  return null;
}

export function Advisor() {
  const game = useGameStore((s) => s.game)!;
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const [hidden, setHidden] = useState<string | null>(null);
  if (!advisorEnabled()) return null;
  const advice = adviceFor(game);
  if (!advice || advice.text === hidden) return null;
  return (
    <div className="advisor">
      <div className="row between">
        <span className="who">Chief of staff</span>
        <button className="small ghost" onClick={() => setHidden(advice.text)}>Got it</button>
      </div>
      <div className="small" style={{ margin: "4px 0" }}>{advice.text}</div>
      {advice.panel && <button className="small" onClick={() => setOpenPanel(advice.panel!)}>Show me</button>}
    </div>
  );
}
