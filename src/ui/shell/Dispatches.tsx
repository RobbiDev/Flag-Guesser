// torn paper slips stacked left of the rail: events waiting on you, orders you just gave,
// the chief of staff's advice and the big stories. they hide while a rail panel is open.

import { useEffect, useState } from "react";
import { eventsApi, fillText } from "../../modules/events";
import { newsApi } from "../../modules/news";
import { territoryApi } from "../../modules/territory";
import { clockApi } from "../../modules/clock";
import { addDays, type GameState } from "../../core";
import { useGameStore } from "../store";
import { adviceFor, advisorEnabled } from "../Advisor";
import { Stamp } from "../kit";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
function dateOf(game: GameState, day: number) {
  const d = addDays(clockApi.getDate(game), day - game.meta.day);
  return `${d.day} ${MONTHS[d.month - 1]} ${d.year}`;
}

interface ShownSlip {
  key: string;
  stamp: string;
  tone: "red" | "blue" | "black";
  title: string;
  text: string;
  date: string;
  order?: boolean;
  open: () => void;
}

export function Dispatches() {
  const game = useGameStore((s) => s.game)!;
  const slips = useGameStore((s) => s.slips);
  const dismissed = useGameStore((s) => s.dismissed);
  const store = useGameStore.getState;
  const [, setNow] = useState(0);
  // order slips fade after a few seconds
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const list: ShownSlip[] = [];
  for (const e of eventsApi.getPending(game)) {
    const def = eventsApi.getDef(e.eventId);
    if (!def) continue;
    const where = e.stateId ? territoryApi.getStateName(game, e.stateId) : fillText(def.kicker, e.vars);
    list.push({ key: `event:${e.id}`, stamp: def.important ? "Urgent" : "Report", tone: def.important ? "red" : "black", title: fillText(def.title, e.vars), text: where, date: dateOf(game, e.day), open: () => store().openFile({ kind: "event", id: e.id }) });
  }
  for (const s of slips) {
    if (s.expires && s.expires < Date.now()) continue;
    list.push({ key: `slip:${s.id}`, stamp: s.stamp, tone: "blue", title: s.title, text: s.text, date: dateOf(game, s.day), order: s.kind === "order", open: () => store().dismiss(`slip:${s.id}`) });
  }
  if (advisorEnabled()) {
    const advice = adviceFor(game);
    if (advice) {
      const key = `advice:${advice.text}`;
      list.push({ key, stamp: "Report", tone: "black", title: "Chief of staff", text: advice.text, date: dateOf(game, game.meta.day), open: () => { store().dismiss(key); if (advice.panel) store().setOpenPanel(advice.panel); } });
    }
  }
  for (const story of newsApi.getStories(game).filter((s) => s.weight >= 3 && game.meta.day - s.day <= 3).slice(-2).reverse()) {
    const key = `story:${story.id}`;
    list.push({ key, stamp: "Wire", tone: "black", title: sentence(story.headline), text: story.body, date: dateOf(game, story.day), open: () => { store().dismiss(key); store().setNews(true); } });
  }
  if (game.meta.day < 45) {
    list.push({ key: "welcome", stamp: "Report", tone: "black", title: "Welcome, Mr. President", text: "Click any state, city or country on the map to act on it. News lands here.", date: dateOf(game, 0), open: () => store().dismiss("welcome") });
  }

  const shown = list.filter((s) => !dismissed.includes(s.key)).slice(0, 5);
  return (
    <aside id="dispatches" aria-live="polite" aria-label="Dispatches">
      {shown.map((s) => (
        <div key={s.key} className={`slip paper new ${s.order ? "order" : ""}`} role="button" tabIndex={0} onClick={s.open} onKeyDown={(e) => e.key === "Enter" && s.open()}>
          <div className="k"><Stamp tone={s.tone}>{s.stamp}</Stamp><small>{s.date}</small></div>
          <h4>{s.title}</h4>
          {s.text && <p>{s.text}</p>}
        </div>
      ))}
    </aside>
  );
}

// "SPEAKER BYRNS DIES SUDDENLY" reads better as a title in mixed case
function sentence(text: string) {
  const lower = text.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
