// the map lenses, bottom right: the mode's name and legend, an icon per mode, and the map tools.
// names and keys live in the tooltips, so the panel stays small.

import { useState } from "react";
import { populationApi } from "../../modules/population";
import { useGameStore } from "../store";
import { mapModes } from "../registry";
import { Icon, type IconName } from "../kit";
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
  const tool = (icon: IconName, name: string, onClick: () => void, pressed?: boolean) => (
    <button className="ltool" data-name={name} aria-label={name} aria-pressed={pressed} onClick={onClick}><Icon name={icon} /></button>
  );
  return (
    <section id="lens" className="steel" aria-label="Map lenses">
      <div className="lhead">
        <b>{mode.name}</b>
        <span className="lkey">{mode.key}</span>
        <div className="ltools">
          {tool("thome", "Back to the US", () => map()?.home())}
          {tool("tminus", "Zoom out  -", () => map()?.zoomBy(1 / 1.6))}
          {tool("tplus", "Zoom in  =", () => map()?.zoomBy(1.6))}
          {tool("tscan", "Province ID map  I", () => { const m = map(); if (m) { m.showIds = !m.showIds; setIds(m.showIds); m.schedule(); } }, ids)}
        </div>
      </div>
      <div className="llegend">
        {legend.groupPicker && (
          <select aria-label="Group" value={mapGroup} onChange={(e) => setMapGroup(e.target.value)}>
            {populationApi.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        )}
        {legend.swatches && <div className="lswatches">{legend.swatches.map(([name, color]) => <span key={name}><i style={{ background: color }} />{name}</span>)}</div>}
        {legend.bar && (
          <div className="lscale">
            <span>{legend.bar.lo}</span>
            <i style={{ background: `linear-gradient(90deg,${Array.from({ length: 9 }, (_, i) => legend.bar!.scale(i / 8)).join(",")})` }} />
            <span>{legend.bar.hi}</span>
          </div>
        )}
        {legend.note && <p className="lnote">{legend.note}</p>}
      </div>
      <div className="lmodes">
        {mapModes.map((m) => (
          <button key={m.id} data-name={`${m.name}  ${m.key}`} aria-label={`${m.name} (${m.key})`} aria-pressed={m.id === mode.id} onClick={() => setMapMode(m.id)}>
            <Icon name={m.icon} />
          </button>
        ))}
      </div>
    </section>
  );
}
