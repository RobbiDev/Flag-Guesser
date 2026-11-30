// mounts the pixi map and keeps its colors and markers in sync with the game

import { useEffect, useRef, useState } from "react";
import { WorldMap } from "../render/WorldMap";
import { loadMapGeometry } from "../render/mapData";
import { useGameStore } from "./store";
import { mapModes, markerSources } from "./mapModes";
import { mapNames } from "./mapNames";
import geo from "../scenarios/1936/geo.json";

export function MapView() {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<WorldMap | null>(null);
  const [ready, setReady] = useState(false);
  const [modeId, setModeId] = useState(mapModes[0].id);
  const game = useGameStore((s) => s.game);
  const selection = useGameStore((s) => s.selection);

  useEffect(() => {
    const host = hostRef.current!;
    const map = new WorldMap();
    mapRef.current = map;
    if (import.meta.env.DEV) (window as unknown as { mandateMap: WorldMap }).mandateMap = map;
    let cancelled = false;
    loadMapGeometry().then(async ({ regions, states }) => {
      if (cancelled) return;
      for (const state of states) mapNames.states[state.id] = state.name;
      for (const region of regions) mapNames.countries[region.owner] ??= region.name;
      await map.mount(host, regions, states, mapNames.countries);
      if (cancelled) return;
      map.setStateLabelPositions(geo.stateCentroids as unknown as Record<string, [number, number]>);
      map.onHover = (target) => {
        const store = useGameStore.getState();
        if (!target) return store.setHover(null);
        store.setHover({ kind: target.kind === "state" ? "state" : "country", id: target.id, name: target.name });
      };
      map.onClick = (target) => {
        const store = useGameStore.getState();
        if (!target) return store.select(null);
        if (target.kind === "marker") {
          if (target.markerKind === "city") store.select({ kind: "city", id: target.id });
          return;
        }
        store.select({ kind: target.kind, id: target.id });
      };
      setReady(true);
    });
    return () => {
      cancelled = true;
      map.destroy();
      mapRef.current = null;
    };
  }, []);

  // recolor whenever the day or the map mode changes
  const day = game?.meta.day;
  useEffect(() => {
    const map = mapRef.current;
    const current = useGameStore.getState().game;
    if (!ready || !map || !current) return;
    const mode = mapModes.find((m) => m.id === modeId) ?? mapModes[0];
    map.setCountryColors((owner) => mode.countryColor(current, owner));
    map.setStateColors((id) => mode.stateColor(current, id));
    map.setMarkers(markerSources.flatMap((source) => source(current)));
  }, [ready, day, modeId, game]);

  useEffect(() => {
    mapRef.current?.setSelected(selection && selection.kind !== "city" ? selection.id : null);
  }, [selection, ready]);

  const mode = mapModes.find((m) => m.id === modeId) ?? mapModes[0];
  return (
    <>
      <div className="map-host" ref={hostRef} />
      <div style={{ position: "absolute", bottom: 36, right: selection ? 352 : 12, zIndex: 6, maxWidth: 520, justifyContent: "flex-end", gap: 4 }} className="row wrap">
        {mapModes.map((m) => (
          <button key={m.id} className={`small ${m.id === modeId ? "primary" : ""}`} onClick={() => setModeId(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      {mode.legend && (
        <div style={{ position: "absolute", bottom: mapModes.length > 8 ? 92 : 62, right: selection ? 352 : 12, zIndex: 6, textShadow: "0 1px 2px #000" }} className="small muted">
          {mode.legend}
        </div>
      )}
    </>
  );
}
