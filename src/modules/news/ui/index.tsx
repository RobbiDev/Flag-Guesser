// the ticker along the bottom and the daily front page

import { newsApi } from "../index";
import { clockApi } from "../../clock";
import { formatDateLong } from "../../../core";
import { useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";

export function NewsTicker() {
  const game = useGame();
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const openPanel = useGameStore((s) => s.openPanel);
  const stories = newsApi.getStories(game).slice(-10).reverse();
  return (
    <div className="ticker">
      <div className="label" onClick={() => setOpenPanel(openPanel === "newspaper" ? null : "newspaper")}>THE NEWS</div>
      <div className="items" key={stories[0]?.id ?? 0}>
        {stories.map((s) => <span key={s.id}>{s.headline}</span>)}
      </div>
    </div>
  );
}

export function NewspaperOverlay() {
  const game = useGame();
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  if (openPanel !== "newspaper") return null;
  const front = newsApi.getFrontPage(game);
  const [lead, ...rest] = front;
  return (
    <div className="overlay" onClick={() => setOpenPanel(null)}>
      <div className="newspaper" onClick={(e) => e.stopPropagation()}>
        <div className="masthead">{newsApi.getPaperName(game)}</div>
        <div className="dateline">
          <span>{formatDateLong(clockApi.getDate(game))}</span>
          <span>Late city edition</span>
          <span>Three cents</span>
        </div>
        {lead ? (
          <>
            <div className="lead">{lead.headline}</div>
            <p style={{ marginTop: 0 }}>{lead.body}</p>
            <div className="cols">
              {rest.map((s) => (
                <div key={s.id} className="story">
                  <h5>{s.headline}</h5>
                  {s.body && <p>{s.body}</p>}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="lead">A QUIET DAY IN WASHINGTON</div>
        )}
        <div style={{ textAlign: "right", marginTop: 10 }}>
          <button onClick={() => setOpenPanel(null)}>Put the paper down</button>
        </div>
      </div>
    </div>
  );
}
