// uprisings and sieges. each siege plays out day by day in its own scene.

import { unrestApi, type Revolt, type Squeeze } from "../index";
import { Bar, KV, useDispatch, useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { pct } from "../../../ui/format";

export function UnrestPanel() {
  const game = useGame();
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const revolts = unrestApi.getRevolts(game);
  return (
    <div>
      {revolts.length === 0 && <div className="muted">No uprisings. When a state's radicals get strong enough, one will start.</div>}
      {revolts.map((r) => (
        <div key={r.id} className={`card ${r.ended ? "" : "selected"}`}>
          <div className="row between">
            <span className="title">{r.place}</span>
            <span className={r.ended ? "muted small" : "bad small"}>{r.ended ? r.ended.how.replace("_", " ") : r.perimeter.active ? "Under siege" : "In revolt"}</span>
          </div>
          <div className="small muted">Led by {r.leader}, angry about {r.cause}.</div>
          {!r.ended && <button className="small primary" style={{ marginTop: 4 }} onClick={() => setOpenPanel(`siege:${r.id}`)}>Go to {r.place}</button>}
        </div>
      ))}
    </div>
  );
}

// the siege scene: the people inside and outside, and what you do today
export function SiegeOverlay() {
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const game = useGame();
  if (!openPanel?.startsWith("siege:")) return null;
  const revolt = unrestApi.getRevolts(game).find((r) => r.id === openPanel.slice(6));
  if (!revolt) return null;
  return (
    <div className="overlay">
      <div className="scene" style={{ gridTemplateRows: "220px 1fr" }}>
        <div className="stage">
          <SiegeStage revolt={revolt} />
          <div className="caption">The siege of {revolt.place}, day {game.meta.day - revolt.startDay + 1}</div>
          <div style={{ position: "absolute", right: 12, top: 8 }}><button className="small" onClick={() => setOpenPanel(null)}>Back to the map</button></div>
        </div>
        <div className="dialog" style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 16 }}>
          <div>
            {revolt.log.slice(-9).map((line, i) => <div key={i} className="small" style={{ marginBottom: 4 }}>{line}</div>)}
            {revolt.ended && <div className="accent" style={{ marginTop: 8 }}>It's over: {revolt.ended.how.replace("_", " ")}.</div>}
          </div>
          {!revolt.ended && <SiegeControls revolt={revolt} />}
        </div>
      </div>
    </div>
  );
}

function SiegeControls({ revolt }: { revolt: Revolt }) {
  const dispatch = useDispatch();
  return (
    <div>
      <KV k="Rebel strength" v={pct(revolt.strength, 0)} />
      <KV k="Their supplies" v={pct(revolt.supplies, 0)} tone={revolt.supplies < 0.3 ? "good" : ""} />
      <KV k="Their morale" v={pct(revolt.morale, 0)} />
      <KV k="Suffering inside" v={pct(revolt.humanitarian, 0)} tone={revolt.humanitarian > 0.3 ? "bad" : ""} />
      <KV k="Sympathy outside" v={pct(revolt.sympathy, 0)} tone={revolt.sympathy > 0.4 ? "bad" : ""} />
      {revolt.perimeter.active && <><KV k="Perimeter" v={pct(revolt.perimeter.strength, 0)} /><Bar value={revolt.perimeter.strength} /></>}
      <div className="row wrap" style={{ gap: 4, marginTop: 6 }}>
        <button className={`small ${revolt.perimeter.active ? "" : "primary"}`} onClick={() => dispatch({ type: "unrest/perimeter", revoltId: revolt.id, on: !revolt.perimeter.active })}>
          {revolt.perimeter.active ? "Lift the perimeter" : "Set up a perimeter (4 PC)"}
        </button>
      </div>
      {revolt.perimeter.active && (
        <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
          {(Object.keys(unrestApi.squeezes) as Squeeze[]).map((what) => (
            <button key={what} className={`small ${revolt.squeeze[what] ? "danger" : ""}`} onClick={() => dispatch({ type: "unrest/squeeze", revoltId: revolt.id, what, on: !revolt.squeeze[what] })}>
              {revolt.squeeze[what] ? `Restore ${what}` : unrestApi.squeezes[what].label}
            </button>
          ))}
        </div>
      )}
      <div className="row wrap" style={{ gap: 4, marginTop: 6 }}>
        <button className="small" onClick={() => dispatch({ type: "unrest/negotiate", revoltId: revolt.id, terms: "amnesty" })}>Offer amnesty</button>
        <button className="small" onClick={() => dispatch({ type: "unrest/negotiate", revoltId: revolt.id, terms: "concessions" })}>Offer real concessions</button>
        <button className="small danger" onClick={() => dispatch({ type: "unrest/storm", revoltId: revolt.id })}>Storm it (8 PC)</button>
      </div>
      <div className="faint small" style={{ marginTop: 6 }}>Let the clock run to see how it goes day by day.</div>
    </div>
  );
}

function SiegeStage({ revolt }: { revolt: Revolt }) {
  const fires = Math.round(revolt.strength * 6);
  return (
    <svg viewBox="0 0 900 220" preserveAspectRatio="xMidYMid slice">
      <rect width="900" height="220" fill="#0c0f14" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} x={250 + i * 52} y={60 + (i % 3) * 18} width="40" height={160 - (i % 3) * 18} fill="#141920" />)}
      {Array.from({ length: fires }, (_, i) => <circle key={i} cx={300 + i * 60} cy={70 + (i % 2) * 30} r={6 + (i % 3) * 3} fill="#e8b04a" opacity={0.35} />)}
      <rect x="230" y="180" width="440" height="10" fill="#3a2a16" />
      {revolt.perimeter.active && (
        <g>
          <rect x="120" y="150" width="660" height="6" fill="none" stroke="#c9504a" strokeDasharray="10 8" strokeWidth="3" />
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={130 + i * 150} y="140" width="20" height="26" fill="#2f3a2a" />)}
        </g>
      )}
      <text x="450" y="210" textAnchor="middle" fill="#8994a1" fontFamily="Barlow Condensed" fontSize="14" letterSpacing="3">
        {revolt.leader.toUpperCase()} INSIDE  /  {revolt.commander.toUpperCase()} OUTSIDE
      </text>
    </svg>
  );
}
