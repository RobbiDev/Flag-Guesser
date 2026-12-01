// uprisings and sieges. each siege plays out day by day in its own scene.

import { unrestApi, type Revolt, type Squeeze } from "../index";
import { useDispatch, useGame } from "../../../ui/components";
import { Bar3, Card2, Empty, Stamp, TONE } from "../../../ui/kit";
import type { CardSource } from "../../../ui/contrib";
import { territoryApi } from "../../territory";
import { revoltRisk } from "./mapModes";
import { useGameStore } from "../../../ui/store";
import { pct } from "../../../ui/format";

export function UnrestPanel() {
  const game = useGame();
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const revolts = unrestApi.getRevolts(game);
  return (
    <div>
      {revolts.length === 0 && <Empty>No uprisings. When a state's radicals get strong enough, one will start.</Empty>}
      {revolts.map((r) => (
        <Card2 key={r.id}>
          <div className="lawc">
            <div><b>{r.place}</b><small>Led by {r.leader}, angry about {r.cause}.</small></div>
            <Stamp tone={r.ended ? "black" : "red"}>{r.ended ? r.ended.how.replace("_", " ") : r.perimeter.active ? "Under siege" : "In revolt"}</Stamp>
          </div>
          {!r.ended && <Bar3 label="Rebel strength" value={r.strength} text={pct(r.strength, 0)} color={TONE.bad} />}
          {!r.ended && <div className="btns"><button className="pbtn" onClick={() => setOpenPanel(`siege:${r.id}`)}>Go to {r.place}</button></div>}
        </Card2>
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
    <section id="dossier" className="open" aria-label="Siege" style={{ width: "min(860px, calc(100% - 24px))" }}>
      <div className="tabs"><button role="tab" aria-selected>Siege</button></div>
      <div className="folder paper" style={{ position: "relative" }}>
        <button className="close" style={{ top: 14 }} onClick={() => setOpenPanel(null)}>Back to the map</button>
        <div className="scene"><SiegeStage revolt={revolt} /><div className="cap"><small>The siege of {revolt.place}, day {game.meta.day - revolt.startDay + 1}</small><h2>{revolt.place}</h2></div></div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 16 }}>
          <div>
            {revolt.log.slice(-9).map((line, i) => <p key={i} className="log">{line}</p>)}
            {revolt.ended && <p className="note2">It's over: {revolt.ended.how.replace("_", " ")}.</p>}
          </div>
          {!revolt.ended && <SiegeControls revolt={revolt} />}
        </div>
      </div>
    </section>
  );
}

function SiegeControls({ revolt }: { revolt: Revolt }) {
  const dispatch = useDispatch();
  return (
    <div>
      <Bar3 label="Rebels" value={revolt.strength} text={pct(revolt.strength, 0)} color={TONE.bad} />
      <Bar3 label="Supplies" value={revolt.supplies} text={pct(revolt.supplies, 0)} color={TONE.ink} />
      <Bar3 label="Morale" value={revolt.morale} text={pct(revolt.morale, 0)} color={TONE.ink} />
      <Bar3 label="Suffering" value={revolt.humanitarian} text={pct(revolt.humanitarian, 0)} color={TONE.bad} />
      <Bar3 label="Sympathy" value={revolt.sympathy} text={pct(revolt.sympathy, 0)} color={TONE.bad} />
      {revolt.perimeter.active && <Bar3 label="Perimeter" value={revolt.perimeter.strength} text={pct(revolt.perimeter.strength, 0)} color={TONE.blue} />}
      <div className="btns">
        <button className={`pbtn ${revolt.perimeter.active ? "" : "on"}`} onClick={() => dispatch({ type: "unrest/perimeter", revoltId: revolt.id, on: !revolt.perimeter.active })}>
          {revolt.perimeter.active ? "Lift the perimeter" : "Set up a perimeter"}<small>4 capital</small>
        </button>
      </div>
      {revolt.perimeter.active && (
        <div className="btns">
          {(Object.keys(unrestApi.squeezes) as Squeeze[]).map((what) => (
            <button key={what} className={`pbtn ${revolt.squeeze[what] ? "danger" : ""}`} onClick={() => dispatch({ type: "unrest/squeeze", revoltId: revolt.id, what, on: !revolt.squeeze[what] })}>
              {revolt.squeeze[what] ? `Restore ${what}` : unrestApi.squeezes[what].label}
            </button>
          ))}
        </div>
      )}
      <div className="btns">
        <button className="pbtn" onClick={() => dispatch({ type: "unrest/negotiate", revoltId: revolt.id, terms: "amnesty" })}>Offer amnesty</button>
        <button className="pbtn" onClick={() => dispatch({ type: "unrest/negotiate", revoltId: revolt.id, terms: "concessions" })}>Real concessions</button>
        <button className="pbtn danger" onClick={() => dispatch({ type: "unrest/storm", revoltId: revolt.id })}>Storm it<small>8 capital</small></button>
      </div>
      <p className="note2">Let the clock run to see how it goes day by day.</p>
    </div>
  );
}

function SiegeStage({ revolt }: { revolt: Revolt }) {
  const fires = Math.round(revolt.strength * 6);
  return (
    <svg viewBox="0 0 900 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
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

// the revolt risk line and the perimeter button on a state's field card
export const unrestCard: CardSource = {
  kind: "state",
  meters: (game, id) => (unrestApi.isActive(game) ? [{ label: "Revolt risk", value: revoltRisk(game, id), text: pct(revoltRisk(game, id), 0) }] : []),
  actions: (game, id) => {
    if (!unrestApi.isActive(game)) return [];
    const revolt = unrestApi.getActive(game).find((r) => territoryApi.resolve(game, r.stateId) === id);
    if (revolt) {
      return [revolt.perimeter.active
        ? { id: "siege", label: "Go to the siege", hint: `${revolt.place}, day by day`, ui: "panel", panel: `siege:${revolt.id}` }
        : { id: "perimeter", label: "Set perimeter", hint: "lock the uprising down, 4 capital", order: { type: "unrest/perimeter", revoltId: revolt.id, on: true }, orderText: `Perimeter set around ${revolt.place}. Checkpoints going up.` }];
    }
    return [{ id: "perimeter", label: "Set perimeter", hint: "needs an uprising first", disabled: true }];
  },
};

export { unrestMode } from "./mapModes";
export { unrestAlerts } from "./alerts";
