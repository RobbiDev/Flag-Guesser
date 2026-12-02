// the map lenses, bottom right: one line with the mode's name, key and the map tools, the color
// scale when the mode has one, and a row of mode icons. names and keys live in the tooltips.
// the hide button tucks it off the right edge, leaving a small vertical tab to bring it back.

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
  const mode = currentMode(mapMode);
  const legend = mode.legend({ game, group: mapGroup });
  // a mode and its variants (political: countries or alliances) share one lens button
  const family = mapModes.filter((m) => m.id === (mode.variantOf ?? mode.id) || m.variantOf === (mode.variantOf ?? mode.id));
  const map = () => mapHandle.map;
  const [tucked, setTucked] = useState(() => { try { return localStorage.getItem("mandate.lensTucked") === "1"; } catch { return false; } });
  const tuck = (v: boolean) => { setTucked(v); try { localStorage.setItem("mandate.lensTucked", v ? "1" : "0"); } catch { /* storage blocked: it just won't be remembered */ } };
  const tool = (icon: IconName, name: string, onClick: () => void) => (
    <button className="ltool" data-name={name} aria-label={name} onClick={onClick}><Icon name={icon} /></button>
  );
  return (
    <>
    <button className={`lens-tab steel ${tucked ? "out" : ""}`} aria-label="Show the overlays" tabIndex={tucked ? 0 : -1} onClick={() => tuck(false)}>
      <span className="lt-arrow">‹</span><span className="lt-name">{mode.name}</span>
    </button>
    <section id="lens" className={`steel ${tucked ? "tucked" : ""}`} aria-label="Map lenses" aria-hidden={tucked}>
      <div className="lhead">
        <b>{mode.name}</b>
        <span className="lkey">{mode.key}</span>
        {legend.groupPicker && (
          <select aria-label="Group" value={mapGroup} onChange={(e) => setMapGroup(e.target.value)}>
            {populationApi.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        )}
        <div className="ltools">
          {tool("thome", "Back to the US", () => map()?.home())}
          {tool("tminus", "Zoom out  -", () => map()?.zoomBy(1 / 1.6))}
          {tool("tplus", "Zoom in  =", () => map()?.zoomBy(1.6))}
          <button className="ltool lhide" data-name="Hide" aria-label="Hide the overlays" onClick={() => tuck(true)}>›</button>
        </div>
      </div>
      {legend.bar && (
        <div className="lscale">
          <span>{legend.bar.lo}</span>
          <i style={{ background: `linear-gradient(90deg,${Array.from({ length: 9 }, (_, i) => legend.bar!.scale(i / 8)).join(",")})` }} />
          <span>{legend.bar.hi}</span>
        </div>
      )}
      {family.length > 1 && (
        <div className="lvariants" role="group" aria-label="Color the map by">
          {family.map((m) => <button key={m.id} aria-pressed={m.id === mode.id} onClick={() => setMapMode(m.id)}>{m.variantOf ? m.name : "Countries"}<kbd>{m.key}</kbd></button>)}
        </div>
      )}
      {mode.variantOf && legend.swatches && (
        <div className="lswatches">
          {legend.swatches.map(([label, color]) => <span key={label}><i style={{ background: color }} />{label}</span>)}
        </div>
      )}
      <div className="lmodes">
        {mapModes.filter((m) => !m.variantOf).map((m) => (
          <button key={m.id} data-name={`${m.name}  ${m.key}`} aria-label={`${m.name} (${m.key})`} aria-pressed={m.id === (mode.variantOf ?? mode.id)} onClick={() => setMapMode(m.id)}>
            <Icon name={m.icon} />
          </button>
        ))}
      </div>
    </section>
    </>
  );
}
