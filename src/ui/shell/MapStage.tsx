// mounts the province map and keeps its colors, icons, cities and event markers in sync with the game.
// clicks become field cards; event markers open the event folder.

import { useEffect, useRef } from "react";
import { ProvinceMap, type MapHit, type MapPaint, type ProvinceFile, type RegionData, type StateShape } from "../../render/ProvinceMap";
import { hash, shade } from "../../render/geo";
import { territoryApi } from "../../modules/territory";
import { diplomacyApi } from "../../modules/diplomacy";
import { citiesApi } from "../../modules/cities";
import { eventsApi } from "../../modules/events";
import { theaterApi } from "../../modules/theater";
import type { GameState } from "../../core";
import { useGameStore } from "../store";
import { mapModes } from "../registry";
import type { MapModeContext, MapModeDef } from "../contrib";

// the live map, for the pieces of the shell that pin things to it (the field card, the city editor)
export const mapHandle: { map: ProvinceMap | null; afterDraw: Set<() => void> } = { map: null, afterDraw: new Set() };

let dataPromise: Promise<[ProvinceFile, RegionData[], StateShape[]]> | null = null;
export function loadMapData() {
  if (!dataPromise) {
    const base = import.meta.env.BASE_URL;
    const get = (f: string) => fetch(`${base}maps/${f}`).then((r) => r.json());
    dataPromise = Promise.all([get("provinces.json"), get("world1936.json").then((w) => w.regions), get("usstates.json").then((s) => s.states)]);
  }
  return dataPromise;
}

const fontsReady = () =>
  Promise.race([
    Promise.all([document.fonts.load('800 40px "Archivo"'), document.fonts.load('600 40px "Barlow Condensed"'), document.fonts.load('500 12px "Inter"')]),
    new Promise((r) => setTimeout(r, 1500)),
  ]).catch(() => undefined);

export function currentMode(id: string): MapModeDef {
  return mapModes.find((m) => m.id === id) ?? mapModes[0];
}

function buildPaint(def: MapModeDef, ctx: MapModeContext): MapPaint {
  const game = ctx.game;
  const byState = new Map<string, string>();
  const stateColor = (id: string) => {
    let c = byState.get(id);
    if (c === undefined) { c = def.state ? def.state(ctx, id) : "#3c424b"; byState.set(id, c); }
    return c;
  };
  return {
    id: def.id,
    world: def.world,
    showCities: def.showCities,
    county: (c) => {
      const st = territoryApi.resolve(game, c.state);
      if (def.county) return def.county(ctx, c, st);
      // counties wobble a little around their state's color, so the map reads as provinces
      return shade(stateColor(st), (hash(c.index, 7, 3) - 0.5) * 0.07);
    },
    terrain: def.terrain,
    countyFlat: def.county ? undefined : (c) => stateColor(territoryApi.resolve(game, c.state)),
    country: (r) => def.country(ctx, r, diplomacyApi.getController(game, r.owner)),
    icons: def.icons?.(ctx),
  };
}

function markersFor(game: GameState) {
  return eventsApi.getPending(game).flatMap((e) => {
    const s = e.stateId ? territoryApi.getState(game, territoryApi.resolve(game, e.stateId)) : undefined;
    if (!s) return [];
    return [{ id: e.id, lon: s.centroid[0], lat: s.centroid[1], urgent: eventsApi.getDef(e.eventId)?.important }];
  });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);

export function MapStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const map = new ProvinceMap(canvasRef.current!);
    mapHandle.map = map;
    if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { mandateMap: map, mandateStore: useGameStore });
    let cancelled = false;
    let lastPaint = 0;
    let paintTimer = 0;
    let paintedMode = "";

    const repaint = () => {
      const { game, mapMode, mapGroup } = useGameStore.getState();
      if (!game || !mapHandle.map) return;
      const ctx: MapModeContext = { game, group: mapGroup };
      map.setStates((id) => territoryApi.resolve(game, id), (id) => (territoryApi.resolve(game, id) === id ? territoryApi.getStateName(game, id) : null));
      map.setPaint(buildPaint(currentMode(mapMode), ctx), paintedMode !== "" && paintedMode !== mapMode);
      paintedMode = mapMode;
      map.cities = citiesApi.getCities(game).map((c) => ({ id: c.id, name: c.name, lon: c.lon, lat: c.lat, pop: c.population / 1000 }));
      map.markers = markersFor(game);
      // provinces abroad we hold get their names on the map; the rest stay unnamed
      const g = theaterApi.graph(game);
      map.heldLabels = g ? Object.entries(theaterApi.getControlOverrides(game)).filter(([, c]) => c === "USA").map(([p]) => ({ name: g.name[Number(p)], lon: g.lon[Number(p)], lat: g.lat[Number(p)] })) : [];
      lastPaint = performance.now();
    };
    // the sim can run 40 days a second, so recolor at most a few times a second
    const requestPaint = (now = false) => {
      clearTimeout(paintTimer);
      const wait = now ? 0 : Math.max(0, 250 - (performance.now() - lastPaint));
      paintTimer = window.setTimeout(repaint, wait);
    };

    map.onAfterDraw = () => { for (const f of mapHandle.afterDraw) f(); };
    map.onHover = (hit, x, y, html) => {
      const tip = tipRef.current!;
      const content = html ?? (hit ? tipFor(hit) : null);
      if (!content) { tip.hidden = true; return; }
      tip.hidden = false;
      tip.innerHTML = content;
      tip.style.transform = `translate(${Math.min(x + 14, map.vw - 240)}px,${y + 14}px)`;
    };
    map.onClick = (hit) => {
      const store = useGameStore.getState();
      const game = store.game;
      if (!game) return;
      if (!hit) { store.showCard(null); return; }
      if (hit.kind === "marker") { store.openFile({ kind: "event", id: hit.marker.id }); return; }
      if (hit.kind === "city") { store.showCard({ kind: "city", id: hit.city.id, lon: hit.city.lon, lat: hit.city.lat }); return; }
      if (hit.kind === "county") {
        // zoomed in far enough to see province lines: the province. further out: its state
        if (map.provincesShown()) { store.showCard({ kind: "county", id: String(hit.county.index), lon: hit.county.lon, lat: hit.county.lat }); return; }
        const id = territoryApi.resolve(game, hit.county.state);
        store.showCard({ kind: "state", id, lon: hit.county.lon, lat: hit.county.lat });
        return;
      }
      if (hit.kind === "foreign") {
        // a province abroad: the card of whoever owns the country it's in
        const g = theaterApi.graph(game);
        if (!g) return;
        const owner = diplomacyApi.getController(game, g.owner[hit.province.index]);
        if (owner === "USA") return;
        store.showCard({ kind: "country", id: owner, lon: g.lon[hit.province.index], lat: g.lat[hit.province.index] });
        return;
      }
      const owner = diplomacyApi.getController(game, hit.country.owner);
      if (owner === "USA") return;
      store.showCard({ kind: "country", id: owner, lon: hit.country.lon, lat: hit.country.lat });
    };

    Promise.all([loadMapData(), fontsReady()]).then(([[file, regions, states]]) => {
      if (cancelled) return;
      const game = useGameStore.getState().game;
      map.load(file, regions, states, (owner) => (game ? diplomacyApi.getCountryName(game, owner) : owner));
      repaint();
      // the provinces abroad are big; they come in after the map is up
      fetch(`${import.meta.env.BASE_URL}maps/lakes.json`).then((r) => r.json()).then((f) => { if (!cancelled) map.loadLakes(f); }).catch(() => undefined);
      // capitals and big cities abroad (our own cities come from the cities module)
      fetch(`${import.meta.env.BASE_URL}maps/world-cities.json`).then((r) => r.json()).then((f: { cities: ProvinceMap["worldCities"] }) => { if (!cancelled) { map.worldCities = f.cities.filter((c) => c.owner !== "USA" || c.capital); map.schedule(); } }).catch(() => undefined);
      fetch(`${import.meta.env.BASE_URL}maps/world-provinces.json`).then((r) => r.json()).then((f) => { if (!cancelled) map.loadForeign(f); }).catch(() => undefined);
    });

    const unsub = useGameStore.subscribe((s, prev) => {
      if (s.mapMode !== prev.mapMode || s.mapGroup !== prev.mapGroup) requestPaint(true);
      else if (s.game !== prev.game) requestPaint();
      if (s.card !== prev.card) {
        map.highlightState = s.card?.kind === "state" ? s.card.id : null;
        map.highlightCounty = s.card?.kind === "county" ? Number(s.card.id) : null;
        map.schedule();
      }
      if (s.flyRequest && s.flyRequest !== prev.flyRequest) map.flyTo(s.flyRequest.lon, s.flyRequest.lat, s.flyRequest.zoom);
    });
    return () => {
      cancelled = true;
      unsub();
      clearTimeout(paintTimer);
      map.destroy();
      mapHandle.map = null;
    };
  }, []);

  return (
    <>
      <canvas id="map" ref={canvasRef} aria-label="Map of the United States and the world. Click a state, city or country to act on it." />
      <div id="tip" className="steel" ref={tipRef} hidden />
    </>
  );
}

function tipFor(hit: MapHit): string | null {
  const { game, mapMode, mapGroup } = useGameStore.getState();
  if (!game) return null;
  const mode = currentMode(mapMode);
  const ctx = { game, group: mapGroup };
  if (hit.kind === "marker") {
    const e = eventsApi.getPending(game).find((p) => p.id === hit.marker.id);
    const def = e ? eventsApi.getDef(e.eventId) : undefined;
    return def ? `<b>${esc(def.title)}</b><span>${hit.marker.urgent ? "Urgent" : "Needs you"}</span><em>Click to open</em>` : null;
  }
  if (hit.kind === "city") return `<b>${esc(hit.city.name)}</b><span>${Math.round(hit.city.pop * 1000).toLocaleString("en-US")}K people</span><em>Click to open the city</em>`;
  if (hit.kind === "county") {
    const st = territoryApi.resolve(game, hit.county.state);
    const line = mode.describeCounty?.(ctx, hit.county) ?? mode.describeState?.(ctx, st) ?? "";
    return `<b>${esc(hit.county.name)}</b><span>${esc(territoryApi.getStateName(game, st))}</span>${line ? `<em>${esc(line)}</em>` : ""}`;
  }
  if (hit.kind === "foreign") {
    const g = theaterApi.graph(game);
    if (!g) return null;
    const i = hit.province.index;
    const owner = diplomacyApi.getController(game, g.owner[i]);
    const holder = theaterApi.controller(game, i);
    const line = holder !== owner ? `Occupied by ${diplomacyApi.getCountryName(game, holder)}` : mode.describeCountry?.(ctx, owner) ?? "";
    return `<b>${esc(hit.province.name)}</b><span>${esc(diplomacyApi.getCountryName(game, owner))}</span>${line ? `<em>${esc(line)}</em>` : ""}`;
  }
  const owner = diplomacyApi.getController(game, hit.country.owner);
  const line = mode.describeCountry?.(ctx, owner) ?? (owner === "USA" ? "United States" : "AI nation");
  const name = owner === hit.country.owner ? diplomacyApi.getCountryName(game, owner) : `${hit.country.name}, ${diplomacyApi.getCountryName(game, owner)}`;
  return `<b>${esc(name)}</b><em>${esc(line)}</em>`;
}
