// the news wire under the top bar, and the news view, which looks like the media of the day:
// a broadsheet in the 1930s and 40s, a tv bulletin from the 50s to the 80s, a website in the 90s
// and 2000s, and a live feed after that. outlet names are made up.

import { useEffect, useRef, useState } from "react";
import { newsApi } from "../index";
import { clockApi } from "../../clock";
import { addDays, type GameState } from "../../../core";
import { useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { SceneSvg, sceneKindFor, type SceneKind } from "../../events/ui";

type Story = ReturnType<typeof newsApi.getStories>[number];
type Era = "1936" | "1950" | "2001" | "2026";
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function eraOf(year: number): Era {
  if (year < 1950) return "1936";
  if (year < 1990) return "1950";
  if (year < 2020) return "2001";
  return "2026";
}
const OUTLET: Record<Era, string> = { 1936: "", 1950: "Evening News Bulletin", 2001: "NetLedger", 2026: "The Wire Room, live" };
const KIND_SCENE: Record<Story["kind"], SceneKind | null> = { event: null, congress: "hall", court: "court", politics: "hall", economy: "bank", world: "war", poll: "hall" };
const sceneFor = (s: Story): SceneKind => KIND_SCENE[s.kind] ?? sceneKindFor(s.headline);
const sentence = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

export function NewsWire() {
  const game = useGame();
  const setNews = useGameStore((s) => s.setNews);
  const stories = newsApi.getStories(game).slice(-8).reverse();
  const items = stories.length ? stories : [{ id: 0, headline: "A QUIET DAY IN WASHINGTON" } as Story];
  return (
    <div id="wire" className="steel" title="Open the news" onClick={() => setNews(true)}>
      <span className="tag">The news</span>
      <div className="clip">
        <div className="roll" key={items[0]?.id ?? 0}>
          {/* twice, so the loop is seamless */}
          {[...items, ...items].map((s, i) => <span key={i}>{s.headline}</span>)}
        </div>
      </div>
    </div>
  );
}

export function NewsView() {
  const game = useGame();
  const open = useGameStore((s) => s.newsOpen);
  const preview = useGameStore((s) => s.newsEra);
  const setNews = useGameStore((s) => s.setNews);
  if (!open) return null;
  const era = preview ? eraOf(preview) : eraOf(clockApi.getDate(game).year);
  const name = era === "1936" ? newsApi.getPaperName(game) : OUTLET[era];
  return (
    <section id="news" className="steel open" aria-label="The news">
      <div className="bar2">
        <b>{name}</b>
        <span className="cond" style={{ color: "#bdb4a0", fontSize: 13 }}>Preview era:</span>
        {(["1936", "1950", "2001", "2026"] as Era[]).map((e) => (
          <button key={e} aria-pressed={e === era} onClick={() => setNews(true, Number(e))}>{e === "1950" ? "1950s" : e}</button>
        ))}
        <button onClick={() => setNews(false)}>Close</button>
      </div>
      <div className="stage">
        <Front era={era} game={game} name={name} />
      </div>
    </section>
  );
}

function Front({ era, game, name }: { era: Era; game: GameState; name: string }) {
  const front = newsApi.getFrontPage(game);
  const all = newsApi.getStories(game).slice().reverse();
  const lead = front[0];
  const rest = front.slice(1);
  const delay = (i: number) => ({ animationDelay: `${i * 0.35}s` });
  const date = clockApi.getDate(game);
  const ago = (day: number) => { const d = game.meta.day - day; return d < 1 ? "Just now" : d < 2 ? "Yesterday" : `${d} days ago`; };
  const dateOf = (day: number) => { const d = addDays(date, day - game.meta.day); return `${d.day} ${MONTHS[d.month - 1]} ${d.year}`; };
  if (!lead) return <div className="paperN"><div className="mast">{name}</div><div className="lead"><h1>A quiet day in Washington</h1></div></div>;
  if (era === "1936") {
    const breaking = game.meta.day - all[0].day <= 1 && all[0].weight >= 2 ? all[0] : null;
    return (
      <div className="paperN">
        <div className="mast appear">{name}</div>
        <div className="dateline appear" style={delay(1)}><span>{dateOf(game.meta.day)}</span><span>Late city edition</span><span>Three cents</span></div>
        <div className="lead">
          <div>
            <h1 className="appear" style={delay(2)}>{lead.headline}</h1>
            <p className="appear" style={delay(3)}>{lead.body || "More on this story as it develops."}</p>
          </div>
          <figure className="photo appear" style={{ ...delay(3), margin: 0 }}>
            <SceneSvg kind={sceneFor(lead)} id={`news${lead.id}`} />
            <figcaption>Staff photograph, {dateOf(lead.day)}.</figcaption>
          </figure>
        </div>
        <div className="cols">
          {rest.slice(0, 3).map((s, i) => <div key={s.id} className="col appear" style={delay(4 + i)}><h3>{sentence(s.headline)}</h3>{s.body && <p>{s.body}</p>}</div>)}
        </div>
        {breaking && <div className="stop appear" style={delay(7)}><small>Stop the press</small>{breaking.headline}</div>}
      </div>
    );
  }
  if (era === "1950") {
    return (
      <div className="tv">
        <div className="crt">
          <div className="tcard appear"><small>News bulletin</small><h1>{lead.headline}</h1></div>
          <Teletype lines={rest.slice(0, 4).map((s) => `+++ ${s.headline}`)} />
          <div className="lower appear" style={delay(2)}>{lead.body || sentence(lead.headline)}</div>
        </div>
      </div>
    );
  }
  if (era === "2001") {
    return (
      <div className="web">
        <div className="win">
          <div className="title">NetLedger, Top Stories</div>
          <div className="addr">Address: http://www.netledger.web/top/</div>
          <div className="portal">
            <div className="logo appear">Net<i>Ledger</i></div>
            <div className="breaking appear" style={delay(1)}>BREAKING: {lead.headline}</div>
            <ul>{all.slice(0, 8).map((s, i) => <li key={s.id} className="appear" style={delay(2 + i * 0.6)}><a>{sentence(s.headline)}</a><br />{s.body} <span className="t">{ago(s.day)}</span></li>)}</ul>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="feed">
      <div className="top2">The Wire Room <span className="live">LIVE</span></div>
      {all.slice(0, 8).map((s, i) => <div key={s.id} className="post appear" style={delay(i * 0.7)}><small>{s.kind} · {ago(s.day)}</small><b>{sentence(s.headline)}</b>{s.body && <p>{s.body}</p>}</div>)}
    </div>
  );
}

// headlines print a letter at a time, like a teletype
function Teletype({ lines }: { lines: string[] }) {
  const [text, setText] = useState("");
  const key = lines.join("|");
  const ref = useRef(key);
  useEffect(() => {
    ref.current = key;
    let li = 0, ci = 0, out = "";
    const t = setInterval(() => {
      if (li >= lines.length) { clearInterval(t); return; }
      out += lines[li][ci++] ?? "";
      if (ci > lines[li].length) { out += "\n"; li++; ci = 0; }
      setText(out);
    }, 28);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <div className="teletype" style={{ whiteSpace: "pre-wrap" }}>{text}</div>;
}
