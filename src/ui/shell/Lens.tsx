// the map lenses, bottom right: the mode's name and legend, a button per mode, and the map tools

import { useState } from "react";
import { populationApi } from "../../modules/population";
import { useGameStore } from "../store";
import { mapModes } from "../registry";
import { currentMode, mapHandle } from "./MapStage";

export function Lens() {
  const game = useGameStore((s) => s.game)!;
  const mapMode = useGameStore((s) => s.mapMode);
  const mapGroup = useGameStore((s) => s.mapGroup);
  const setMapMode = useGameStore((s) => s.setMapMode);
  const setMapGroup = useGameStore((s) => s.setMapGroup);
  const [ids, setIds] = useState(false);
  const mode = currentMode(mapMode);
  const legend = mode.legend({ game, group: mapGroup });
  const map = () => mapHandle.map;
  return (
    <section id="lens" className="steel" aria-label="Map lenses">
      <div className="head"><b>{mode.name}</b><small>keys 1 to 0, Q W E</small></div>
      <div>
        {legend.groupPicker && (
          <label className="grp">Group
            <select value={mapGroup} onChange={(e) => setMapGroup(e.target.value)}>
              {populationApi.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </label>
        )}
        {legend.swatches?.map(([name, color]) => <div key={name} className="sw"><i style={{ background: color }} />{name}</div>)}
        {legend.bar && (
          <>
            <div className="lbar" style={{ background: `linear-gradient(90deg,${Array.from({ length: 9 }, (_, i) => legend.bar!.scale(i / 8)).join(",")})` }} />
            <div className="ends"><span>{legend.bar.lo}</span><span>{legend.bar.hi}</span></div>
          </>
        )}
        {legend.note && <p className="note">{legend.note}</p>}
      </div>
      <div id="modes">
        {mapModes.map((m) => (
          <button key={m.id} aria-pressed={m.id === mode.id} title={`${m.name} (${m.key})`} onClick={() => setMapMode(m.id)}>{m.short}</button>
        ))}
      </div>
      <div className="tools">
        <button aria-pressed={ids} title="Show the hidden province ID map (I)" onClick={() => { const m = map(); if (m) { m.showIds = !m.showIds; setIds(m.showIds); m.schedule(); } }}>ID map</button>
        <button title="Back to the US" onClick={() => map()?.home()}>US</button>
        <button title="Zoom out (-)" onClick={() => map()?.zoomBy(1 / 1.6)}>−</button>
        <button title="Zoom in (=)" onClick={() => map()?.zoomBy(1.6)}>+</button>
      </div>
    </section>
  );
}
