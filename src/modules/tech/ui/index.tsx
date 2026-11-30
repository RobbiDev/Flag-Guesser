// research: what the scientists are working on now, and every branch with progress

import { techApi, type Branch } from "../index";
import { useDispatch, useGame } from "../../../ui/components";
import { ArcGauge, BigStat, Card2, H, Slider, Stamp } from "../../../ui/kit";

const BRANCHES: Array<[Branch, string]> = [["industry", "Industry"], ["military", "Military"], ["society", "Society"], ["information", "Information"]];

export function TechPanel() {
  const game = useGame();
  const dispatch = useDispatch();
  const state = techApi.getState(game);
  if (!state) return <p className="empty">Research is off.</p>;
  const current = state.current ? techApi.byId[state.current] : null;
  const share = current ? state.progress / techApi.cost(game, current) : 0;
  return (
    <div>
      <BigStat
        gauge={<ArcGauge value={share} label={current ? "CURRENT PROJECT" : "NOTHING CHOSEN"} />}
        rows={[
          ["Working on", current?.name ?? "Nothing"],
          ["Branch", current ? BRANCHES.find(([b]) => b === current.branch)?.[1] ?? "" : "Pick one"],
          ["Points a day", techApi.rate(game).toFixed(2)],
          ["Researched", String(state.researched.length)],
        ]}
      />
      <Slider label="Research budget" value={state.budget} min={0} max={200} step={5} text={`$${state.budget}M`} onChange={(value) => dispatch({ type: "tech/set_budget", value })} />
      {BRANCHES.map(([branch, label]) => (
        <div key={branch}>
          <H>{label}</H>
          {techApi.techs.filter((t) => t.branch === branch).map((t) => {
            const done = state.researched.includes(t.id);
            const open = techApi.available(game, t);
            const now = state.current === t.id;
            return (
              <Card2 key={t.id} style={{ opacity: done || open ? 1 : 0.55 }}>
                <div className="lawc">
                  <div>
                    <b>{t.name} <span className="mini">{t.year}</span></b>
                    <small>{t.description}{!done && !open ? ` Needs ${t.requires.map((r) => techApi.byId[r]?.name).join(", ")}.` : ""}</small>
                  </div>
                  {done ? <Stamp tone="blue">Done</Stamp> : open ? (
                    <button className={`pbtn ${now ? "on" : ""}`} onClick={() => dispatch({ type: "tech/research", techId: t.id })}>
                      {now ? `${Math.round(share * 100)}%` : "Research"}<small>{techApi.cost(game, t)} points</small>
                    </button>
                  ) : <Stamp tone="black">Locked</Stamp>}
                </div>
                {now && <div className="bar3"><span>Progress</span><div className="t"><i style={{ width: `${Math.round(share * 100)}%`, background: "#2f4f7a" }} /></div><b>{Math.round(share * 100)}%</b></div>}
              </Card2>
            );
          })}
        </div>
      ))}
      <p className="note2">Universities in your cities add research. Researching ahead of its time costs more.</p>
    </div>
  );
}
