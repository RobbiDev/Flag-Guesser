// the news wire under the top bar, and the news view, which looks like the media of the day:
// a broadsheet up to the 1980s, a website in the 90s and 2000s, and a live feed after that.
// outlet names are made up.

import { useState } from "react";
import { newsApi } from "../index";
import { OUTLETS, outletById } from "./outlets";
import { clockApi } from "../../clock";
import { addDays, type GameState } from "../../../core";
import { useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { headlineCase } from "../../../ui/format";
import { Photo, pictureFor, type PictureId } from "../../../ui/eventArt";

type Story = ReturnType<typeof newsApi.getStories>[number];
type Era = "1936" | "2001" | "2026";
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function eraOf(year: number): Era {
  if (year < 1990) return "1936";
  if (year < 2020) return "2001";
  return "2026";
}
const OUTLET: Record<Era, string> = { 1936: "", 2001: "NetLedger", 2026: "The news online" };
// the press photo for a story: courts and polls always get theirs, the rest go by the words
const KIND_PIC: Record<Story["kind"], PictureId> = { event: "congress_vote", congress: "congress_vote", court: "supreme_court", politics: "radio_address", economy: "bank_run", world: "war_abroad", poll: "election_night" };
const picFor = (s: Story): PictureId => (s.kind === "court" || s.kind === "poll" ? KIND_PIC[s.kind] : pictureFor(`${s.headline} ${s.body ?? ""}`, undefined, KIND_PIC[s.kind]));
const sentence = headlineCase;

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
  const setNews = useGameStore((s) => s.setNews);
  if (!open) return null;
  const era = eraOf(clockApi.getDate(game).year);
  const name = era === "1936" ? newsApi.getPaperName(game) : OUTLET[era];
  return (
    <div className="newsmodal" onMouseDown={(e) => { if (e.target === e.currentTarget) setNews(false); }}>
      <section id="news" className="steel open" aria-label="The news">
        <div className="newsctl" aria-label="News controls">
          <button className="x" aria-label="Close" title="Close (Esc)" onClick={() => setNews(false)}>×</button>
        </div>
        <div className="stage">
          <Front era={era} game={game} name={name} />
        </div>
      </section>
    </div>
  );
}

function Front({ era, game, name }: { era: Era; game: GameState; name: string }) {
  const front = newsApi.getFrontPage(game);
  const all = newsApi.getStories(game).slice().reverse();
  const lead = front[0];
  const delay = (i: number) => ({ animationDelay: `${i * 0.25}s` });
  const date = clockApi.getDate(game);
  const ago = (day: number) => { const d = game.meta.day - day; return d < 1 ? "Today" : d < 2 ? "Yesterday" : `${d} days ago`; };
  const dateOf = (day: number) => { const d = addDays(date, day - game.meta.day); return `${d.day} ${MONTHS[d.month - 1]} ${d.year}`; };
  if (!lead) return <div className="paperN"><div className="mast">{name}</div><div className="lead"><div><h1>A Quiet Day in Washington</h1><p className="quiet">Nothing has gone to press yet. Stories land here as the days go by: what you sign, what Congress does, and what the world does to us.</p></div></div></div>;
  // everything after the lead, newest first, no repeats
  const others = [...front.slice(1), ...all.filter((s) => !front.includes(s))].filter((s) => s !== lead);
  if (era === "1936") {
    const cols = others.slice(0, 3);
    const also = others.slice(3, 6); // fills the column beside the photo
    const briefs = others.slice(6, 10);
    const breaking = game.meta.day - all[0].day <= 1 && all[0].weight >= 2 && all[0] !== lead ? all[0] : null;
    return (
      <div className="paperN">
        <div className="mast appear">{name}</div>
        <div className="dateline appear" style={delay(1)}><span>{dateOf(game.meta.day)}</span><span>Late city edition</span><span>Three cents</span></div>
        <div className="lead">
          <div>
            <h1 className={`appear ${lead.headline.length > 44 ? "long" : ""}`} style={delay(2)}>{lead.headline}</h1>
            <div className="byline appear" style={delay(3)}>By our Washington correspondent</div>
            <p className="appear" style={delay(3)}>{lead.body || "More on this story as it develops."}</p>
            {also.length > 0 && (
              <div className="also appear" style={delay(4)}>
                <div className="btitle">Also today</div>
                <ul>{also.map((s) => <li key={s.id}>{sentence(s.headline)}</li>)}</ul>
              </div>
            )}
          </div>
          <figure className="photo appear" style={{ ...delay(3), margin: 0 }}>
            <Photo id={picFor(lead)} size="rect" />
            <figcaption>Staff photograph, {dateOf(lead.day)}.</figcaption>
          </figure>
        </div>
        {cols.length > 0 && (
          <div className="cols">
            {cols.map((s, i) => <div key={s.id} className="col appear" style={delay(4 + i)}><h3>{sentence(s.headline)}</h3>{s.body && <p>{s.body}</p>}</div>)}
          </div>
        )}
        {breaking && <div className="stop appear" style={delay(7)}><small>Stop the press</small>{sentence(breaking.headline)}</div>}
        {briefs.length > 0 && (
          <div className="briefs appear" style={delay(7)}>
            <div className="btitle">In brief</div>
            <ul>{briefs.map((s) => <li key={s.id}><b>{sentence(s.headline)}</b><span>{dateOf(s.day)}</span></li>)}</ul>
          </div>
        )}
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
            <div className="breaking appear" style={delay(1)}>Breaking: {sentence(lead.headline)}</div>
            {lead.body && <p className="leadp">{lead.body}</p>}
            <ul>{others.slice(0, 6).map((s, i) => <li key={s.id} className="appear" style={delay(2 + i * 0.4)}><a>{sentence(s.headline)}</a> <span className="t">{ago(s.day)}</span>{s.body && <div>{s.body}</div>}</li>)}</ul>
          </div>
        </div>
      </div>
    );
  }
  return <ModernSite game={game} stories={all} ago={ago} />;
}

// ---------- the modern era: a news website, from whichever company you read ----------
const SECTION: Record<Story["kind"], string> = { event: "U.S.", congress: "Politics", court: "Justice", politics: "Politics", economy: "Business", world: "World", poll: "Polls" };
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function ModernSite({ game, stories, ago }: { game: GameState; stories: Story[]; ago: (day: number) => string }) {
  const [outletId, setOutletId] = useState(OUTLETS[0].id);
  const outlet = outletById(outletId);
  // each outlet leads with what it cares about: newer and weightier first, scaled by its slant
  const score = (st: Story) => (st.weight + 1) * (outlet.slant[st.kind] ?? 1) ** 2 - (game.meta.day - st.day) / 15;
  const ranked = [...stories].slice(0, 30).sort((x, y) => score(y) - score(x));
  const [hero, ...rest] = ranked;
  const cards = rest.slice(0, 3);
  // the latest column shows what the cards don't, newest first (repeats only on a slow news day)
  const unseen = stories.filter((st) => st !== hero && !cards.includes(st));
  const latest = (unseen.length >= 3 ? unseen : stories.filter((st) => st !== hero)).slice(0, 5);
  const d = clockApi.getDate(game);
  const dateText = `${WEEKDAYS[new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay()]}, ${MONTH_NAMES[d.month - 1]} ${d.day}, ${d.year}`;
  const breaking = stories[0] && game.meta.day - stories[0].day <= 2 && stories[0].weight >= 2 ? stories[0] : null;
  return (
    <div className={`msite ${outlet.dark ? "dark" : ""}`} style={{ ["--brand" as string]: outlet.color }}>
      <div className="m-outlets" role="tablist" aria-label="News outlets">
        <span>Read it from</span>
        {OUTLETS.map((o) => (
          <button key={o.id} role="tab" aria-selected={o.id === outlet.id} onClick={() => setOutletId(o.id)} style={{ ["--c" as string]: o.color }}>
            <i>{o.short}</i>{o.name}
          </button>
        ))}
      </div>
      <header className="m-head">
        <div className="m-logo"><i>{outlet.short}</i><div><b>{outlet.name}</b><small>{outlet.tagline}</small></div></div>
        <nav>{outlet.nav.map((n) => <span key={n}>{n}</span>)}</nav>
        <div className="m-date">{dateText}</div>
      </header>
      {breaking && <div className="m-breaking"><b>Breaking</b><span>{sentence(breaking.headline)}</span></div>}
      {!hero ? <p className="m-empty">A quiet news day.</p> : (
        <div className="m-main">
          <article className="m-hero appear">
            <div className="m-img"><Photo id={picFor(hero)} size="rect" /><em>{SECTION[hero.kind]}</em></div>
            <h1>{sentence(hero.headline)}</h1>
            {hero.body && <p>{hero.body}</p>}
            <small>{outlet.name} · {ago(hero.day)}</small>
          </article>
          <aside className="m-latest">
            <div className="m-title"><span className="m-dot" />Latest</div>
            <ol>
              {latest.map((st) => (
                <li key={st.id}><time>{ago(st.day)}</time><b>{sentence(st.headline)}</b></li>
              ))}
            </ol>
          </aside>
        </div>
      )}
      {cards.length > 0 && (
        <div className="m-cards">
          {cards.map((st, i) => (
            <article key={st.id} className="m-card appear" style={{ animationDelay: `${0.2 + i * 0.15}s` }}>
              <div className="m-thumb"><Photo id={picFor(st)} size="square" /></div>
              <em>{SECTION[st.kind]}</em>
              <b>{sentence(st.headline)}</b>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
