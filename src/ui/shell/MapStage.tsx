// mounts the province map and keeps its colors, icons, cities and event markers in sync with the game.
// clicks become field cards; event markers open the event folder.

import { useEffect, useRef } from "react";
import { ProvinceMap, ZOOM_LEVELS, type MapHit, type MapPaint, type ProvinceFile, type RegionData, type StateShape } from "../../render/ProvinceMap";
import { hash, shade } from "../../render/geo";
import { HexWorld } from "../../render/hexmap";
import { territoryApi } from "../../modules/territory";
import { diplomacyApi } from "../../modules/diplomacy";
import { citiesApi } from "../../modules/cities";
import { eventsApi, fillText } from "../../modules/events";
import { theaterApi } from "../../modules/theater";
import { nationColor, peacePreview, usePeaceUi } from "../../modules/theater/ui";
import type { GameState } from "../../core";
import { useGameStore } from "../store";
import { mapModes } from "../registry";
import type { MapModeContext, MapModeDef } from "../contrib";

// the live map, for the pieces of the shell that pin things to it (the field card, the city editor)
export const mapHandle: { map: ProvinceMap | null; afterDraw: Set<() => void> } = { map: null, afterDraw: new Set() };

let dataPromise: Promise<[ProvinceFile, RegionData[], StateShape[]]> | null = null;
// from the City Level in (a hex 34px across, where the buildings stand) land clicks stop opening
// the province and the report slips step aside
const CITY_VIEW_K = ZOOM_LEVELS.city;

// the world's hex grid (tools/map/bake-hexmap.mjs): the ground the map draws. loaded once, shared by
// the main menu and the game
let hexPromise: Promise<HexWorld> | null = null;
export function loadHexWorld() {
  hexPromise ??= HexWorld.load(import.meta.env.BASE_URL);
  return hexPromise;
}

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

// who holds each province abroad where it changed since 1936: land taken at a peace table, and every
// province of a country someone annexed (the map moves the borders and recolors them). remembered
// by what it depends on
// while the peace conference is open, what's picked there shows as if already signed: the land
// being taken is carved out of their country on the map
let holdersMemo: { ceded: unknown; ctl: string; picks: string; out: Map<number, string> } | null = null;
function holders(game: GameState, map: ProvinceMap): Map<number, string> {
  const w = map.hex;
  if (!w) return new Map();
  const ceded = theaterApi.getCeded(game);
  const ctl = diplomacyApi.getCountries(game).filter((c) => c.controller !== c.id).map((c) => `${c.id}>${c.controller}`).join(",");
  const preview = peacePreview(game), picks = preview ? `${preview.all ?? ""}|${preview.take.join()}` : "";
  if (holdersMemo && holdersMemo.ceded === ceded && holdersMemo.ctl === ctl && holdersMemo.picks === picks) return holdersMemo.out;
  const taking = new Set(preview?.take ?? []);
  const out = new Map<number, string>();
  for (let p = w.counties; p < w.provinces; p++) {
    const base = w.owner[p];
    const c = ceded[p] ?? (taking.has(p) || (preview?.all && preview.all === base) ? "USA" : diplomacyApi.getController(game, base));
    if (c && c !== base) out.set(p, c);
  }
  holdersMemo = { ceded, ctl, picks, out };
  return out;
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
      map.setOwnerOverrides(holders(game, map));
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

    // a pick at the peace table redraws the map at once
    const unsubPeace = usePeaceUi.subscribe(() => requestPaint(true));

    map.onAfterDraw = () => {
      // the report slips step aside while you look at a city up close
      const close = map.cam.k >= CITY_VIEW_K;
      if (close !== document.body.classList.contains("city-view")) document.body.classList.toggle("city-view", close);
      for (const f of mapHandle.afterDraw) f();
    };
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
      // clicking what's already open closes it: one click shows the card, the next one hides it
      const show = (card: NonNullable<typeof store.card>) => {
        const open = store.card;
        store.showCard(open && open.kind === card.kind && open.id === card.id ? null : card);
      };
      if (hit.kind === "marker") { store.openFile({ kind: "event", id: hit.marker.id }); return; }
      if (hit.kind === "city") { show({ kind: "city", id: hit.city.id, lon: hit.city.lon, lat: hit.city.lat }); return; }
      // close in, where the cities stand, land clicks do nothing: only cities (and the map layers,
      // embassies, build mode) take a click, so a near miss doesn't open the province
      if (map.cam.k >= CITY_VIEW_K) return;
      if (hit.kind === "county") {
        // zoomed in far enough to see province lines: the province. further out: its state
        if (map.provincesShown()) { show({ kind: "county", id: String(hit.county.index), lon: hit.county.lon, lat: hit.county.lat }); return; }
        const id = territoryApi.resolve(game, hit.county.state);
        show({ kind: "state", id, lon: hit.county.lon, lat: hit.county.lat });
        return;
      }
      if (hit.kind === "foreign") {
        // a province abroad: the card of whoever owns the country it's in
        const g = theaterApi.graph(game);
        if (!g) return;
        const owner = diplomacyApi.getController(game, g.owner[hit.province.index]);
        if (owner === "USA") return;
        show({ kind: "country", id: owner, lon: g.lon[hit.province.index], lat: g.lat[hit.province.index] });
        return;
      }
      const owner = diplomacyApi.getController(game, hit.country.owner);
      if (owner === "USA") return;
      show({ kind: "country", id: owner, lon: hit.country.lon, lat: hit.country.lat });
    };

    Promise.all([loadMapData(), fontsReady()]).then(([[file, regions, states]]) => {
      if (cancelled) return;
      const game = useGameStore.getState().game;
      map.load(file, regions, states, (owner) => (game ? diplomacyApi.getCountryName(game, owner) : owner));
      repaint();
      // the provinces abroad are big; they come in after the map is up
      // each country's side of a border is banded in its own color up close, the color its troops wear
      map.setNationColors(nationColor);
      loadHexWorld().then((w) => { if (!cancelled) { map.loadHexes(w); requestPaint(true); } }).catch((e) => console.error("hex map failed to load", e));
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
      unsubPeace();
      clearTimeout(paintTimer);
      map.destroy();
      mapHandle.map = null;
      document.body.classList.remove("city-view");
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
  const { game } = useGameStore.getState();
  if (!game) return null;
  if (hit.kind === "marker") {
    const e = eventsApi.getPending(game).find((p) => p.id === hit.marker.id);
    const def = e ? eventsApi.getDef(e.eventId) : undefined;
    return def && e ? `<b>${esc(fillText(def.title, e.vars))}</b><span>${hit.marker.urgent ? "Urgent" : "Needs you"}</span><em>Click to open</em>` : null;
  }
  if (hit.kind === "city") return `<b>${esc(hit.city.name)}</b><span>${Math.round(hit.city.pop * 1000).toLocaleString("en-US")}K people</span><em>Click to open the city</em>`;
  // states, counties, provinces and countries: the hover highlight is enough, no tooltip
  return null;
}
