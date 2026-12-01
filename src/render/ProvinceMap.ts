// the province map. canvas 2d, no game logic: colors, icons and labels are handed in from outside.
//
// how it works:
// 1. us counties (topology, shared arcs) and 1938 world regions are projected once into cached Path2Ds
// 2. a map mode is a color per county and per country, plus optional icons
// 3. hover and clicks test the real shapes under the cursor (bounding box, then point in path)
// 4. the world is drawn in copies east to west so it wraps; up and down stop at the poles
//
// canvas 2d instead of pixi: ~3,300 static filled paths redraw faster as cached Path2Ds than as pixi
// graphics, curved per-letter labels and paper grain are all plain canvas calls.

import { Terrain, politicalAlpha } from "./terrain";
import { BakedTiles } from "./bakedTiles";
import { WORLD_LEFT, WORLD_W, clamp01, fbm, hash, project, unproject, type LonLat, type XY } from "./geo";
import { buildCountryLabels, type CountryLabel } from "./labels";

// ---------- input data ----------
export interface CountyData {
  id: string;
  name: string;
  state: string;
  center: LonLat;
  neighbors: number[];
  elev: number;
  type: "Polygon" | "MultiPolygon";
  arcs: number[][] | number[][][];
}
export interface ProvinceFile {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  counties: CountyData[];
}
export interface RegionData {
  id: string;
  name: string;
  owner: string;
  polygons: number[][]; // flat lon,lat pairs per ring
}
export interface StateShape {
  id: string;
  name: string;
  polygons: number[][];
}

// ---------- what the map hands back ----------
export interface County {
  kind: "county";
  index: number;
  id: string;
  name: string;
  state: string; // the state the county was baked in; the shell resolves merges
  lon: number;
  lat: number;
  elev: number;
  pickId: number;
  path: Path2D;
}
export interface Country {
  kind: "country";
  index: number;
  id: string; // region id
  name: string;
  owner: string;
  lon: number;
  lat: number;
  pickId: number;
  path: Path2D;
  area: number;
}
// a province abroad (a state, province or prefecture): the war map's ground outside the us
export interface Foreign {
  kind: "foreign";
  index: number; // its index in the war graph (after the counties)
  name: string;
  pickId: number;
  path: Path2D;
}
export interface ForeignFile {
  offset: number;
  // countries with a land border on the counties: drawn from their provinces, not their 1938 shape
  border?: string[];
  provinces: Array<{ name: string; owner?: string; polygons: number[][] }>;
}

export type Province = County | Country | Foreign;

export interface MapCity {
  id: string;
  name: string;
  lon: number;
  lat: number;
  pop: number; // millions
}
export interface MapMarker {
  id: string;
  lon: number;
  lat: number;
  urgent?: boolean;
}

export type MapIcon =
  | { type: "circle"; lon: number; lat: number; r: number; fill: string; stroke: string }
  | { type: "base"; lon: number; lat: number; base: "army" | "air" | "naval"; label: string }
  | { type: "line"; from: LonLat; to: LonLat; color: string; width: number; dash?: boolean }
  | { type: "ring"; lon: number; lat: number; label: string; color?: string }
  | { type: "text"; lon: number; lat: number; label: string; color?: string };

// a mode as the renderer sees it: colors per province, icons, and whether it is about the world
export interface MapPaint {
  id: string;
  world?: boolean;
  county: (c: County) => string;
  // the same color without the per-county wobble: zoomed out, counties merge into flat states
  countyFlat?: (c: County) => string;
  terrain?: boolean; // paint the land under north america and show these colors see-through
  country: (c: Country) => string;
  icons?: MapIcon[];
  showCities?: boolean;
}

export type MapHit =
  | { kind: "county"; county: County }
  | { kind: "country"; country: Country }
  | { kind: "city"; city: MapCity }
  | { kind: "marker"; marker: MapMarker }
  | { kind: "foreign"; province: Foreign };

// extra drawing (the city editor) plugs in here
export interface MapLayer {
  drawWorld?(map: ProvinceMap, ctx: CanvasRenderingContext2D, k: number): void;
  suppressLabels?(map: ProvinceMap): boolean;
  hit?(map: ProvinceMap, x: number, y: number, e?: { shift: boolean }): boolean; // true = the layer took the click
  rightClick?(map: ProvinceMap, x: number, y: number): boolean;
  hover?(map: ProvinceMap, x: number, y: number): string | null; // tooltip html, or null
}

// a five-point star, for capitals
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = "#f6edd0";
  ctx.strokeStyle = "rgba(10,12,16,.85)";
  ctx.lineWidth = 1.2;
  ctx.fill();
  ctx.stroke();
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

// counties show (their lines and their shading) only from this zoom in
const COUNTY_K = 6;
const BLANK: MapPaint = { id: "blank", county: () => "#5e86ae", country: () => "#3c424b" };

export class ProvinceMap {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;

  counties: County[] = [];
  countries: Country[] = [];
  private byPickId = new Map<number, Province>();
  foreign: Foreign[] = [];
  // lakes painted over the land: the 1938 shapes and provinces abroad run straight across them
  private lakes: { path: Path2D; box: Box }[] = [];
  private flatFill: { color: string; path: Path2D }[] = [];
  private flatColors: string[] = [];
  // capitals and big cities abroad (world-cities.json), and the names of provinces abroad we hold
  worldCities: Array<{ name: string; lon: number; lat: number; pop: number; owner: string; capital: number }> = [];
  heldLabels: Array<{ name: string; lon: number; lat: number }> = [];
  private waves: CanvasPattern | null = null;
  private usShape: Path2D | null = null;
  private shelfTiles: BakedTiles | null = null;
  private glowTiles: BakedTiles | null = null;
  private terrain: Terrain | null = null;
  private overlay = document.createElement("canvas").getContext("2d")!;
  // mexico and canada as one shape each, built from their provinces so the border meets the counties
  private borderShape = new Map<string, Path2D>();
  // the 1938 shape of the us itself: the counties draw it, so its rough outline is never shown
  private homeRegion: Country | null = null;
  private covered(c: Country) {
    return c === this.homeRegion || this.borderShape.has(c.owner);
  }
  private foreignOffset = 0;
  private boxes = new Map<number, Box>(); // world-space bounds per province, to skip what's off screen
  private view: Box = [0, 0, 0, 0];
  private arcs: LonLat[][] = [];
  private countyArcs: number[][] = []; // arc indexes per county
  private outlines = new Map<number, Path2D>();
  private arcUsers: number[][] = [];
  private meshCounty = new Path2D();
  private meshState = new Path2D();
  private meshNation = new Path2D();
  private graticule = new Path2D();
  private paper: CanvasPattern | null = null;
  private countryLabels: CountryLabel[] = [];
  private stateLabels: Array<{ id: string; xy: XY; room: number; size: number }> = [];
  private ready = false;
  private pickSeed = 1;

  // what to draw
  private paint: MapPaint = BLANK;
  private countyFill: string[] = [];
  private countryFill: string[] = [];
  private stateOf: (state: string) => string = (s) => s;
  private stateName: (state: string) => string | null = (s) => s;
  cities: MapCity[] = [];
  private markerList: MapMarker[] = [];
  get markers(): MapMarker[] { return this.markerList; }
  // new markers start (or stop) the fx canvas's animation
  set markers(list: MapMarker[]) { this.markerList = list; this.drawFx(); }
  layers: MapLayer[] = [];
  showIds = false;
  highlightState: string | null = null;
  highlightCounty: number | null = null; // a province picked when zoomed in

  // camera
  cam = { x: 0, y: 0, k: 1 };
  private dpr = 1;
  vw = 0;
  vh = 0;
  private ox = 0;
  private screenBoxes: number[][] = [];
  private frameQueued = false;
  private fade: { img: HTMLCanvasElement; start: number } | null = null;
  private animating = 0;
  private fx: HTMLCanvasElement;
  private fxCtx: CanvasRenderingContext2D;
  private fxFrame = 0;
  private markersHidden = false;
  private lastMove = 0;

  // callbacks
  onClick: (hit: MapHit | null, x: number, y: number) => void = () => {};
  onRightClick: (hit: MapHit | null, x: number, y: number) => void = () => {};
  onHover: (hit: MapHit | null, x: number, y: number, html: string | null) => void = () => {};
  onAfterDraw: () => void = () => {};
  onZoom: (k: number) => void = () => {};

  private observer: ResizeObserver;
  private cleanup: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    // a see-through canvas on top for what moves all the time (pulsing event markers), so the map
    // itself isn't redrawn 25 times a second just for them
    this.fx = document.createElement("canvas");
    this.fx.setAttribute("aria-hidden", "true");
    this.fx.style.cssText = "position:fixed;pointer-events:none;z-index:1";
    canvas.after(this.fx);
    this.fxCtx = this.fx.getContext("2d")!;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.bindInput();
  }

  destroy() {
    this.observer.disconnect();
    for (const f of this.cleanup) f();
    cancelAnimationFrame(this.fxFrame);
    this.fx.remove();
    this.ready = false;
  }

  // ---------- loading ----------
  load(file: ProvinceFile, regions: RegionData[], states: StateShape[], countryName: (owner: string) => string) {
    const [sx, sy] = file.transform.scale, [tx, ty] = file.transform.translate;
    this.arcs = file.arcs.map((arc) => {
      let x = 0, y = 0;
      return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty] as LonLat; });
    });
    this.arcUsers = this.arcs.map(() => []);
    let pickId = 1;

    // world regions first, so counties draw on top of the us region
    regions.forEach((r, index) => {
      const rings = r.polygons.map((flat) => { const out: LonLat[] = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; });
      if (!rings.length) return;
      const box = emptyBox();
      const path = ringsPath(rings, box);
      this.boxes.set(pickId, box);
      const big = biggestRing(rings);
      const [lon, lat] = meanLL(big);
      const country: Country = { kind: "country", index, id: r.id, name: r.name, owner: r.owner, lon, lat, pickId, path, area: rings.reduce((t, ring) => t + ringAreaPx(ring), 0) };
      this.countries.push(country);
      if (r.owner === "USA" && (!this.homeRegion || country.area > this.homeRegion.area)) this.homeRegion = country;
      this.byPickId.set(pickId++, country);
    });

    file.counties.forEach((c, index) => {
      const polys = (c.type === "Polygon" ? [c.arcs] : c.arcs) as number[][][];
      const path = new Path2D();
      const box = emptyBox();
      this.boxes.set(pickId, box);
      const used: number[] = [];
      for (const poly of polys) for (const ring of poly) {
        const pts = this.ring(ring);
        pts.forEach((pt, i) => { const [x, y] = project(pt); grow(box, x, y); if (i) path.lineTo(x, y); else path.moveTo(x, y); });
        path.closePath();
        for (const a of ring) { const k = a < 0 ? ~a : a; used.push(k); this.arcUsers[k].push(index); }
      }
      this.countyArcs.push(used);
      const county: County = { kind: "county", index, id: c.id, name: c.name, state: c.state, lon: c.center[0], lat: c.center[1], elev: c.elev, pickId, path };
      this.counties.push(county);
      this.byPickId.set(pickId++, county);
    });

    this.meshNation = this.mesh((users) => users.length === 1);
    this.rebuildStateMesh();
    this.graticule = gratPath();

    // state labels sit at the deepest spot inside each state's biggest piece
    for (const s of states) {
      const rings = s.polygons.map((flat) => { const out: LonLat[] = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; });
      if (!rings.length) continue;
      const ring = biggestRing(rings).map(project);
      const spot = spotIn(ring);
      const size = Math.sqrt(rings.reduce((t, r) => t + ringAreaPx(r), 0));
      this.stateLabels.push({ id: s.id, xy: [spot.x, spot.y], room: spot.d, size });
    }
    this.stateLabels.sort((a, b) => b.size - a.size);

    this.countryLabels = buildCountryLabels(regions, countryName);
    this.pickSeed = pickId;
    this.buildPaper();
    this.ready = true;
    this.resize();
    this.flyTo(-94, 38.5, 2.45);
  }

  private ring(ids: number[]): LonLat[] {
    const pts: LonLat[] = [];
    for (const i of ids) {
      const a = i >= 0 ? this.arcs[i] : this.arcs[~i].slice().reverse();
      for (let j = pts.length ? 1 : 0; j < a.length; j++) pts.push(a[j]);
    }
    return pts;
  }

  // arcs whose users pass the filter, as one path (like topojson.mesh)
  // the outer border of a province only: a province is several old counties, and the lines between
  // them are used twice by the same province
  outlineOf(index: number): Path2D | null {
    const have = this.outlines.get(index);
    if (have) return have;
    const arcs = this.countyArcs[index];
    if (!arcs) return null;
    const p = new Path2D();
    for (const k of new Set(arcs)) {
      if (this.arcUsers[k].filter((u) => u === index).length > 1) continue;
      this.arcs[k].forEach((pt, i) => { const [x, y] = project(pt); if (i) p.lineTo(x, y); else p.moveTo(x, y); });
    }
    this.outlines.set(index, p);
    return p;
  }
  private mesh(filter: (users: number[]) => boolean): Path2D {
    const p = new Path2D();
    this.arcUsers.forEach((users, k) => {
      if (!users.length || !filter(users)) return;
      this.arcs[k].forEach((pt, i) => { const [x, y] = project(pt); if (i) p.lineTo(x, y); else p.moveTo(x, y); });
    });
    return p;
  }

  // states can merge and split, so the state lines are rebuilt from who owns each county
  private rebuildStateMesh() {
    this.stateOutlineFor = null;
    const owner = (i: number) => this.stateOf(this.counties[i].state);
    this.meshState = this.mesh((u) => u.length === 2 && owner(u[0]) !== owner(u[1]));
    this.meshCounty = this.mesh((u) => u.length === 2 && u[0] !== u[1] && owner(u[0]) === owner(u[1]));
  }

  // the provinces abroad come in a second file, after the base map is up
  loadLakes(file: { lakes: { polygons: number[][] }[] }) {
    if (this.lakes.length) return;
    for (const l of file.lakes) {
      const box = emptyBox();
      const rings = l.polygons.map((flat) => { const out: LonLat[] = []; for (let j = 0; j < flat.length; j += 2) out.push([flat[j], flat[j + 1]]); return out; });
      this.lakes.push({ path: ringsPath(rings, box), box });
    }
    this.schedule(true);
  }
  private fillCounties(g: CanvasRenderingContext2D, k: number, seen: (pickId: number) => boolean) {
    if (k < COUNTY_K && this.flatFill.length) for (const f of this.flatFill) { g.fillStyle = f.color; g.fill(f.path); }
    else this.counties.forEach((c, i) => { if (seen(c.pickId)) { g.fillStyle = this.countyFill[i] ?? "#5e86ae"; g.fill(c.path); } });
  }
  // the land as one path: counties (so the great lakes stay water), mexico and canada from their
  // provinces, and every other country
  private terrainMask() {
    const mask = new Path2D();
    for (const c of this.counties) mask.addPath(c.path);
    for (const shape of this.borderShape.values()) mask.addPath(shape);
    for (const c of this.countries) if (!this.covered(c)) mask.addPath(c.path);
    return mask;
  }
  private drawTerrainUnder(ctx: CanvasRenderingContext2D, k: number, seen: (pickId: number) => boolean) {
    if (!this.counties.length) return;
    if (!this.terrain) this.terrain = new Terrain(this.terrainMask(), () => this.schedule());
    this.terrain.draw(ctx, k, this.dpr, this.view); // the workers redraw the map when tiles come back
    // the colors over the land go through a layer of their own, so overlapping edges don't double up
    const o = this.overlay;
    // half resolution: the colors are see-through washes and the borders are drawn sharp on top later
    const half = 0.5, w = Math.ceil(this.canvas.width * half), h = Math.ceil(this.canvas.height * half);
    if (o.canvas.width !== w || o.canvas.height !== h) { o.canvas.width = w; o.canvas.height = h; }
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.clearRect(0, 0, w, h);
    o.setTransform(new DOMMatrix().scale(half).multiply(ctx.getTransform()));
    this.countries.forEach((c, i) => { if (!this.covered(c) && seen(c.pickId)) { o.fillStyle = this.countryFill[i] ?? "#3c424b"; o.fill(c.path); } });
    const ownerFill = new Map<string, string>();
    this.countries.forEach((c, i) => { if (this.borderShape.has(c.owner) && !ownerFill.has(c.owner)) ownerFill.set(c.owner, this.countryFill[i] ?? "#3c424b"); });
    for (const [owner, shape] of this.borderShape) { o.fillStyle = o.strokeStyle = ownerFill.get(owner) ?? "#3c424b"; o.lineWidth = 1.5 / k; o.fill(shape); o.stroke(shape); }
    this.fillCounties(o, k, seen);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = politicalAlpha(k);
    ctx.drawImage(o.canvas, 0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
  }
  // a light glow just inside every country's edge, like hoi. baked into world tiles: the shapes never change
  private drawGlow(ctx: CanvasRenderingContext2D, k: number) {
    if (!this.glowTiles) this.glowTiles = new BakedTiles((g, box, s) => this.paintGlow(g, box, s), this.worldBounds());
    this.bake(this.glowTiles, ctx, k);
  }
  private paintGlow(g: CanvasRenderingContext2D, box: Box, s: number) {
    const wide = Math.min(1.6, 14 / s), thin = Math.min(0.5, 3.5 / s);
    const near = (b: Box | undefined, pad: number) => !b || (b[2] >= box[0] - pad && b[0] <= box[2] + pad && b[3] >= box[1] - pad && b[1] <= box[3] + pad);
    g.lineJoin = "round";
    for (const c of this.countries) {
      if (this.covered(c) || !near(this.boxes.get(c.pickId), wide)) continue;
      g.save();
      g.clip(c.path);
      g.strokeStyle = "rgba(236,240,244,.2)";
      g.lineWidth = wide * 2;
      g.stroke(c.path);
      g.strokeStyle = "rgba(240,244,246,.32)";
      g.lineWidth = thin * 2;
      g.stroke(c.path);
      g.restore();
    }
    // the us, mexico and canada are made of many provinces: a soft shadow cast inward from outside
    // the whole shape, so the lines between provinces don't glow
    if (!this.usShape) { this.usShape = new Path2D(); for (const c of this.counties) this.usShape.addPath(c.path); }
    for (const shape of [this.usShape, ...this.borderShape.values()]) {
      const outside = new Path2D();
      outside.rect(box[0] - 50, box[1] - 50, box[2] - box[0] + 100, box[3] - box[1] + 100);
      outside.addPath(shape);
      g.save();
      g.clip(shape);
      g.shadowColor = "rgba(236,240,244,.55)";
      g.shadowBlur = wide * s * 1.2;
      g.fillStyle = "#000";
      g.fill(outside, "evenodd");
      g.restore();
    }
  }
  // draw a baked layer; new tiles are only made once the camera has stopped, one per frame
  private bake(tiles: BakedTiles, ctx: CanvasRenderingContext2D, k: number) {
    const busy = performance.now() - this.lastMove < 180;
    if (!tiles.draw(ctx, k, this.dpr, this.view, busy ? 0 : 1)) this.keepAnimating(busy ? 200 : 16);
  }
  private worldBounds(): Box {
    const [, top] = project([0, 85]), [, bottom] = project([0, -62]);
    return [WORLD_LEFT - 60, top, WORLD_LEFT + WORLD_W + 60, bottom];
  }
  // the sea: soft swells in world space, then shallow water glowing out from every coast (baked)
  private drawWater(ctx: CanvasRenderingContext2D, k: number) {
    if (!this.waves) this.waves = this.buildWaves(ctx);
    if (this.waves) {
      const v = this.view;
      ctx.save();
      ctx.fillStyle = this.waves;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(v[0], v[1], v[2] - v[0], v[3] - v[1]);
      ctx.restore();
    }
    if (!this.shelfTiles) this.shelfTiles = new BakedTiles((g, box, s) => this.paintShelf(g, box, s), this.worldBounds());
    this.bake(this.shelfTiles, ctx, k);
  }
  private paintShelf(g: CanvasRenderingContext2D, box: Box, s: number) {
    const near = (b: Box | undefined) => !b || (b[2] >= box[0] - 9 && b[0] <= box[2] + 9 && b[3] >= box[1] - 9 && b[1] <= box[3] + 9);
    this.shelf(g, s, (q) => {
      for (const c of this.countries) if (!this.covered(c) && near(this.boxes.get(c.pickId))) q.stroke(c.path);
      for (const shape of this.borderShape.values()) q.stroke(shape);
      q.stroke(this.meshNation);
    });
  }
  // stacked wide strokes in a light sea green: the land covers the inner half, the outer half is the shelf.
  // widths are map units, capped to a number of pixels at scale s (pixels per map unit)
  private shelf(ctx: CanvasRenderingContext2D, s: number, stroke: (g: CanvasRenderingContext2D) => void) {
    const bands: Array<[number, number, string]> = [[8, 80, "rgba(80,132,152,.05)"], [5.5, 56, "rgba(86,140,158,.06)"], [3.6, 38, "rgba(92,148,164,.07)"], [2.2, 24, "rgba(100,156,170,.08)"], [1.2, 13, "rgba(114,168,180,.09)"], [0.5, 6, "rgba(146,194,202,.13)"]];
    ctx.save();
    ctx.lineJoin = "round";
    for (const [units, px, color] of bands) {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.min(units, px / s);
      stroke(ctx);
    }
    ctx.restore();
  }
  private buildWaves(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    const n = 256, t = document.createElement("canvas");
    t.width = t.height = n;
    const g = t.getContext("2d")!, img = g.createImageData(n, n);
    // value noise that wraps every `per` cells, so the pattern tiles without seams
    const wrapNoise = (x: number, y: number, per: number, seed: number) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const h = (a: number, b: number) => hash(((a % per) + per) % per, ((b % per) + per) % per, seed);
      const c00 = h(ix, iy), c10 = h(ix + 1, iy), c01 = h(ix, iy + 1), c11 = h(ix + 1, iy + 1);
      return c00 + (c10 - c00) * u + (c01 - c00) * v + (c00 - c10 - c01 + c11) * u * v;
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      // long swells across, broken up by noise
      const u = i / n, w = j / n;
      const warp = wrapNoise(u * 4, w * 4, 4, 71);
      const swell = Math.sin((u * 6 + w * 2 + warp * 2.5) * Math.PI * 2) * 0.5 + 0.5;
      const rough = wrapNoise(u * 8, w * 8, 8, 73) * 0.6 + wrapNoise(u * 16, w * 16, 16, 74) * 0.4;
      const v = (rough - 0.5) * 0.7 + (swell - 0.5) * 0.25;
      const p = (j * n + i) * 4;
      if (v > 0) { img.data[p] = 120; img.data[p + 1] = 170; img.data[p + 2] = 190; img.data[p + 3] = Math.min(255, v * 90); }
      else { img.data[p] = 4; img.data[p + 1] = 10; img.data[p + 2] = 18; img.data[p + 3] = Math.min(255, -v * 120); }
    }
    g.putImageData(img, 0, 0);
    const pattern = ctx.createPattern(t, "repeat");
    // 256 pixels of pattern over 40 map units, so the swells stay put as you pan and zoom
    pattern?.setTransform(new DOMMatrix().scale(40 / n));
    return pattern;
  }
  private lakeSeen(b: Box, v: Box) {
    return b[2] >= v[0] && b[0] <= v[2] && b[3] >= v[1] && b[1] <= v[3];
  }
  loadForeign(file: ForeignFile) {
    if (this.foreign.length) return;
    this.foreignOffset = file.offset;
    let pickId = this.pickSeed;
    file.provinces.forEach((p, i) => {
      const box = emptyBox();
      const rings = p.polygons.map((flat) => { const out: LonLat[] = []; for (let j = 0; j < flat.length; j += 2) out.push([flat[j], flat[j + 1]]); return out; });
      const path = ringsPath(rings, box);
      this.boxes.set(pickId, box);
      const f: Foreign = { kind: "foreign", index: file.offset + i, name: p.name, pickId, path };
      this.foreign.push(f);
      this.byPickId.set(pickId++, f);
      if (p.owner && file.border?.includes(p.owner)) {
        let shape = this.borderShape.get(p.owner);
        if (!shape) this.borderShape.set(p.owner, (shape = new Path2D()));
        shape.addPath(path);
      }
    });
    this.terrain?.dispose();
    this.terrain = null; // mexico and canada changed shape: cut the land again, redo the coasts and glow
    this.shelfTiles = null;
    this.glowTiles = null;
    this.schedule(true);
  }

  // the shape of a war-graph province (a county or a province abroad)
  pathOf(index: number): Path2D | null {
    if (index < this.counties.length) return this.counties[index]?.path ?? null;
    return this.foreign[index - this.foreignOffset]?.path ?? null;
  }
  // world-space bounds of a war-graph province
  boxOf(index: number): [number, number, number, number] | null {
    const p = index < this.counties.length ? this.counties[index] : this.foreign[index - this.foreignOffset];
    return (p && this.boxes.get(p.pickId)) ?? null;
  }
  // is this world box on screen in the current copy
  inView(b: [number, number, number, number]): boolean {
    const v = this.view;
    return b[2] >= v[0] && b[0] <= v[2] && b[3] >= v[1] && b[1] <= v[3];
  }

  // ---------- inputs from the shell ----------
  setStates(resolve: (state: string) => string, name: (state: string) => string | null) {
    const changed = this.counties.some((c) => resolve(c.state) !== this.stateOf(c.state));
    this.stateOf = resolve;
    this.stateName = name;
    if (changed && this.ready) { this.rebuildStateMesh(); this.schedule(); }
  }

  setPaint(paint: MapPaint, fade = false) {
    const modeChanged = paint.id !== this.paint.id;
    if (fade && modeChanged && this.ready && this.canvas.width) {
      const snap = document.createElement("canvas");
      snap.width = this.canvas.width;
      snap.height = this.canvas.height;
      snap.getContext("2d")!.drawImage(this.canvas, 0, 0);
      this.fade = { img: snap, start: performance.now() };
    }
    const countyFill = this.counties.map((c) => paint.county(c));
    const countryFill = this.countries.map((c) => paint.country(c));
    const flat = paint.countyFlat ? this.counties.map((c) => paint.countyFlat!(c)) : [];
    const iconsSame = !paint.icons?.length && !this.paint.icons?.length;
    // the sim recolors the map a few times a second while it runs; most of the time nothing changed
    const same = !modeChanged && iconsSame && !!paint.terrain === !!this.paint.terrain && sameList(countyFill, this.countyFill) && sameList(countryFill, this.countryFill) && sameList(flat, this.flatColors);
    this.paint = paint;
    if (same) return;
    this.countyFill = countyFill;
    this.countryFill = countryFill;
    if (!sameList(flat, this.flatColors)) {
      this.flatColors = flat;
      // one path per color: adjacent counties fill as one shape, so no hairline seams between them
      const groups = new Map<string, Path2D>();
      flat.forEach((color, i) => {
        let g = groups.get(color);
        if (!g) groups.set(color, (g = new Path2D()));
        g.addPath(this.counties[i].path);
      });
      this.flatFill = [...groups].map(([color, path]) => ({ color, path }));
    }
    if (modeChanged && paint.world && this.cam.k > 2) this.flyTo(-45, 35, 1.05);
    this.schedule();
  }

  // ---------- camera ----------
  private resize() {
    // retina screens draw at 1.5x, not 2x: almost as sharp, and nearly half the pixels to fill every frame
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.vw = this.canvas.clientWidth;
    this.vh = this.canvas.clientHeight;
    this.canvas.width = Math.max(1, this.vw * this.dpr);
    this.canvas.height = Math.max(1, this.vh * this.dpr);
    const box = this.canvas.getBoundingClientRect();
    Object.assign(this.fx.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${this.vw}px`, height: `${this.vh}px` });
    this.fx.width = this.canvas.width;
    this.fx.height = this.canvas.height;
    this.schedule(true);
  }

  flyTo(lon: number, lat: number, k: number) {
    const [x, y] = project([lon, lat]);
    this.cam.k = k * Math.min(this.vw / 1400, this.vh / 800) * 1.4 || k;
    this.cam.x = this.vw / 2 - x * this.cam.k;
    this.cam.y = this.vh / 2 - y * this.cam.k;
    this.schedule(true);
  }
  // fly to a world point at an absolute zoom, with the point at yShare of the screen height
  flyToWorld([wx, wy]: XY, k: number, yShare = 0.5) {
    this.cam.k = k;
    this.cam.x = this.vw / 2 - wx * k;
    this.cam.y = this.vh * yShare - wy * k;
    this.schedule(true);
  }
  home() {
    this.flyTo(-94, 38.5, 2.45);
  }
  toWorld(sx: number, sy: number): XY {
    return [(sx - this.cam.x) / this.cam.k, (sy - this.cam.y) / this.cam.k];
  }
  // where a lon/lat shows on screen, picking the world copy nearest the middle
  screenOf(ll: LonLat): XY {
    return this.nearestScreen(project(ll));
  }
  nearestScreen([wx, wy]: XY): XY {
    const lap = WORLD_W * this.cam.k;
    let x = wx * this.cam.k + this.cam.x;
    while (x < this.vw / 2 - lap / 2) x += lap;
    while (x > this.vw / 2 + lap / 2) x -= lap;
    return [x, wy * this.cam.k + this.cam.y];
  }
  zoomAt(sx: number, sy: number, f: number) {
    const k = Math.max(0.5, Math.min(1400, this.cam.k * f));
    const [wx, wy] = this.toWorld(sx, sy);
    this.cam.k = k;
    this.cam.x = sx - wx * k;
    this.cam.y = sy - wy * k;
    this.schedule(true);
  }
  zoomBy(f: number) {
    this.zoomAt(this.vw / 2, this.vh / 2, f);
  }
  // the - and = keys zoom toward the cursor when it's over the map, else the middle of the screen
  zoomAtCursor(f: number) {
    if (this.pointer) this.zoomAt(this.pointer[0], this.pointer[1], f);
    else this.zoomBy(f);
  }
  private pointer: XY | null = null;
  // zoom relative to the starting view (1 = the opening view of the us)
  get relZoom() {
    return this.cam.k / (Math.min(this.vw / 1400, this.vh / 800) * 1.4 || 1);
  }

  private wrapCam() {
    const lap = WORLD_W * this.cam.k;
    while (this.cam.x > 0) this.cam.x -= lap;
    while (this.cam.x < -lap) this.cam.x += lap;
    const top = project([0, 84])[1] * this.cam.k, bottom = project([0, -62])[1] * this.cam.k;
    if (bottom - top < this.vh - 48) this.cam.y = (this.vh + 48) / 2 - (top + bottom) / 2;
    else this.cam.y = Math.min(48 - top, Math.max(this.vh - bottom, this.cam.y));
  }
  private worldCopies(): number[] {
    const lap = WORLD_W * this.cam.k, left = WORLD_LEFT * this.cam.k + this.cam.x, list: number[] = [];
    for (let n = Math.floor(-left / lap) - 1; left + n * lap < this.vw; n++) if (left + (n + 1) * lap > 0) list.push(n);
    return list;
  }

  // ---------- drawing ----------
  // moved = the camera moved (pan or zoom): baked tiles wait until it settles
  schedule(moved = false) {
    if (moved) this.lastMove = performance.now();
    if (!this.frameQueued) {
      this.frameQueued = true;
      requestAnimationFrame(() => this.draw());
    }
  }
  // keep redrawing (pulsing markers, animated perimeters)
  // redraw again soon (pulsing markers, smoke): ms is how soon; the soonest request wins
  keepAnimating(ms = 40) {
    this.animating = this.animating ? Math.min(this.animating, ms) : ms;
  }

  private draw() {
    this.frameQueued = false;
    if (!this.ready || !this.vw) return;
    this.animating = 0;
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sea = ctx.createLinearGradient(0, 0, 0, this.vh);
    sea.addColorStop(0, "#1c3042");
    sea.addColorStop(1, "#13202c");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, this.vw, this.vh);

    this.wrapCam();
    const k = this.cam.k;
    const copies = this.worldCopies();
    const world = (n: number) => {
      this.ox = n * WORLD_W * k;
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (this.cam.x + this.ox), dpr * this.cam.y);
      this.view = [(-this.cam.x - this.ox) / k, -this.cam.y / k, (this.vw - this.cam.x - this.ox) / k, (this.vh - this.cam.y) / k];
    };
    const seen = (pickId: number) => {
      const b = this.boxes.get(pickId), v = this.view;
      return !b || (b[2] >= v[0] && b[0] <= v[2] && b[3] >= v[1] && b[1] <= v[3]);
    };
    for (const n of copies) {
      world(n);
      ctx.strokeStyle = "rgba(160,190,210,.06)";
      ctx.lineWidth = 1 / k;
      ctx.stroke(this.graticule);
      if (!this.showIds) this.drawWater(ctx, k);
      if (this.showIds) {
        for (const p of this.byPickId.values()) { ctx.fillStyle = `hsl(${(p.pickId * 137.5) % 360},70%,${45 + (p.pickId % 3) * 8}%)`; ctx.fill(p.path); }
      } else {
        const ownerFill = new Map<string, string>();
        this.countries.forEach((c, i) => {
          if (c === this.homeRegion) return;
          if (this.borderShape.has(c.owner)) { if (!ownerFill.has(c.owner)) ownerFill.set(c.owner, this.countryFill[i] ?? "#3c424b"); return; }
          if (seen(c.pickId)) { ctx.fillStyle = this.countryFill[i] ?? "#3c424b"; ctx.fill(c.path); }
        });
        for (const [owner, shape] of this.borderShape) {
          // a stroke in the same color closes the hairline gaps the simplified provinces leave between them
          ctx.fillStyle = ctx.strokeStyle = ownerFill.get(owner) ?? "#3c424b";
          ctx.lineWidth = 1.5 / k;
          ctx.fill(shape);
          ctx.stroke(shape);
        }
        this.fillCounties(ctx, k, seen);
        // political and states modes: painted land under the world, the colors go on see-through
        if (this.paint.terrain) this.drawTerrainUnder(ctx, k, seen);
        this.drawGlow(ctx, k);
      }
      if (this.lakes.length) {
        for (const l of this.lakes) {
          if (!this.lakeSeen(l.box, this.view)) continue;
          ctx.fillStyle = "#1a2d3e";
          ctx.fill(l.path, "evenodd");
          // shallow water along the shore, inside the lake only
          ctx.save();
          ctx.clip(l.path, "evenodd");
          if (this.waves) { ctx.fillStyle = this.waves; ctx.globalAlpha = 0.5; ctx.fill(l.path, "evenodd"); ctx.globalAlpha = 1; }
          this.shelf(ctx, k, (g) => g.stroke(l.path));
          ctx.restore();
          ctx.strokeStyle = "rgba(220,232,236,.35)";
          ctx.lineWidth = 0.8 / k;
          ctx.stroke(l.path);
        }
      }
    }
    if (!this.showIds && this.paper) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = this.paper;
      ctx.fillRect(0, 0, this.vw, this.vh);
      ctx.restore();
    }
    const suppress = this.layers.some((l) => l.suppressLabels?.(this));
    for (const n of copies) {
      if (this.showIds) break;
      world(n);
      if (k > COUNTY_K) {
        ctx.strokeStyle = `rgba(15,18,22,${Math.min(0.35, (k - COUNTY_K) * 0.08)})`;
        ctx.lineWidth = 0.5 / k;
        ctx.stroke(this.meshCounty);
      }
      if (k > 2.2 && !this.paint.world) {
        ctx.strokeStyle = `rgba(15,18,22,${Math.min(0.35, (k - 2.2) * 0.12)})`;
        ctx.lineWidth = 0.5 / k;
        for (const f of this.foreign) if (seen(f.pickId)) ctx.stroke(f.path);
      }
      ctx.strokeStyle = "rgba(15,18,22,.55)";
      ctx.lineWidth = 0.9 / k;
      for (const c of this.countries) if (seen(c.pickId) && !this.covered(c)) ctx.stroke(c.path);
      // only the outline of each merged shape: stroke it twice as wide, clipped to the outside
      for (const shape of this.borderShape.values()) {
        const outside = new Path2D();
        outside.rect(-WORLD_W * 3, -1e5, WORLD_W * 7, 2e5);
        outside.addPath(shape);
        ctx.save();
        ctx.clip(outside, "evenodd");
        ctx.lineWidth *= 2;
        ctx.stroke(shape);
        ctx.restore();
      }
      ctx.strokeStyle = "rgba(15,18,22,.6)";
      ctx.lineWidth = Math.max(0.6, Math.min(1.6, k / 3)) / k;
      ctx.stroke(this.meshState);
      ctx.strokeStyle = "rgba(10,12,16,.35)";
      ctx.lineWidth = 5 / k;
      ctx.stroke(this.meshNation);
      ctx.strokeStyle = "rgba(230,225,205,.55)";
      ctx.lineWidth = 1.2 / k;
      ctx.stroke(this.meshNation);
      if (this.highlightState || this.highlightCounty !== null) this.drawHighlight();
      if (this.paint.icons) this.drawIcons(this.paint.icons, k);
      if (!suppress) this.drawCountryLabels(k);
      for (const l of this.layers) l.drawWorld?.(this, ctx, k);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.showIds && !suppress) {
      this.screenBoxes = [];
      for (const n of copies) { this.ox = n * WORLD_W * k; this.drawScreenLabels(k); }
    }
    this.ox = 0;
    this.markersHidden = suppress;
    this.drawFx();
    const v = ctx.createRadialGradient(this.vw / 2, this.vh / 2, Math.min(this.vw, this.vh) * 0.35, this.vw / 2, this.vh / 2, Math.max(this.vw, this.vh) * 0.75);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,.45)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, this.vw, this.vh);
    if (this.fade) {
      const t = (performance.now() - this.fade.start) / 220;
      if (t < 1) { ctx.globalAlpha = 1 - t; ctx.drawImage(this.fade.img, 0, 0, this.vw, this.vh); ctx.globalAlpha = 1; this.keepAnimating(); }
      else this.fade = null;
    }
    this.onAfterDraw();
    this.onZoom(this.cam.k);
    // pulsing markers and perimeters keep the map moving, at a gentler rate than full speed
    if (this.animating) window.setTimeout(() => this.schedule(), this.animating);
  }

  // the picked state or province: its border drawn bright, a faint wash inside
  private drawHighlight() {
    const { ctx } = this, k = this.cam.k;
    ctx.save();
    ctx.lineJoin = "round";
    if (this.highlightCounty !== null) {
      const c = this.counties[this.highlightCounty], o = c ? this.outlineOf(c.index) : null;
      if (c && o) {
        ctx.fillStyle = "rgba(214,173,85,.14)"; ctx.fill(c.path);
        ctx.strokeStyle = "rgba(10,12,16,.6)"; ctx.lineWidth = 5 / k; ctx.stroke(o);
        ctx.strokeStyle = "#f0c45a"; ctx.lineWidth = 2.2 / k; ctx.stroke(o);
      }
    } else if (this.highlightState) {
      const id = this.highlightState;
      if (this.stateOutlineFor !== id) {
        // the state's outline: arcs with one side in the state and the other outside it
        const inState = (u: number) => this.stateOf(this.counties[u]?.state ?? "") === id;
        this.stateOutline = this.mesh((u) => (u.length === 1 ? inState(u[0]) : inState(u[0]) !== inState(u[1])));
        this.stateOutlineFor = id;
      }
      ctx.fillStyle = "rgba(214,173,85,.1)";
      for (const c of this.counties) if (this.stateOf(c.state) === id) ctx.fill(c.path);
      ctx.strokeStyle = "rgba(10,12,16,.6)"; ctx.lineWidth = 5 / k; ctx.stroke(this.stateOutline);
      ctx.strokeStyle = "#f0c45a"; ctx.lineWidth = 2.4 / k; ctx.stroke(this.stateOutline);
    }
    ctx.restore();
  }
  private stateOutline = new Path2D();
  private stateOutlineFor: string | null = null;
  // province lines show from this zoom: clicks pick a province instead of its state
  provincesShown() {
    return this.cam.k >= COUNTY_K && !this.paint.world;
  }

  private drawCountryLabels(k: number) {
    const { ctx, dpr } = this;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const l of this.countryLabels) {
      const screen = l.size * k;
      const fadeOut = l.home ? clamp01((4.9 - k) / 0.9) : clamp01((150 - screen) / 40);
      const alpha = clamp01((screen - 9) / 6) * fadeOut;
      if (alpha <= 0.02) continue;
      if (this.paint.world && l.home) continue;
      const v = this.view;
      if (l.box[2] < v[0] || l.box[0] > v[2] || l.box[3] < v[1] || l.box[1] > v[3]) continue;
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${l.size}px "Archivo", "Arial Black", sans-serif`;
      ctx.lineWidth = Math.max(1.2 / k, l.size * 0.045);
      ctx.strokeStyle = "rgba(214,222,232,.7)";
      ctx.fillStyle = "rgba(22,26,34,.62)";
      for (const c of l.chars) {
        const cos = Math.cos(c.rot), sin = Math.sin(c.rot);
        ctx.setTransform(dpr * k * cos, dpr * k * sin, -dpr * k * sin, dpr * k * cos, dpr * (c.x * k + this.cam.x + this.ox), dpr * (c.y * k + this.cam.y));
        ctx.strokeText(c.ch, 0, 0);
        ctx.fillText(c.ch, 0, 0);
      }
    }
    ctx.restore();
  }

  private sx = (p: XY) => p[0] * this.cam.k + this.cam.x + this.ox;
  private sy = (p: XY) => p[1] * this.cam.k + this.cam.y;
  private free(x: number, y: number, w: number, h: number) {
    if (this.screenBoxes.some((b) => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1])) return false;
    this.screenBoxes.push([x, y, w, h]);
    return true;
  }
  private citiesVisible() {
    return (this.cam.k > 5.5 || !!this.paint.showCities) && !this.paint.world;
  }

  private drawScreenLabels(k: number) {
    const { ctx } = this;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (k > 4.6 && k < 14 && !this.paint.world) {
      ctx.globalAlpha = clamp01((k - 4.6) / 1.2) * clamp01((14 - k) / 3);
      ctx.lineJoin = "round";
      for (const s of this.stateLabels) {
        const name = this.stateName(s.id);
        if (!name) continue;
        const x = this.sx(s.xy), y = this.sy(s.xy);
        if (x < -50 || y < -20 || x > this.vw + 50 || y > this.vh + 20) continue;
        const room = s.room * k;
        if (room < 7) continue;
        const text = name.toUpperCase();
        let size = Math.round(Math.max(10, Math.min(15, room * 0.5))), placed = false;
        for (; size >= 9 && !placed; size -= 2) {
          ctx.font = `600 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
          ctx.letterSpacing = size > 11 ? "0.06em" : "0.02em";
          const w = ctx.measureText(text).width;
          placed = w <= room * 5 && this.free(x - w / 2 - 2, y - size / 2, w + 4, size);
        }
        if (!placed) continue;
        ctx.strokeStyle = "rgba(16,19,24,.55)";
        ctx.lineWidth = 3;
        ctx.strokeText(text, x, y);
        ctx.fillStyle = "rgba(244,240,228,.9)";
        ctx.fillText(text, x, y);
      }
      ctx.letterSpacing = "0px";
      ctx.globalAlpha = 1;
    }
    if (k > 4.6 && !this.paint.world) this.drawWorldCities(k);
    if (this.citiesVisible()) {
      const citiesMode = !!this.paint.showCities;
      for (const c of this.cities) {
        const xy = project([c.lon, c.lat]);
        const x = this.sx(xy), y = this.sy(xy);
        if (x < -40 || y < -20 || x > this.vw + 40 || y > this.vh + 20) continue;
        if (!citiesMode) { ctx.fillStyle = "#f0ece0"; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
        if (k < 8 && c.pop < 0.8 && !citiesMode) continue;
        ctx.font = `500 12px Inter, sans-serif`;
        const w = ctx.measureText(c.name).width + 8;
        if (!this.free(x + 5, y - 16, w, 14)) continue;
        ctx.textAlign = "left";
        ctx.fillStyle = "rgba(10,12,16,.8)";
        ctx.fillText(c.name, x + 7, y - 8);
        ctx.fillStyle = "#f3efe4";
        ctx.fillText(c.name, x + 6, y - 9);
        ctx.textAlign = "center";
      }
    }
  }

  // abroad, at the zoom the state names show: every capital as a star, the big cities as dots (more as
  // you zoom in), and the names of provinces we hold. other countries' provinces stay unnamed
  private drawWorldCities(k: number) {
    const { ctx } = this;
    ctx.globalAlpha = clamp01((k - 4.6) / 1.2);
    for (const l of this.heldLabels) {
      const xy = project([l.lon, l.lat]), x = this.sx(xy), y = this.sy(xy);
      if (x < -60 || y < -20 || x > this.vw + 60 || y > this.vh + 20) continue;
      const text = l.name.toUpperCase();
      ctx.font = `600 12px "Barlow Condensed", "Arial Narrow", sans-serif`;
      const w = ctx.measureText(text).width;
      if (!this.free(x - w / 2 - 2, y - 7, w + 4, 14)) continue;
      ctx.strokeStyle = "rgba(16,19,24,.55)"; ctx.lineWidth = 3; ctx.lineJoin = "round";
      ctx.strokeText(text, x, y);
      ctx.fillStyle = "rgba(244,240,228,.85)";
      ctx.fillText(text, x, y);
    }
    const list = [...this.worldCities].sort((a, b) => b.capital - a.capital || b.pop - a.pop);
    for (const c of list) {
      if (!c.capital && (k < 6 ? c.pop < 3 : k < 9 ? c.pop < 1 : false)) continue;
      const xy = project([c.lon, c.lat]), x = this.sx(xy), y = this.sy(xy);
      if (x < -40 || y < -20 || x > this.vw + 40 || y > this.vh + 20) continue;
      ctx.font = c.capital ? `600 12.5px Inter, sans-serif` : `500 11.5px Inter, sans-serif`;
      const w = ctx.measureText(c.name).width + 10;
      if (!this.free(x - 6, y - 16, w + 8, 18)) continue;
      if (c.capital) star(ctx, x, y, 6.5);
      else { ctx.fillStyle = "#f0ece0"; ctx.strokeStyle = "rgba(10,12,16,.7)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); ctx.stroke(); }
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(10,12,16,.8)";
      ctx.fillText(c.name, x + 9, y - 6);
      ctx.fillStyle = c.capital ? "#fff6dc" : "#efeadc";
      ctx.fillText(c.name, x + 8, y - 7);
      ctx.textAlign = "center";
    }
    ctx.globalAlpha = 1;
  }

  private drawIcons(icons: MapIcon[], k: number) {
    const { ctx } = this;
    for (const icon of icons) {
      if (icon.type === "line") {
        const [x0, y0] = project(icon.from), [x1, y1] = project(icon.to);
        ctx.setLineDash(icon.dash ? [6 / k, 3 / k] : []);
        ctx.strokeStyle = icon.color;
        ctx.lineWidth = icon.width / k;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      const [x, y] = project([icon.lon, icon.lat]);
      if (icon.type === "circle") {
        ctx.beginPath(); ctx.arc(x, y, icon.r / k, 0, 7);
        ctx.fillStyle = icon.fill; ctx.fill();
        ctx.strokeStyle = icon.stroke; ctx.lineWidth = 1.4 / k; ctx.stroke();
      } else if (icon.type === "base") {
        const col = { army: "#d8c27a", air: "#7ab8d8", naval: "#d88a7a" }[icon.base];
        const s = 6 / k;
        ctx.fillStyle = col; ctx.strokeStyle = "rgba(10,12,16,.9)"; ctx.lineWidth = 1.2 / k;
        ctx.beginPath();
        if (icon.base === "army") ctx.rect(x - s, y - s, s * 2, s * 2);
        else if (icon.base === "air") { ctx.moveTo(x, y - s * 1.2); ctx.lineTo(x + s * 1.1, y + s); ctx.lineTo(x - s * 1.1, y + s); ctx.closePath(); }
        else ctx.arc(x, y, s, 0, 7);
        ctx.fill(); ctx.stroke();
        if (k > 5) { ctx.font = `600 ${11 / k}px Inter, sans-serif`; ctx.fillStyle = "#f3efe4"; ctx.textAlign = "left"; ctx.fillText(icon.label, x + s * 1.6, y + 4 / k); }
      } else if (icon.type === "ring") {
        ctx.setLineDash([5 / k, 4 / k]);
        ctx.strokeStyle = icon.color ?? "#ffd24a"; ctx.lineWidth = 2 / k;
        ctx.beginPath(); ctx.arc(x, y, 14 / Math.sqrt(k), 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
        if (k > 3) { ctx.font = `700 ${12 / k}px "Barlow Condensed", sans-serif`; ctx.fillStyle = icon.color ?? "#ffd24a"; ctx.textAlign = "center"; ctx.fillText(icon.label, x, y - 18 / Math.sqrt(k)); }
      } else if (icon.type === "text") {
        if (k > 3) { ctx.font = `700 ${12 / k}px "Barlow Condensed", sans-serif`; ctx.fillStyle = icon.color ?? "#f3efe4"; ctx.textAlign = "center"; ctx.fillText(icon.label, x, y); }
      }
    }
  }

  // event markers: pulsing brass diamonds, red when urgent. they live on the fx canvas and animate
  // on their own, a light redraw of a few shapes instead of the whole map
  private drawFx() {
    cancelAnimationFrame(this.fxFrame);
    const g = this.fxCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.fx.width, this.fx.height);
    if (this.markersHidden || !this.markers.length || !this.ready) return;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const t = performance.now() / 1000;
    for (const m of this.markers) {
      const [x, y] = this.screenOf([m.lon, m.lat]);
      if (x < -20 || y < -20 || x > this.vw + 20 || y > this.vh + 20) continue;
      const color = m.urgent ? "#d8332a" : "#d6ad55";
      const pulse = (t * 0.9) % 1;
      g.save();
      g.translate(x, y);
      g.rotate(Math.PI / 4);
      g.globalAlpha = 1 - pulse;
      g.strokeStyle = color;
      g.lineWidth = 2;
      const r = 7 + pulse * 14;
      g.strokeRect(-r, -r, r * 2, r * 2);
      g.globalAlpha = 1;
      g.fillStyle = "#151a20";
      g.fillRect(-7, -7, 14, 14);
      g.strokeStyle = color;
      g.strokeRect(-7, -7, 14, 14);
      g.fillStyle = color;
      g.fillRect(-3, -3, 6, 6);
      g.restore();
    }
    this.fxFrame = requestAnimationFrame(() => this.drawFx());
  }

  // ---------- picking ----------
  // exact picking: test the real shapes under the point. (a color pick buffer blended colors on
  // edges into the ids of provinces far away.)
  private probe = document.createElement("canvas").getContext("2d")!;
  // a coarse grid over the world: each cell lists the provinces whose box touches it, in draw order
  // (counties, then provinces abroad, then country shapes), so a pick tests a handful, not thousands
  private pickGrid: Map<number, Province[]> | null = null;
  private pickGridSize = 0;
  private buildPickGrid() {
    const cell = 24, grid = new Map<number, Province[]>();
    const add = (p: Province) => {
      const b = this.boxes.get(p.pickId);
      if (!b) return;
      for (let gy = Math.floor(b[1] / cell); gy <= Math.floor(b[3] / cell); gy++) for (let gx = Math.floor(b[0] / cell); gx <= Math.floor(b[2] / cell); gx++) {
        const key = gy * 100000 + gx;
        let list = grid.get(key);
        if (!list) grid.set(key, (list = []));
        list.push(p);
      }
    };
    for (const c of this.counties) add(c);
    for (const f of this.foreign) add(f);
    for (const c of [...this.countries].reverse()) if (!this.covered(c)) add(c);
    this.pickGrid = grid;
    this.pickGridSize = this.counties.length + this.foreign.length;
  }
  private pickAtWorld(wx: number, wy: number): Province | undefined {
    if (!this.pickGrid || this.pickGridSize !== this.counties.length + this.foreign.length) this.buildPickGrid();
    const list = this.pickGrid!.get(Math.floor(wy / 24) * 100000 + Math.floor(wx / 24));
    if (!list) return undefined;
    for (const p of list) {
      const b = this.boxes.get(p.pickId);
      if (b && (wx < b[0] || wx > b[2] || wy < b[1] || wy > b[3])) continue;
      if (this.probe.isPointInPath(p.path, wx, wy)) return p;
    }
    return undefined;
  }
  private inLakeAt(wx: number, wy: number) {
    return this.lakes.some((l) => wx >= l.box[0] && wx <= l.box[2] && wy >= l.box[1] && wy <= l.box[3] && this.probe.isPointInPath(l.path, wx, wy, "evenodd"));
  }
  provinceAt(x: number, y: number): Province | undefined {
    if (!this.ready) return undefined;
    const [wx0, wy] = this.toWorld(x, y);
    for (const wx of [wx0, wx0 - WORLD_W, wx0 + WORLD_W]) {
      if (this.inLakeAt(wx, wy)) {
        // right on the shore: a few pixels of grace onto the land, so the edge of a lake city still picks it
        const r = 6 / this.cam.k;
        for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) {
          if (this.inLakeAt(wx + dx, wy + dy)) continue;
          const near = this.pickAtWorld(wx + dx, wy + dy);
          if (near) return near;
        }
        return undefined;
      }
      const hit = this.pickAtWorld(wx, wy);
      if (hit) return hit;
    }
    // the thin strip between a county's coast and the water outline: a few pixels of grace as well
    const r = 4 / this.cam.k;
    for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
      const near = this.pickAtWorld(wx0 + dx, wy + dy);
      if (near && near.kind === "county") return near;
    }
    return undefined;
  }
  hitAt(x: number, y: number): MapHit | null {
    for (const m of this.markers) { const [sx, sy] = this.screenOf([m.lon, m.lat]); if (Math.hypot(sx - x, sy - y) < 14) return { kind: "marker", marker: m }; }
    if (this.citiesVisible() || this.paint.showCities) {
      for (const c of this.cities) { const [sx, sy] = this.screenOf([c.lon, c.lat]); if (Math.hypot(sx - x, sy - y) < 9) return { kind: "city", city: c }; }
    }
    const p = this.provinceAt(x, y);
    if (!p) return null;
    if (p.kind === "foreign") return { kind: "foreign", province: p };
    return p.kind === "county" ? { kind: "county", county: p } : { kind: "country", country: p };
  }
  // is a world point on land (used by the city editor to stop at the coast)
  landAt(wx: number, wy: number, near: County[]): boolean {
    return near.some((c) => this.ctx.isPointInPath(c.path, wx, wy));
  }
  countiesNear(lon: number, lat: number, r: number): County[] {
    return this.counties.filter((c) => Math.hypot(c.lon - lon, c.lat - lat) < r);
  }

  // ---------- input ----------
  private bindInput() {
    const canvas = this.canvas;
    const pts = new Map<number, XY>();
    let pinch = 0;
    let downAt: XY | null = null;
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      canvas.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => canvas.removeEventListener(type, fn as EventListener));
    };
    on("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      downAt = [e.offsetX, e.offsetY];
      this.onHover(null, 0, 0, null);
    });
    on("pointermove", (e) => {
      this.pointer = [e.offsetX, e.offsetY];
      // a mouse with no button held isn't dragging, whatever we last heard (a right click's release
      // can get swallowed by the context menu or a text selection, which left the camera stuck panning)
      if (e.pointerType === "mouse" && e.buttons === 0 && pts.has(e.pointerId)) { pts.delete(e.pointerId); downAt = null; pinch = 0; }
      const prev = pts.get(e.pointerId);
      if (!prev) {
        let html: string | null = null;
        for (const l of this.layers) { html = l.hover?.(this, e.offsetX, e.offsetY) ?? html; }
        const hit = html ? null : this.hitAt(e.offsetX, e.offsetY);
        canvas.style.cursor = hit && hit.kind !== "county" && hit.kind !== "country" ? "pointer" : "";
        this.onHover(hit, e.offsetX, e.offsetY, html);
        return;
      }
      if (pts.size === 2) {
        pts.set(e.pointerId, [e.offsetX, e.offsetY]);
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch);
        pinch = d;
        return;
      }
      this.cam.x += e.offsetX - prev[0];
      this.cam.y += e.offsetY - prev[1];
      pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      this.schedule(true);
    });
    const up = (e: PointerEvent) => {
      if (downAt && pts.size === 1 && e.type === "pointerup" && e.button === 0 && Math.hypot(e.offsetX - downAt[0], e.offsetY - downAt[1]) < 5) {
        const taken = this.layers.some((l) => l.hit?.(this, e.offsetX, e.offsetY, { shift: e.shiftKey }));
        if (!taken) this.onClick(this.hitAt(e.offsetX, e.offsetY), e.offsetX, e.offsetY);
      }
      downAt = null;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = 0;
    };
    on("pointerup", up);
    on("pointercancel", up);
    on("lostpointercapture", (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (!pts.size) downAt = null; });
    on("dragstart", (e) => e.preventDefault());
    const blur = () => { pts.clear(); downAt = null; pinch = 0; };
    window.addEventListener("blur", blur);
    this.cleanup.push(() => window.removeEventListener("blur", blur));
    on("pointerleave", () => { this.pointer = null; if (!pts.size) this.onHover(null, 0, 0, null); });
    on("wheel", (e) => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    on("dblclick", (e) => this.zoomAt(e.offsetX, e.offsetY, 2));
    on("contextmenu", (e) => {
      e.preventDefault();
      const taken = this.layers.some((l) => l.rightClick?.(this, e.offsetX, e.offsetY));
      if (!taken) this.onRightClick(this.hitAt(e.offsetX, e.offsetY), e.offsetX, e.offsetY);
    });
  }

  // ---------- paper texture ----------
  private buildPaper() {
    const t = document.createElement("canvas");
    t.width = t.height = 256;
    const g = t.getContext("2d")!, img = g.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      const x = i % 256, y = (i / 256) | 0;
      const v = 128 + (fbm(x / 18, y / 18, 77) - 0.5) * 70 + (hash(x, y, 4) - 0.5) * 26;
      img.data.set([v, v * 0.97, v * 0.9, 255], i * 4);
    }
    g.putImageData(img, 0, 0);
    this.paper = this.ctx.createPattern(t, "repeat");
  }

  lonLatAt(x: number, y: number): LonLat {
    return unproject(this.toWorld(x, y));
  }
}

// ---------- geometry helpers ----------
type Box = [number, number, number, number];
function ringsPath(rings: LonLat[][], box: Box): Path2D {
  const p = new Path2D();
  for (const ring of rings) {
    // rings that cross the 180 line get unwrapped so they don't streak across the map
    let prev = ring[0][0], shift = 0;
    ring.forEach(([lon, lat], i) => {
      if (lon - prev > 180) shift -= 360;
      else if (prev - lon > 180) shift += 360;
      prev = lon;
      const [x, y] = project([lon + shift, lat]);
      grow(box, x, y);
      if (i) p.lineTo(x, y); else p.moveTo(x, y);
    });
    p.closePath();
  }
  return p;
}
const grow = (b: Box, x: number, y: number) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; };
const emptyBox = (): Box => [Infinity, Infinity, -Infinity, -Infinity];

export function ringAreaPx(ring: LonLat[]): number {
  let a = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x0, y0] = project(ring[i]), [x1, y1] = project(ring[(i + 1) % n]);
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a / 2);
}
export function biggestRing(rings: LonLat[][]): LonLat[] {
  let best = rings[0], area = -1;
  for (const r of rings) { const a = ringAreaPx(r); if (a > area) { area = a; best = r; } }
  return best;
}
function meanLL(ring: LonLat[]): LonLat {
  let x = 0, y = 0;
  for (const [a, b] of ring) { x += a; y += b; }
  return [x / ring.length, y / ring.length];
}
function gratPath(): Path2D {
  const p = new Path2D();
  for (let lon = -180; lon <= 180; lon += 10) for (let lat = -80; lat <= 80; lat += 2) {
    const [x, y] = project([lon, lat]);
    if (lat === -80) p.moveTo(x, y); else p.lineTo(x, y);
  }
  for (let lat = -80; lat <= 80; lat += 10) {
    const [x0, y0] = project([-180, lat]), [x1, y1] = project([180, lat]);
    p.moveTo(x0, y0);
    p.lineTo(x1, y1);
  }
  return p;
}
// the point deepest inside a ring (like polylabel), and how much room it has
export function spotIn(ring: XY[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const inside = (px: number, py: number) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const edge = (px: number, py: number) => {
    let best = Infinity;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j], [bx, by] = ring[i], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    return best;
  };
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, half = Math.hypot(x1 - x0, y1 - y0) / 2 || 1;
  let best = { x: mx, y: my, d: 0, score: -1 };
  const scan = (cx: number, cy: number, w: number, h: number, n: number) => {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const px = cx - w / 2 + (w * i) / n, py = cy - h / 2 + (h * j) / n;
      if (!inside(px, py)) continue;
      const d = edge(px, py), score = d * (1 - 0.35 * (Math.hypot(px - mx, py - my) / half));
      if (score > best.score) best = { x: px, y: py, d, score };
    }
  };
  scan(mx, my, x1 - x0, y1 - y0, 20);
  scan(best.x, best.y, (x1 - x0) / 10, (y1 - y0) / 10, 10);
  return best;
}
