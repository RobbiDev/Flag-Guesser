// building on the map: cities and buildings stand right on their counties, and build mode (the Build
// button or B) lets you pick a county and add to it from the tray along the bottom. every order is a
// real tiles order: the treasury pays, the clock builds.

import { useEffect, useState } from "react";
import { create } from "zustand";
import { citiesApi } from "../../cities";
import { intelApi } from "../../intel";
import { tilesApi, type BuildKind } from "../index";
import { project, type XY } from "../../../render/geo";
import type { County, MapLayer, ProvinceMap } from "../../../render/ProvinceMap";
import { mapHandle } from "../../../ui/shell/MapStage";
import { buildHook } from "../../../ui/shell/FieldCard";
import { useGameStore } from "../../../ui/store";
import type { Order } from "../../../core";
import { Icon } from "../../../ui/kit";
import { drawTile, thumb } from "./art";
import { layoutFor, overLand } from "./layout";

const CITY_K = 9; // cities and buildings show from this zoom
const BUILD_K = 55; // build mode flies in this close

interface BuildUi { on: boolean; sel: number | null; hover: number | null; set: (p: Partial<BuildUi>) => void }
export const useBuildUi = create<BuildUi>((set) => ({ on: false, sel: null, hover: null, set: (p) => set(p) }));

// the big rail lines, drawn as soft roads between cities (skipped where the line would cross water)
const ROADS: Array<[string, string]> = [
  ["new_york", "philadelphia"], ["philadelphia", "baltimore"], ["baltimore", "washington"], ["new_york", "boston"], ["new_york", "buffalo"],
  ["buffalo", "cleveland"], ["cleveland", "chicago"], ["philadelphia", "pittsburgh"], ["pittsburgh", "cleveland"], ["pittsburgh", "cincinnati"],
  ["cincinnati", "indianapolis"], ["indianapolis", "chicago"], ["indianapolis", "st_louis"], ["chicago", "milwaukee"], ["chicago", "minneapolis"],
  ["chicago", "kansas_city"], ["st_louis", "kansas_city"], ["st_louis", "new_orleans"], ["detroit", "chicago"], ["detroit", "cleveland"],
  ["kansas_city", "los_angeles"], ["kansas_city", "san_francisco"], ["los_angeles", "san_francisco"], ["new_york", "newark"],
];

const esc = (s: string) => s.replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);
const countyAt = (map: ProvinceMap, x: number, y: number): County | null => {
  const p = map.provinceAt(x, y);
  return p && p.kind === "county" ? p : null;
};

function game() {
  return useGameStore.getState().game;
}

const layer: MapLayer = {
  drawWorld(map, ctx, k) {
    const g = game();
    if (!g || !tilesApi.isActive(g)) return;
    const ui = useBuildUi.getState();
    const tiles = tilesApi.getTiles(g);
    // build mode: gold outlines on counties with something built, white on the hovered one, gold fill on the picked one
    if (ui.on) {
      ctx.save();
      ctx.strokeStyle = "rgba(214,173,85,.35)";
      ctx.lineWidth = 1.2 / k;
      for (const key of Object.keys(tiles)) { const o = map.outlineOf(Number(key)); if (o) ctx.stroke(o); }
      const hover = ui.hover !== null ? map.counties[ui.hover] : null;
      if (hover && ui.hover !== ui.sel) { ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fill(hover.path); ctx.strokeStyle = "rgba(242,234,214,.85)"; ctx.lineWidth = 1.6 / k; ctx.stroke(map.outlineOf(hover.index) ?? hover.path); }
      const sel = ui.sel !== null ? map.counties[ui.sel] : null;
      if (sel) { ctx.fillStyle = "rgba(214,173,85,.16)"; ctx.fill(sel.path); ctx.strokeStyle = "#d6ad55"; ctx.lineWidth = 2.6 / k; ctx.stroke(map.outlineOf(sel.index) ?? sel.path); }
      ctx.restore();
    }
    if (k < CITY_K) return;
    // the art goes on in screen pixels so it stays sharp
    const m = ctx.getTransform(), dpr = m.a / k;
    const toS = (p: XY): XY => [(m.a * p[0] + m.e) / dpr, (m.d * p[1] + m.f) / dpr];
    const vw = map.vw, vh = ctx.canvas.height / dpr;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    const road = (a: XY, b: XY, w: number, col: string) => {
      const [x0, y0] = toS(a), [x1, y1] = toS(b);
      if (Math.max(x0, x1) < -50 || Math.min(x0, x1) > vw + 50 || Math.max(y0, y1) < -50 || Math.min(y0, y1) > vh + 50) return;
      const mx = (x0 + x1) / 2 + (y1 - y0) * 0.06, my = (y0 + y1) / 2 - (x1 - x0) * 0.06;
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    };
    const cityXY = new Map<string, XY>();
    for (const c of citiesApi.getCities(g)) cityXY.set(c.id, project([c.lon, c.lat]));
    for (const [a, b] of ROADS) {
      const pa = cityXY.get(a), pb = cityXY.get(b);
      if (!pa || !pb || !overLand(map.counties, pa, pb)) continue;
      road(pa, pb, Math.min(4.5, 1 + k * 0.03), "rgba(52,44,34,.42)");
      road(pa, pb, Math.min(2.2, 0.5 + k * 0.012), "rgba(196,182,150,.5)");
    }
    const water = (kind: string) => !!tilesApi.builds[kind as BuildKind]?.water;
    const list: Array<{ x: number; y: number; px: number; key: string; weeks: number }> = [];
    for (const [key, tile] of Object.entries(tiles)) {
      const c = map.counties[Number(key)];
      if (!c) continue;
      const city = tilesApi.city(g, c.index);
      const at = tile.cityId ? cityXY.get(tile.cityId) ?? null : null;
      const lay = layoutFor(map.counties, c, city.level, tile.items, at, water);
      for (const it of lay.items) if (it.item) road(lay.home, [it.x, it.y], Math.min(2.4, 0.5 + k * 0.015), "rgba(70,60,46,.32)");
      if (city.building) list.push({ ...pos(toS(lay.home)), px: Math.min(52, 0.5 * k), key: "construction", weeks: tile.town?.weeks ?? 0 });
      for (const it of lay.items) {
        const [x, y] = toS([it.x, it.y]);
        if (x < -150 || y < -200 || x > vw + 150 || y > vh + 150) continue;
        const px = Math.min(it.center ? 110 : it.key ? 62 : 52, it.size * k);
        if (px < 6) continue;
        const item = it.item;
        const sprite = it.key ?? (it.center ? `level${city.level}` : item && (item.weeks || item.razing) ? "construction" : item!.kind);
        list.push({ x, y, px, key: sprite, weeks: item ? item.weeks || item.razing || 0 : 0 });
      }
    }
    // cities abroad: the town itself and its houses for everyone; with a spy network in that country
    // we also see what matters, its army base and airfield
    for (const c of map.worldCities) {
      if (c.owner === "USA") continue;
      const at = project([c.lon, c.lat]);
      const [x, y] = toS(at);
      if (x < -200 || y < -200 || x > vw + 200 || y > vh + 200) continue;
      const level = c.pop >= 5 ? 5 : c.pop >= 1.5 ? 4 : c.pop >= 0.6 ? 3 : c.pop >= 0.25 ? 2 : 1;
      const cw = [0, 0.5, 0.6, 0.72, 0.85, 1.0][level];
      list.push({ x, y, px: Math.min(110, cw * k), key: `level${level}`, weeks: 0 });
      const seed = Math.abs(Math.round(c.lon * 97 + c.lat * 31));
      for (let i = 0; i < 2 + level; i++) {
        const a = (i / (2 + level)) * Math.PI * 2 + (seed % 7) * 0.3, r = cw * (1.4 + (i % 2) * 0.4);
        const [hx, hy] = toS([at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r * 0.7]);
        list.push({ x: hx, y: hy, px: Math.min(62, cw * 0.55 * k), key: `houses${(seed + i) % 4}`, weeks: 0 });
      }
      const net = intelApi.getNetwork(g, c.owner);
      if (net && !net.building && (c.capital || c.pop >= 1)) {
        const spot = (n: number): XY => [at[0] + Math.cos(seed + n * 2.1) * cw * 2.4, at[1] + Math.sin(seed + n * 2.1) * cw * 1.7];
        for (const [n, kind] of [[0, "military"], [1, "airfield"]] as const) {
          const [bx, by] = toS(spot(n));
          list.push({ x: bx, y: by, px: Math.min(52, 0.5 * k), key: kind, weeks: 0 });
        }
      }
    }
    // back to front over the whole screen, so neighbors from other counties layer right too
    list.sort((p, q) => p.y - q.y);
    let moving = false;
    for (const it of list) {
      if (drawTile(ctx, it.key, it.x, it.y, it.px)) moving = true;
      if (it.weeks && it.px > 16) {
        ctx.font = '700 11px "Barlow Condensed", sans-serif';
        ctx.textAlign = "center";
        const label = `${it.weeks} WK`, w = ctx.measureText(label).width + 8;
        ctx.fillStyle = "rgba(14,18,23,.9)";
        ctx.fillRect(it.x - w / 2, it.y + it.px * 0.5, w, 15);
        ctx.fillStyle = "#d6ad55";
        ctx.fillText(label, it.x, it.y + it.px * 0.5 + 11);
      }
    }
    ctx.restore();
    if (moving) map.keepAnimating(120); // keep the smoke moving, a few times a second
  },
  hit(map, x, y) {
    if (!useBuildUi.getState().on) return false;
    const c = countyAt(map, x, y);
    if (!c) return false;
    useBuildUi.getState().set({ sel: c.index });
    map.schedule();
    return true;
  },
  hover(map, x, y) {
    const ui = useBuildUi.getState(), g = game();
    if (!ui.on || !g) return null;
    const c = countyAt(map, x, y);
    if ((c?.index ?? null) !== ui.hover) { ui.set({ hover: c?.index ?? null }); map.schedule(); }
    if (!c) return null;
    const tile = tilesApi.getTile(g, c.index), city = tilesApi.city(g, c.index);
    const what = city.level ? `${city.name}, ${tilesApi.levelNames[city.level]}` : city.building ? `${city.name}, a town going up` : tile?.items.map((b) => tilesApi.builds[b.kind].name).join(", ") || "Empty land";
    return `<b>${esc(c.name)}, ${esc(c.state)}</b><span>${esc(what)}</span><span>${tile?.items.length ?? 0} of ${tilesApi.slots(g, c.index)} slots used${tilesApi.coastal(g, c.index) ? ", on the water" : ""}</span><em>Click to build here</em>`;
  },
};

function pos([x, y]: XY) {
  return { x, y };
}

// build mode lives in the cities overlay: turning one on turns on the other
const CITIES = "cities";
let before = "political"; // the overlay to go back to when build mode ends
// turn build mode on or off. fly = zoom in if you're far out (the Build button and B do; picking
// the overlay from the lens doesn't move the map)
export function setBuild(on: boolean, county: number | null = null, fly = true) {
  const map = mapHandle.map, store = useGameStore.getState();
  useBuildUi.getState().set({ on, hover: null, sel: on ? county : null });
  document.body.classList.toggle("building", on);
  store.showCard(null);
  if (on && store.mapMode !== CITIES) { before = store.mapMode; store.setMapMode(CITIES); }
  if (!on && store.mapMode === CITIES) store.setMapMode(before === CITIES ? "political" : before);
  if (map && on && fly && county === null && map.cam.k < 40) map.flyToWorld(map.toWorld(map.vw / 2, map.canvas.clientHeight / 2), BUILD_K);
  map?.schedule();
}

// the city card's "Build here": straight into build mode on that city's county
function buildHere(lon: number, lat: number, picked?: number) {
  const g = game(), map = mapHandle.map;
  if (!g || !map) return;
  const city = citiesApi.getCities(g).find((c) => Math.abs(c.lon - lon) < 0.01 && Math.abs(c.lat - lat) < 0.01);
  const county = picked ?? (city ? tilesApi.countyOfCity(g, city.id) : -1);
  setBuild(true, county >= 0 ? county : null);
  map.flyToWorld(project([lon, lat]), 70);
}

export function BuildMode() {
  const ui = useBuildUi();
  const g = useGameStore((s) => s.game)!;
  const order = useGameStore((s) => s.order);
  const [, force] = useState(0);
  useEffect(() => {
    let added: ProvinceMap | null = null;
    const attach = () => { const m = mapHandle.map; if (m && added !== m) { m.layers.push(layer); added = m; } };
    attach();
    const t = setInterval(attach, 500);
    buildHook.enter = buildHere;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useBuildUi.getState();
      if (e.key === "b" || e.key === "B") { setBuild(!s.on); force((n) => n + 1); e.preventDefault(); }
      if (e.key === "Escape" && s.on) {
        if (s.sel !== null) s.set({ sel: null });
        else setBuild(false);
        mapHandle.map?.schedule();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey, true);
      if (added) added.layers = added.layers.filter((l) => l !== layer);
      buildHook.enter = null;
    };
  }, []);
  // picking the cities overlay from the lens opens build mode; picking another one closes it
  const mapMode = useGameStore((s) => s.mapMode);
  useEffect(() => {
    const on = useBuildUi.getState().on;
    if (mapMode === CITIES && !on) setBuild(true, null, false);
    if (mapMode !== CITIES && on) { useBuildUi.getState().set({ on: false, sel: null, hover: null }); document.body.classList.remove("building"); mapHandle.map?.schedule(); }
  }, [mapMode]);
  // redraw only when something on the tiles changed (a week passing, an order), not every sim day
  const tilesSig = tilesApi.isActive(g) ? JSON.stringify(tilesApi.getTiles(g)) : "";
  useEffect(() => { mapHandle.map?.schedule(); }, [tilesSig]);

  if (!tilesApi.isActive(g)) return null;
  return (
    <>
      {/* the build button belongs to the development overlay */}
      {mapMode === CITIES && <button id="buildbtn" className="steel" aria-pressed={ui.on} title="Build on the map (B)" onClick={() => setBuild(!ui.on)}>
        <Icon name="build" />
        <b>Build</b>
        <small>B</small>
      </button>}
      {ui.on && <Tray county={ui.sel} order={order} />}
    </>
  );
}

function Tray({ county, order }: { county: number | null; order: (o: Order, text: string) => void }) {
  const g = useGameStore((s) => s.game)!;
  const [tab, setTab] = useState<string>("");
  const map = mapHandle.map;
  const c = county !== null ? map?.counties[county] : undefined;
  if (!c) {
    return (
      <section id="tray" className="steel" aria-label="Build">
        <div className="trayhead"><span className="tag">Build</span><b>Pick a province</b><small>Every province is a tile; gold outlines already have something built. Esc to stop.</small></div>
      </section>
    );
  }
  const tile = tilesApi.getTile(g, c.index), city = tilesApi.city(g, c.index), slots = tilesApi.slots(g, c.index);
  const used = tilesApi.used(g, c.index);
  const stateSlots = tilesApi.stateSlots(g, c.state);
  const place = city.name ? `${city.name}` : `${c.name}`;
  const money = (n: number) => `$${n}M`;
  const items = tile?.items ?? [];
  const tabs = [{ id: "built", name: `Built${items.length ? ` ${items.length}` : ""}`, note: "What stands here" }, ...tilesApi.categories];
  const current = tabs.some((t) => t.id === tab) ? tab : items.length ? "built" : city.level ? "housing" : "military";
  const options = tilesApi.kinds.filter((kind) => tilesApi.builds[kind].cat === current).map((kind) => ({ kind, def: tilesApi.builds[kind], why: tilesApi.whyNot(g, c.index, kind) }));
  const needsTown = options.some((o) => o.why === "Needs a town first");
  const canFound = tilesApi.canFound(g, c.index);
  return (
    <section id="tray" className="steel" aria-label="Build">
      <div className="trayhead">
        <span className="tag">{city.level ? tilesApi.levelNames[city.level] : city.building ? "New town" : "Province"}</span>
        <b>{city.name ? `${city.name}, ` : ""}{c.name}</b>
        <small>{c.state} · {used} of {slots} slots · state {stateSlots.used} of {stateSlots.total}{tilesApi.coastal(g, c.index) ? " · on the water" : ""}</small>
        <button className="x" aria-label="Done" onClick={() => { useBuildUi.getState().set({ sel: null }); map?.schedule(); }}>×</button>
      </div>
      <div className="traytabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === current} title={t.note} onClick={() => setTab(t.id)}>{t.name}</button>
        ))}
      </div>
      <div className="trayrow">
        {current === "built" && !items.length && <p className="trayempty">Nothing here yet. {city.level ? "Pick a tab to build." : "Found a town to build homes, factories and services. Military bases, airfields, defenses and farms need no town."}</p>}
        {current === "built" && items.map((b) => b.baseId ? (
          // a real base: the war department opens and closes it, from the military panel
          <button key={b.id} className="tb base" title="Opened and closed by the War Department (Military panel)" onClick={() => useGameStore.getState().setOpenPanel("military")}>
            <img src={thumb(b.kind)} alt="" />
            <b>{tilesApi.baseName(g, b.baseId) || tilesApi.builds[b.kind].name}</b>
            <small>{tilesApi.builds[b.kind].name} · War Dept.</small>
          </button>
        ) : (
          <button key={b.id} className={`tb built1 ${b.weeks || b.razing ? "wip" : ""}`} disabled={!!b.razing}
            title={b.weeks ? "Stop building it" : `Tear it down: ${money(Math.round(tilesApi.builds[b.kind].cost * tilesApi.raze.share * 100) / 100)}, ${tilesApi.raze.weeks} weeks`}
            onClick={() => order({ type: "tiles/raze", county: c.index, buildingId: b.id }, b.weeks ? `Stopped the ${tilesApi.builds[b.kind].name.toLowerCase()} in ${place}` : `Tearing down a ${tilesApi.builds[b.kind].name.toLowerCase()} in ${place}`)}>
            <img src={thumb(b.kind)} alt="" />
            <b>{tilesApi.builds[b.kind].name}</b>
            <small>{b.razing ? `Down in ${b.razing} wk` : b.weeks ? `${b.weeks} weeks left` : "Tear down"}</small>
          </button>
        ))}
        {current !== "built" && canFound && (needsTown || current === "housing") && (
          <button className="tb found" onClick={() => order({ type: "tiles/found", county: c.index }, `New town going up in ${c.name}, ${c.state}`)}>
            <img src={thumb("level1")} alt="" />
            <b>Found a town</b>
            <small>{money(tilesApi.foundTown.cost)} · {tilesApi.foundTown.weeks} weeks</small>
          </button>
        )}
        {current !== "built" && options.map(({ kind, def, why }) => (
          <button key={kind} className="tb" disabled={!!why} title={why || def.note}
            onClick={() => order({ type: "tiles/build", county: c.index, kind }, `${def.name} going up in ${place}, ${money(def.cost)}, ${def.weeks} weeks`)}>
            <img src={thumb(kind)} alt="" />
            <b>{def.name}</b>
            <small>{why || (def.scope === "nation" ? `${money(def.cost)} · ${def.weeks} wks · ${tilesApi.nationCount(g, kind)}/${def.limit ?? 1}` : `${money(def.cost)} · ${def.weeks} wks`)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

