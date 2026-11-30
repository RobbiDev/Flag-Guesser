// the city editor: keep zooming into a city and the map turns into the city. blocks are generated
// from the real county shapes, so the city sits on the real coastline (chicago stops at the lake).
// painting a zone sends a real cities/zone order for the district under the brush; services,
// transit and expanding the limits are real orders too. roads and districts are plans for now.

import { useEffect, useState } from "react";
import { create } from "zustand";
import { citiesApi, type City, type DistrictKind, type Service } from "../index";
import { localgovApi } from "../../localgov";
import { populationApi } from "../../population";
import { territoryApi } from "../../territory";
import { clockApi } from "../../clock";
import { clamp01, fbm, project, scale, scales, WORLD_W, type XY } from "../../../render/geo";
import type { MapLayer, ProvinceMap } from "../../../render/ProvinceMap";
import { mapHandle } from "../../../ui/shell/MapStage";
import { useGameStore } from "../../../ui/store";
import { useGame } from "../../../ui/components";
import { Icon, Portrait, Stamp, type IconName } from "../../../ui/kit";

const CITY_IN = 50, CITY_FULL = 120; // zoom where the city starts to show, and where it's fully in

type Zone = "res" | "dense" | "com" | "office" | "ind" | "park" | "gov" | "open";
const ZONES: Record<Zone, { name: string; color: string; roof: string; district: DistrictKind }> = {
  res: { name: "Residential", color: "#8ea06a", roof: "#a9b985", district: "residential" },
  dense: { name: "Apartments", color: "#6f8f5a", roof: "#8aa876", district: "residential" },
  com: { name: "Commercial", color: "#5f86ae", roof: "#7ea2c6", district: "commercial" },
  office: { name: "Offices", color: "#47678f", roof: "#6383ab", district: "commercial" },
  ind: { name: "Industrial", color: "#b58a52", roof: "#cfa46a", district: "industrial" },
  park: { name: "Park", color: "#4f7a45", roof: "#5f8c52", district: "empty" },
  gov: { name: "Government", color: "#9a7fa8", roof: "#b39ac0", district: "government" },
  open: { name: "Open land", color: "#7c7462", roof: "#8f8673", district: "empty" },
};
const HEIGHT: Record<Zone, number> = { res: 0.8, dense: 2.6, com: 4, office: 9, ind: 1.6, park: 0, gov: 2, open: 0 };

// neighborhoods for the biggest cities, so the editor reads as a real place
const HOODS: Record<string, Array<[string, number, number]>> = {
  Chicago: [["The Loop", -87.632, 41.881], ["Near North", -87.632, 41.9], ["Lincoln Park", -87.645, 41.922], ["Lakeview", -87.66, 41.94], ["West Side", -87.7, 41.88], ["Back of the Yards", -87.66, 41.81], ["Hyde Park", -87.595, 41.8], ["South Chicago", -87.56, 41.74], ["Pullman", -87.61, 41.69], ["Uptown", -87.66, 41.966]],
  "New York": [["Midtown", -73.985, 40.755], ["Lower Manhattan", -74.01, 40.708], ["Harlem", -73.945, 40.81], ["Brooklyn Heights", -73.995, 40.696], ["Williamsburg", -73.957, 40.714], ["Astoria", -73.92, 40.764], ["The Bronx", -73.9, 40.84]],
  Detroit: [["Downtown", -83.046, 42.331], ["Corktown", -83.07, 42.33], ["Highland Park", -83.096, 42.405], ["Dearborn", -83.18, 42.32], ["Hamtramck", -83.05, 42.393]],
};

interface Block { i: number; j: number; x: number; y: number; zone: Zone; height: number; value: number; crime: number; smoke: number; traffic: number; district: number }
interface CityData { city: City; blocks: Block[]; byKey: Map<string, Block>; water: XY[]; bw: number; bh: number; labels: Array<{ t: string; xy: XY }> }

const cache = new Map<string, CityData>();

function buildCity(map: ProvinceMap, c: City): CityData {
  const hit = cache.get(c.id);
  if (hit) return hit;
  const probe = document.createElement("canvas").getContext("2d")!;
  const near = map.countiesNear(c.lon, c.lat, 0.75);
  const land = new Map<string, boolean>();
  const landAt = (i: number, j: number, x: number, y: number) => {
    const key = `${i},${j}`;
    let v = land.get(key);
    if (v === undefined) { v = near.some((k) => probe.isPointInPath(k.path, x, y)); land.set(key, v); }
    return v;
  };
  const step = 0.0065;
  const [cx, cy] = project([c.lon, c.lat]);
  const bw = project([c.lon + step, c.lat])[0] - cx;
  const bh = cy - project([c.lon, c.lat + step])[1];
  const pop = c.population / 1000;
  const radius = 0.085 + Math.sqrt(pop) * 0.075;
  const n = Math.ceil(radius / step);
  const blocks: Block[] = [], byKey = new Map<string, Block>(), water: XY[] = [];
  const cols = citiesApi.gridWidth;
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const d = Math.hypot(i * step, j * step * 1.25) / radius;
    if (d > 1 + (fbm(i / 6, j / 6, 88) - 0.5) * 0.45) continue;
    const x = cx + i * bw, y = cy - j * bh;
    if (!landAt(i, j, x + bw / 2, y + bh / 2)) continue;
    if (i % 8 === 0 || j % 8 === 0) continue; // avenues
    const river = Math.abs(j - Math.round(Math.sin(i / 9) * 3) - 1);
    if (c.name === "Chicago" && i < 2 && river < 1) { water.push([x, y]); continue; }
    const wet = !landAt(i + 2, j, x + bw * 2.5, y + bh / 2) || !landAt(i - 2, j, x - bw * 1.5, y + bh / 2);
    const nz = fbm(i / 7, j / 7, 41), core = d < 0.13;
    const zone: Zone = core ? (nz > 0.5 ? "office" : "com")
      : wet && d < 0.8 ? "park"
      : (j < -6 && nz > 0.45) || (river < 3 && i < -3) ? "ind"
      : d < 0.35 && nz > 0.55 ? "dense"
      : fbm(i / 2, j / 2, 7) > 0.74 ? "park"
      : d > 0.82 && nz < 0.4 ? "open"
      : (i * 7 + j * 13) % 97 === 0 ? "gov" : "res";
    const height = zone === "office" ? 6 + (1 - d) * 14 : zone === "com" ? 3 + (1 - d) * 5 : HEIGHT[zone];
    // which of the sim's districts this block belongs to: the city's grid laid over its footprint
    const col = Math.min(cols - 1, Math.floor(((i + n) / (2 * n + 1)) * cols));
    const row = Math.min(c.rows - 1, Math.floor(((n - j) / (2 * n + 1)) * c.rows));
    const b: Block = {
      i, j, x, y, zone, height, district: row * cols + col,
      value: clamp01(1 - d + (nz - 0.5) * 0.4 + (wet ? 0.15 : 0)),
      crime: clamp01(0.25 + (zone === "ind" ? 0.25 : 0) + (fbm(i / 5, j / 5, 12) - 0.5) * 0.7),
      smoke: clamp01(zone === "ind" ? 0.75 : 0.1 + Math.max(0, 0.6 - Math.hypot(i + 10, j + 12) / 25)),
      traffic: clamp01(1 - d * 1.2 + (i % 8 === 1 || j % 8 === 1 ? 0.3 : 0)),
    };
    blocks.push(b);
    byKey.set(`${i},${j}`, b);
  }
  blocks.sort((p, q) => p.y - q.y);
  const data: CityData = { city: c, blocks, byKey, water, bw, bh, labels: (HOODS[c.name] ?? []).map(([t, lo, la]) => ({ t, xy: project([lo, la]) })) };
  cache.set(c.id, data);
  return data;
}

// ---------- ui state for the editor (not saved) ----------
type View = "zones" | "value" | "crime" | "smoke" | "traffic";
interface EditorState {
  cityId: string | null;
  alpha: number;
  tool: ToolId;
  sub: string;
  view: View;
  hover: Block | null;
  set: (patch: Partial<EditorState>) => void;
}
const useEditor = create<EditorState>((set) => ({ cityId: null, alpha: 0, tool: "zone", sub: "res", view: "zones", hover: null, set: (patch) => set(patch) }));
export const useInCity = () => useEditor((s) => s.alpha > 0.6 && !!s.cityId);

const viewScale: Record<Exclude<View, "zones">, (t: number) => string> = {
  value: scale(["#4a3c30", "#8a7a52", "#c9b46a", "#e8dca0"]),
  crime: scales.crime,
  smoke: scale(["#5a6a50", "#8a8a5a", "#9a6a3a", "#4a2a1a"]),
  traffic: scale(["#4f6a4f", "#c9b45a", "#c9622f", "#8f1f1f"]),
};

// ---------- tools ----------
type ToolId = "zone" | "roads" | "transit" | "services" | "districts" | "landmarks" | "bulldoze";
interface ToolOpt { id: string; name: string; cost?: string; color?: string; locked?: boolean; service?: Service; district?: DistrictKind }
function tools(year: number): Record<ToolId, { name: string; icon: IconName; brush?: string; opts: ToolOpt[] }> {
  return {
    zone: { name: "Zoning", icon: "zone", brush: "#ffd24a", opts: (Object.keys(ZONES) as Zone[]).filter((z) => z !== "open").map((z) => ({ id: z, name: ZONES[z].name, color: ZONES[z].color })) },
    roads: { name: "Roads", icon: "roads", opts: [{ id: "street", name: "Street", cost: "$40K a block" }, { id: "avenue", name: "Avenue", cost: "$90K a block" }, { id: "boulevard", name: "Boulevard", cost: "$150K a block" }, { id: "highway", name: "Highway", cost: year < 1956 ? "unlocks 1956" : "$1M a mile", locked: year < 1956 }] },
    transit: { name: "Transit", icon: "transit", opts: [{ id: "streetcar", name: "Streetcar", cost: "one more level", service: "transit" }, { id: "bus", name: "Bus route", cost: "one more level", service: "transit" }, { id: "el", name: "Elevated train", cost: "one more level", service: "transit" }, { id: "subway", name: "Subway", cost: year < 1904 ? "unlocks 1904" : "one more level", service: "transit", locked: year < 1904 }] },
    services: { name: "Services", icon: "services", opts: [{ id: "police", name: "Police station", service: "police" }, { id: "fire", name: "Fire house", service: "fire" }, { id: "hospital", name: "Hospital", service: "hospitals" }, { id: "school", name: "School", service: "schools" }] },
    districts: { name: "Districts", icon: "districts", opts: [{ id: "paint", name: "Paint a district" }, { id: "curfew", name: "Curfew zone" }, { id: "dry", name: "Dry district" }, { id: "rent", name: "Rent control" }] },
    landmarks: { name: "Landmarks", icon: "landmarks", opts: [{ id: "university", name: "University", cost: "a district", district: "university" }, { id: "civic", name: "Civic center", cost: "a district", district: "government" }, { id: "port", name: "Port", cost: "a district", district: "port" }, { id: "airport", name: "Airport", cost: year < 1927 ? "unlocks 1927" : "$5M, planned", locked: year < 1927 }] },
    bulldoze: { name: "Bulldoze", icon: "bulldoze", brush: "#d0705e", opts: [] },
  };
}

// ---------- the map layer ----------
function nearestCity(map: ProvinceMap): City | null {
  const game = useGameStore.getState().game;
  if (!game) return null;
  const [wx, wy] = map.toWorld(map.vw / 2, map.vh / 2);
  let best: City | null = null, bd = Infinity;
  for (const c of citiesApi.getCities(game)) {
    const [x, y] = project([c.lon, c.lat]);
    const dx = ((((x - wx) % WORLD_W) + WORLD_W * 1.5) % WORLD_W) - WORLD_W / 2;
    const d = Math.hypot(dx, y - wy) * map.cam.k;
    if (d < bd) { bd = d; best = c; }
  }
  return best && bd < Math.max(map.vw, map.vh) * 0.9 && map.cam.k > CITY_IN ? best : null;
}

function blockAt(map: ProvinceMap, x: number, y: number): Block | null {
  const ed = useEditor.getState();
  const game = useGameStore.getState().game;
  const city = ed.cityId && game ? citiesApi.getCity(game, ed.cityId) : null;
  if (!city || ed.alpha < 0.6) return null;
  const data = buildCity(map, city);
  const [wx, wy] = map.toWorld(x, y);
  const [cx, cy] = project([city.lon, city.lat]);
  const ux = cx + ((((wx - cx) % WORLD_W) + WORLD_W * 1.5) % WORLD_W) - WORLD_W / 2;
  const i = Math.floor((ux - cx) / data.bw), j = Math.ceil((cy - wy) / data.bh);
  return data.byKey.get(`${i},${j}`) ?? null;
}

const layer: MapLayer = {
  suppressLabels: () => useEditor.getState().alpha > 0.25,
  drawWorld(map, ctx, k) {
    const target = nearestCity(map);
    const a = target ? clamp01((k - CITY_IN) / (CITY_FULL - CITY_IN)) : 0;
    const ed = useEditor.getState();
    if ((target?.id ?? null) !== ed.cityId || Math.abs(a - ed.alpha) > 0.01) setTimeout(() => ed.set({ cityId: target?.id ?? null, alpha: a }), 0);
    if (!target || a <= 0) return;
    const data = buildCity(map, target);
    const { bw, bh } = data, gap = 0.16;
    ctx.save();
    const [ax, ay] = map.toWorld(0, 0), [bx, by] = map.toWorld(map.vw, map.vh);
    ctx.fillStyle = `rgba(8,10,14,${0.5 * a})`;
    ctx.fillRect(ax - WORLD_W, ay, bx - ax + WORLD_W * 2, by - ay);
    ctx.globalAlpha = a;
    ctx.fillStyle = "#3b3a33";
    for (const b of data.blocks) ctx.fillRect(b.x - bw * 0.5, b.y - bh * 0.5, bw * 2, bh * 2);
    ctx.fillStyle = "#1d2b37";
    for (const [x, y] of data.water) ctx.fillRect(x, y, bw, bh);
    const lift = Math.min(1, k / 300);
    for (const b of data.blocks) {
      const zx = b.x + (bw * gap) / 2, zy = b.y + (bh * gap) / 2, w = bw * (1 - gap), h = bh * (1 - gap);
      const z = ZONES[b.zone];
      const fill = ed.view === "zones" ? z.color : viewScale[ed.view](b[ed.view]);
      const up = Math.min(1, b.height / 20) * lift * bh * 0.75;
      if (up > 0.0001) { ctx.fillStyle = "rgba(10,10,8,.45)"; ctx.fillRect(zx + up * 0.6, zy + up * 0.2, w, h); }
      ctx.fillStyle = fill;
      ctx.fillRect(zx, zy - up, w, h);
      if (up > 0.0001 && ed.view === "zones") { ctx.fillStyle = z.roof; ctx.fillRect(zx + w * 0.12, zy - up + h * 0.12, w * 0.76, h * 0.5); }
    }
    if (ed.hover) {
      const b = ed.hover;
      ctx.strokeStyle = ed.tool === "bulldoze" ? "#d0705e" : "#ffd24a";
      ctx.lineWidth = 2 / k;
      const r = ed.tool === "zone" ? 1 : 0;
      ctx.strokeRect(b.x - r * bw, b.y - r * bh, bw * (1 + 2 * r), bh * (1 + 2 * r));
    }
    if (k > 90) {
      ctx.font = `800 ${16 / k}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      for (const l of data.labels) {
        ctx.lineWidth = 3.5 / k;
        ctx.strokeStyle = "rgba(18,20,24,.75)";
        ctx.strokeText(l.t.toUpperCase(), l.xy[0], l.xy[1]);
        ctx.fillStyle = "#f2ead6";
        ctx.fillText(l.t.toUpperCase(), l.xy[0], l.xy[1]);
      }
    }
    ctx.restore();
    if (a < 1) map.schedule();
  },
  hover(map, x, y) {
    const b = blockAt(map, x, y);
    const ed = useEditor.getState();
    if (b !== ed.hover) { ed.set({ hover: b }); map.schedule(); }
    if (!b) return null;
    const money = "$".repeat(1 + Math.round(b.value * 3));
    return `<b>${ZONES[b.zone].name}</b><span>District ${b.district + 1}</span><em>Land value ${money} · Crime ${Math.round(b.crime * 100)}% · Smoke ${Math.round(b.smoke * 100)}%</em>`;
  },
  hit(map, x, y) {
    const b = blockAt(map, x, y);
    if (!b) return false;
    const store = useGameStore.getState();
    const ed = useEditor.getState();
    const game = store.game;
    const city = game && ed.cityId ? citiesApi.getCity(game, ed.cityId) : null;
    if (!game || !city) return true;
    const data = buildCity(map, city);
    const opt = tools(clockApi.getDate(game).year)[ed.tool].opts.find((o) => o.id === ed.sub);
    const zoneTo = (kind: DistrictKind, label: string) => {
      if (city.grid[b.district] !== kind) store.order({ type: "cities/zone", cityId: city.id, districtIndex: b.district, district: kind }, `${label} in district ${b.district + 1}, ${city.name}`);
    };
    if (ed.tool === "zone") {
      const zone = ed.sub as Zone;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const nb = data.byKey.get(`${b.i + di},${b.j + dj}`);
        if (nb) { nb.zone = zone; nb.height = HEIGHT[zone]; }
      }
      zoneTo(ZONES[zone].district, `${ZONES[zone].name} zoning`);
    } else if (ed.tool === "bulldoze") {
      b.zone = "open";
      b.height = 0;
      zoneTo("empty", "Cleared land");
    } else if (opt?.service) {
      store.order({ type: "cities/service", cityId: city.id, service: opt.service, delta: 1 }, `${opt.name} for ${city.name}`);
    } else if (opt?.district) {
      b.zone = opt.district === "university" || opt.district === "government" ? "gov" : "ind";
      zoneTo(opt.district, opt.name);
    } else if (opt) {
      store.addSlip({ title: "Plan filed", text: `${opt.name} planned in ${city.name}${opt.cost ? `, ${opt.cost}` : ""}. Not simulated yet.`, stamp: "Order", kind: "order", expires: Date.now() + 4500 });
    }
    map.schedule();
    return true;
  },
};

// ---------- the city hall card and the tool bar ----------
export function CityEditor() {
  const game = useGame();
  const ed = useEditor();
  const [hint, setHint] = useState<{ x: number; y: number; name: string } | null>(null);
  useEffect(() => {
    let added: ProvinceMap | null = null;
    const attach = () => {
      const map = mapHandle.map;
      if (map && added !== map) { map.layers.push(layer); added = map; }
    };
    attach();
    const t = setInterval(attach, 500);
    // a hint while you're zooming toward a city
    const after = () => {
      const map = mapHandle.map;
      if (!map) return;
      const e = useEditor.getState();
      if (!e.cityId && map.cam.k > 14 && map.cam.k < CITY_IN) {
        const [wx, wy] = map.toWorld(map.vw / 2, map.vh / 2);
        const c = citiesApi.getCities(useGameStore.getState().game!).find((q) => { const [x, y] = project([q.lon, q.lat]); return Math.hypot(x - wx, y - wy) * map.cam.k < 220; });
        if (c) { const [sx, sy] = map.screenOf([c.lon, c.lat]); setHint((h) => (h && h.name === c.name && Math.abs(h.x - sx) < 1 && Math.abs(h.y - sy) < 1 ? h : { x: sx, y: sy, name: c.name })); return; }
      }
      setHint((h) => (h ? null : h));
    };
    mapHandle.afterDraw.add(after);
    return () => {
      clearInterval(t);
      mapHandle.afterDraw.delete(after);
      if (added) added.layers = added.layers.filter((l) => l !== layer);
    };
  }, []);

  const on = ed.alpha > 0.6 && !!ed.cityId;
  const city = ed.cityId ? citiesApi.getCity(game, ed.cityId) : undefined;
  const year = clockApi.getDate(game).year;
  const all = tools(year);
  return (
    <>
      {hint && !on && <div id="cityHint" className="steel" style={{ transform: `translate(${hint.x - 90}px,${hint.y + 18}px)` }}>Keep zooming to enter {hint.name}</div>}
      <div id="cityUi" style={{ opacity: on ? 1 : 0, visibility: on ? "visible" : "hidden", pointerEvents: on ? undefined : "none" }}>
        {city && <CityHall city={city} view={ed.view} setView={(view) => { ed.set({ view }); mapHandle.map?.schedule(); }} />}
        <div id="ctoolbar">
          <div id="csub" className="steel">
            {all[ed.tool].opts.length ? all[ed.tool].opts.map((o) => (
              <button key={o.id} aria-pressed={ed.sub === o.id} disabled={o.locked} onClick={() => ed.set({ sub: o.id })}>
                {o.color && <i style={{ background: o.color }} />}<b>{o.name}</b>{o.cost && <small>{o.cost}</small>}
              </button>
            )) : <span className="csubnote">Click a block to clear it.</span>}
          </div>
          <nav id="ctools" className="steel" aria-label="City tools">
            {(Object.keys(all) as ToolId[]).map((id) => (
              <button key={id} aria-pressed={ed.tool === id} onClick={() => ed.set({ tool: id, sub: all[id].opts.find((o) => !o.locked)?.id ?? "" })}>
                <Icon name={all[id].icon} /><span>{all[id].name}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>
    </>
  );
}

function CityHall({ city, view, setView }: { city: City; view: View; setView: (v: View) => void }) {
  const game = useGame();
  const map = mapHandle.map;
  const data = map ? buildCity(map, city) : null;
  const stats = citiesApi.stats(game, city);
  const growth = citiesApi.growth(game, city);
  const mayor = localgovApi.getMayor(game, city.id);
  const total = data?.blocks.length || 1;
  const count = (z: Zone) => data?.blocks.filter((b) => b.zone === z).length ?? 0;
  const jobs = Math.min(1, stats.jobCapacity / Math.max(1, city.population));
  const mood = populationApi.getStateMood(game, city.stateId);
  // the city wants whatever it's shortest on
  const wants: string[] = [];
  if (stats.housing < city.population * 0.95) wants.push(`More housing. ${Math.round(city.population - stats.housing)}K people have nowhere good to live.`);
  const services = (Object.keys(citiesApi.services) as Service[]).sort((a, b) => stats.coverage[a] - stats.coverage[b]);
  for (const s of services.slice(0, 2)) if (stats.coverage[s] < 0.9) wants.push(`${citiesApi.services[s].label}: covering ${Math.round(stats.coverage[s] * 100)}% of the city.`);
  if (jobs < 0.85) wants.push("Jobs. Zone industry or commerce.");
  if (!wants.length) wants.push("Nothing urgent. The mayor is happy.");
  const back = () => { map?.flyToWorld(project([city.lon, city.lat]), 18); };
  return (
    <section id="cityPanel" className="paper" aria-label="City hall">
      <div className="cityhead">
        <Portrait name={mayor?.name ?? `${city.name} mayor`} />
        <div><Stamp tone="black">City hall</Stamp><h2>{city.name}</h2><small>{territoryApi.getStateName(game, city.stateId)}. {mayor ? `Mayor ${mayor.name} (${mayor.party}).` : ""}</small></div>
      </div>
      <div className="cstats">
        <div><span>Population</span><b>{Math.round(city.population).toLocaleString("en-US")}K</b><i className={growth.value >= 0 ? "up" : "down"}>{growth.value >= 0 ? "▲" : "▼"} {(Math.abs(growth.value) * 100).toFixed(1)}%</i></div>
        <div><span>Jobs filled</span><b>{Math.round(jobs * 100)}%</b><i className={jobs >= 0.9 ? "up" : "down"}>{jobs >= 0.9 ? "enough" : "short"}</i></div>
        <div><span>Happiness</span><b>{Math.round(mood)}%</b><i /></div>
        <div><span>Services</span><b>${citiesApi.serviceCost(city).toFixed(1)}M</b><i>a year</i></div>
      </div>
      <div className="h">Land use<small>{total} blocks, {city.grid.length} districts</small></div>
      <div className="landuse">{(["res", "dense", "com", "office", "ind", "park"] as Zone[]).map((z) => <i key={z} style={{ width: `${(count(z) / total) * 100}%`, background: ZONES[z].color }} title={ZONES[z].name} />)}</div>
      <div className="legendz">{(["res", "dense", "com", "office", "ind", "park"] as Zone[]).map((z) => <span key={z}><i style={{ background: ZONES[z].color }} />{ZONES[z].name}</span>)}</div>
      <div className="h">Info view<small>what the colors show</small></div>
      <div className="views">
        {([["zones", "Zones"], ["value", "Land value"], ["crime", "Crime"], ["smoke", "Pollution"], ["traffic", "Traffic"]] as Array<[View, string]>).map(([id, n]) => (
          <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{n}</button>
        ))}
      </div>
      <div className="h">The city wants<small>from the mayor's office</small></div>
      <ul className="wants">{wants.slice(0, 3).map((w) => <li key={w}>{w}</li>)}</ul>
      <div className="acts" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button className="act" disabled={city.rows >= citiesApi.maxRows} onClick={() => useGameStore.getState().order({ type: "cities/expand", cityId: city.id }, `${city.name} city limits expanded`)}>Expand the limits<small>$8M, more districts</small></button>
        <button className="act" onClick={back}>Back to the map<small>or zoom out</small></button>
      </div>
    </section>
  );
}
