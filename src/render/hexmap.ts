// the world on one hex grid (robby's full map, baked by tools/map/bake-hexmap.mjs). pointy-top hexes in
// map units, odd rows shifted half a hex, wrapping east to west with no seam. every land hex belongs
// to one province of the war graph (a us county or a state or province abroad).
//
// how it draws (after the full map demo):
// - the ground and the sea are small images, 2 pixels per hex, scaled up smoothly so the colors blend
//   (land colors spill a few hexes into the sea and back, so the coast never shows a seam). they're
//   made per chunk of the grid when first seen and kept
// - zoomed out: those images, with coast, state and country lines baked into tiles
// - from 16px hexes: the land is clipped to its hexes, with a beach and foam on the coast and grid,
//   county, state and country lines along the hex edges; the political tint fades as you zoom in
// - from 18px hexes: terrain and building sprites on every hex

import { BakedTiles } from "./bakedTiles";
import { WORLD_W, type XY } from "./geo";

export interface HexMeta {
  cols: number;
  rows: number;
  hw: number; // hex width (map units)
  x0: number;
  y0: number;
  counties: number; // the first provinces are us counties
  provinces: number;
  ter: string[];
  regionOf: number[]; // per province abroad: its 1938 country region, for its color
  owner: string[]; // per province: who owned it at the start
}
type RGB = [number, number, number];
export const WATER = 0xffff;
// neighbors e, se, sw, w, nw, ne
const NBE = [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]], NBO = [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]];
const TC: Record<string, RGB> = { grass: [98, 126, 62], forest: [62, 98, 50], pine: [50, 86, 58], hills: [106, 122, 68], mountain: [84, 102, 62], fields: [142, 140, 74], marsh: [80, 114, 100], desert: [186, 156, 104], scrub: [142, 136, 84], peaks: [124, 118, 106], tundra: [136, 140, 112], jungle: [50, 104, 54], ice: [226, 232, 236] };
// for the detailed ground: how high each terrain stands (relief shading, rock and snow), and how
// much tree cover it has (a darker, speckled canopy)
const HEIGHT: Record<string, number> = { peaks: 1, mountain: 0.7, hills: 0.4, ice: 0.32, desert: 0.14, tundra: 0.12, scrub: 0.12 };
const CANOPY: Record<string, number> = { forest: 1, jungle: 1, pine: 0.9, marsh: 0.3 };
// value noise on a lattice (the same everywhere, so chunks meet without a seam)
function lattice(x: number, y: number, s: number): number { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x: number, y: number, s: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = lattice(ix, iy, s), b = lattice(ix + 1, iy, s), c = lattice(ix, iy + 1, s), d = lattice(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// crops for the farmland quilt
const CROPS: RGB[] = [[170, 160, 86], [126, 150, 74], [190, 172, 104], [108, 136, 68], [150, 132, 84]];
// two sizes of detailed ground: pixels per hex and hexes per chunk side (the closer one from DETAIL_NEAR)
const DETAIL = [{ d: 8, size: 32 }, { d: 22, size: 12 }];
const DETAIL_NEAR = 44; // a hex this many pixels wide on screen: the finer one

// terrain sprites: tundra reads as scrub, jungle as forest, ice has none
const TSPR: Record<string, string | null> = { tundra: "scrub", jungle: "forest", ice: null };
const hsh = (i: number) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; };

async function bytes(url: string): Promise<Uint8Array> {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  // a server may have unzipped it already
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) return buf;
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

// ---------- the grid ----------
export class HexWorld {
  readonly cols: number;
  readonly rows: number;
  readonly hw: number;
  readonly r: number;
  readonly rh: number;
  readonly x0: number;
  readonly y0: number;
  readonly n: number;
  readonly counties: number;
  readonly provinces: number;
  readonly ter: string[];
  readonly regionOf: number[];
  readonly owner: string[];
  readonly own: Uint16Array;
  readonly aux: Uint8Array; // land: terrain << 2 | variant; sea: depth (1 at the shore to 12)
  readonly shade: Uint8Array;
  private start: Uint32Array;
  private list: Uint32Array;
  private paths = new Map<number, Path2D>();
  private outlines = new Map<number, Path2D>();
  private boxes = new Map<number, [number, number, number, number]>();

  constructor(meta: HexMeta, own: Uint16Array, aux: Uint8Array, shade: Uint8Array) {
    this.cols = meta.cols; this.rows = meta.rows; this.hw = meta.hw; this.x0 = meta.x0; this.y0 = meta.y0;
    this.r = meta.hw / Math.sqrt(3); this.rh = this.r * 1.5; this.n = meta.cols * meta.rows;
    this.counties = meta.counties; this.provinces = meta.provinces; this.ter = meta.ter; this.regionOf = meta.regionOf; this.owner = meta.owner;
    this.own = own; this.aux = aux; this.shade = shade;
    // every province's hexes, in one list (a counting sort)
    const count = new Uint32Array(this.provinces + 1);
    for (let i = 0; i < this.n; i++) if (own[i] !== WATER) count[own[i] + 1]++;
    for (let p = 0; p < this.provinces; p++) count[p + 1] += count[p];
    this.start = count;
    const fill = count.slice(0, this.provinces);
    this.list = new Uint32Array(count[this.provinces]);
    for (let i = 0; i < this.n; i++) if (own[i] !== WATER) this.list[fill[own[i]]++] = i;
  }

  static async load(base: string): Promise<HexWorld> {
    const [meta, own, aux, shade] = await Promise.all([
      fetch(`${base}maps/hexmap.json`).then((r) => r.json() as Promise<HexMeta>),
      bytes(`${base}maps/hexmap-own.bin.gz`), bytes(`${base}maps/hexmap-aux.bin.gz`), bytes(`${base}maps/hexmap-shade.bin.gz`),
    ]);
    return new HexWorld(meta, new Uint16Array(own.buffer, own.byteOffset, own.byteLength / 2), aux, shade);
  }

  wrap = (c: number) => ((c % this.cols) + this.cols) % this.cols;
  index = (c: number, r: number) => r * this.cols + this.wrap(c);
  cx = (c: number, r: number) => this.x0 + this.hw * (c + 0.5 + (r & 1) * 0.5);
  cy = (r: number) => this.y0 + this.r + r * this.rh;
  center(i: number): XY { const r = (i / this.cols) | 0; return [this.cx(i - r * this.cols, r), this.cy(r)]; }
  neighbor(i: number, k: number): number {
    const r = (i / this.cols) | 0, c = i - r * this.cols, d = (r & 1 ? NBO : NBE)[k], rr = r + d[1];
    return rr < 0 || rr >= this.rows ? -1 : rr * this.cols + this.wrap(c + d[0]);
  }
  isLand = (i: number) => i >= 0 && this.own[i] !== WATER;
  terrain = (i: number) => this.ter[this.aux[i] >> 2] ?? "grass";
  // the hex a map point falls in (any world copy), or -1 off the top or bottom
  hexAt(wx: number, wy: number): number {
    const r0 = Math.round((wy - this.y0 - this.r) / this.rh);
    let best = -1, bd = Infinity;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 0 || r >= this.rows) continue;
      const c0 = Math.round((wx - this.x0) / this.hw - 0.5 - (r & 1) * 0.5);
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        const d = (this.cx(c, r) - wx) ** 2 + (this.cy(r) - wy) ** 2;
        if (d < bd) { bd = d; best = this.index(c, r); }
      }
    }
    return best;
  }
  provinceAt(wx: number, wy: number): number {
    const i = this.hexAt(wx, wy);
    return i < 0 || this.own[i] === WATER ? -1 : this.own[i];
  }
  hexesOf(p: number): Uint32Array { return this.list.subarray(this.start[p] ?? 0, this.start[p + 1] ?? 0); }

  // a hex's six corners as a subpath
  private hexInto(path: Path2D, x: number, y: number, s = 1) {
    for (let k = 0; k < 6; k++) { const a = -Math.PI / 6 + (k * Math.PI) / 3, px = x + Math.cos(a) * this.r * s, py = y + Math.sin(a) * this.r * s; if (k) path.lineTo(px, py); else path.moveTo(px, py); }
  }
  corner(x: number, y: number, k: number): XY { const a = -Math.PI / 6 + (k * Math.PI) / 3; return [x + Math.cos(a) * this.r, y + Math.sin(a) * this.r]; }
  // where a province's hexes are drawn: next to its first hex, so one that crosses the date line stays whole
  private near(p: number, i: number): XY {
    const [x, y] = this.center(i), first = this.hexesOf(p)[0];
    if (first === undefined) return [x, y];
    const fx = this.center(first)[0];
    return [x + Math.round((fx - x) / WORLD_W) * WORLD_W, y];
  }
  // the whole province as one shape, its outline, and its bounds (map units)
  path(p: number): Path2D {
    let out = this.paths.get(p);
    if (out) return out;
    out = new Path2D();
    for (const i of this.hexesOf(p)) { const [x, y] = this.near(p, i); this.hexInto(out, x, y, 1.02); }
    this.paths.set(p, out);
    return out;
  }
  outline(p: number): Path2D {
    let out = this.outlines.get(p);
    if (out) return out;
    out = new Path2D();
    for (const i of this.hexesOf(p)) {
      const [x, y] = this.near(p, i);
      for (let k = 0; k < 6; k++) {
        const j = this.neighbor(i, k);
        if (j >= 0 && this.own[j] === p) continue;
        const a = this.corner(x, y, k), b = this.corner(x, y, k + 1);
        out.moveTo(a[0], a[1]); out.lineTo(b[0], b[1]);
      }
    }
    this.outlines.set(p, out);
    return out;
  }
  box(p: number): [number, number, number, number] | null {
    let b = this.boxes.get(p);
    if (b) return b;
    const list = this.hexesOf(p);
    if (!list.length) return null;
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const i of list) { const [x, y] = this.near(p, i); b[0] = Math.min(b[0], x - this.r); b[1] = Math.min(b[1], y - this.r); b[2] = Math.max(b[2], x + this.r); b[3] = Math.max(b[3], y + this.r); }
    this.boxes.set(p, b);
    return b;
  }
  // the sea side of a coastal hex (0 to 5 = e, se, sw, w, nw, ne), or -1: open water two hexes out first
  seaDir(i: number): number {
    for (let k = 0; k < 6; k++) { const j = this.neighbor(i, k); if (j >= 0 && this.own[j] === WATER) { const j2 = this.neighbor(j, k); if (j2 < 0 || this.own[j2] === WATER) return k; } }
    for (let k = 0; k < 6; k++) { const j = this.neighbor(i, k); if (j >= 0 && this.own[j] === WATER) return k; }
    return -1;
  }
}

// ---------- sprites ----------
// 512 x 704 images, a hex 480 wide anchored at (256, 419). kept at three sizes so they scale down clean
const SPR = { w: 512, h: 704, cx: 256, cy: 419, hexW: 480 };
type Sprite = [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement, HTMLImageElement];
const sprites = new Map<string, Sprite | null>();
function sprite(name: string, base: string, onLoad: () => void): Sprite | null {
  if (sprites.has(name)) return sprites.get(name)!;
  sprites.set(name, null);
  const img = new Image();
  img.onload = () => {
    const mk = (w: number) => { const c = document.createElement("canvas"), k = w / SPR.hexW; c.width = Math.ceil(SPR.w * k); c.height = Math.ceil(SPR.h * k); const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height); return c; };
    sprites.set(name, [mk(24), mk(72), mk(200), img]);
    onLoad();
  };
  img.src = `${base}art/hex/${name}.png`;
  return null;
}

// what a layer puts on a hex instead of its terrain (a city block, a building): sprite names, drawn in order
export type HexSprites = Map<number, string[]>;

// ---------- the painter ----------
// hex sizes on screen where the drawing changes: under 6px one image a hex, from 8px (the County
// Level) the hex grid with its lines, from 16px live hexes clipped to the land, from 18px sprites
// (the City Level). the political tint fades out between 8px and 22px, so the land shows early
// the drawing changes with the zoom (far image, soft ground, grid, live hexes, sprites). those steps
// were set in pixels of the first grid's hex (3000 across the world); they still are, so the zoom
// levels stay where they were whatever size the baked hexes are now. zoomPx = that hex's size at zoom k
export const zoomPx = (k: number) => (WORLD_W / 3000) * k;
const GRID_PX = 8;
export const SPRITE_PX = 18;
const tintFor = (hexPx: number, terrain: boolean) => (terrain ? Math.max(0, Math.min(1, (22 - hexPx) / 14)) : 0.75);
const CH = 64; // hexes per near chunk side (2 px per hex)
const FAR = 128; // hexes per far chunk side (1 px per hex)
const SPILL = 3;

export class HexPainter {
  private landT: Uint8ClampedArray; // terrain color per hex, shaded
  private pol = new Uint8ClampedArray(0); // political color per province
  private polVersion = 0;
  private chunks = new Map<string, { img: HTMLCanvasElement; v: number }>();
  private borders: BakedTiles;
  private grain: CanvasPattern | null = null;
  private details = new Map<string, HTMLCanvasElement>(); // the detailed ground, by chunk
  private detailBudget = 0; // how many more to make this frame
  private stateOf: Uint16Array; // per province, a number per us state (0 abroad)
  private nationOf: Uint16Array; // per province, a number per owner
  private nationOwner: string[] = []; // that number back to the owner
  private nationColor: string[] = []; // each country's color, for its side of a border
  private spriteMap: HexSprites = new Map();
  // bumps whenever anything the ground shows changes (colors, states, sprites, a sprite image loading),
  // so a cached picture of it knows when it's stale
  version = 0;
  get sprites(): HexSprites { return this.spriteMap; }
  set sprites(m: HexSprites) { if (m !== this.spriteMap) { this.spriteMap = m; this.version++; } }

  private redraw: () => void;
  constructor(readonly w: HexWorld, private base: string, redraw: () => void, usStates: string[]) {
    this.redraw = () => { this.version++; redraw(); };
    const n = w.n, t = new Uint8ClampedArray(n * 3);
    for (let i = 0; i < n; i++) {
      if (w.own[i] === WATER) continue;
      const c = TC[w.terrain(i)] ?? TC.grass, sh = (0.72 + (w.shade[i] / 255) * 0.56) * (1 + (hsh(i) - 0.5) * 0.05);
      t[i * 3] = c[0] * sh; t[i * 3 + 1] = c[1] * sh; t[i * 3 + 2] = c[2] * sh;
    }
    this.landT = t;
    this.stateOf = new Uint16Array(w.provinces);
    this.nationOf = new Uint16Array(w.provinces);
    this.setStates(usStates);
    const owners = new Map<string, number>();
    w.owner.forEach((o, p) => { if (!owners.has(o)) { owners.set(o, owners.size + 1); this.nationOwner[owners.size] = o; } this.nationOf[p] = owners.get(o)!; });
    this.borders = new BakedTiles((g, box, s) => this.paintBorders(g, box, s), [w.x0 - 40, w.y0 - 10, w.x0 + WORLD_W + 40, w.y0 + w.rows * w.rh + 10]);
  }

  // the us state each county counts toward (merges resolved by the shell)
  setStates(states: string[]) {
    const ids = new Map<string, number>();
    states.forEach((s, p) => { if (!ids.has(s)) ids.set(s, ids.size + 1); this.stateOf[p] = ids.get(s)!; });
    this.borders?.clear();
    this.version++;
  }

  // each country's own color (the same as its troops), for the band on its side of a border, like civ
  private colorOfNation: ((owner: string) => string) | null = null;
  setNationColors(colorOf: (owner: string) => string) {
    this.colorOfNation = colorOf;
    this.nationColor = this.nationOwner.map((o) => (o ? colorOf(o) : "#888"));
    this.version++;
  }
  // who holds each province now, where it isn't who held it in 1936 (land taken at a peace table, a
  // country annexed): the national borders move with it
  private ownersKey = "";
  setOwners(overrides: Map<number, string>) {
    const key = [...overrides].map(([p, o]) => `${p}:${o}`).join(",");
    if (key === this.ownersKey) return;
    this.ownersKey = key;
    const ids = new Map<string, number>();
    this.nationOwner.forEach((o, i) => { if (o) ids.set(o, i); });
    this.w.owner.forEach((base, p) => {
      const o = overrides.get(p) ?? base;
      let id = ids.get(o);
      if (id === undefined) { id = this.nationOwner.length || 1; this.nationOwner[id] = o; ids.set(o, id); }
      this.nationOf[p] = id;
    });
    if (this.colorOfNation) this.setNationColors(this.colorOfNation);
    this.borders?.clear();
    this.version++;
    this.redraw();
  }
  // a band in a country's color just inside its side of a border segment: the segment moved `off`
  // map units toward the middle of that country's hex
  private band(bands: Map<number, Path2D>, n: number, ax: number, ay: number, bx: number, by: number, cx: number, cy: number, off: number) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2, dx = cx - mx, dy = cy - my, len = Math.hypot(dx, dy) || 1, ox = (dx / len) * off, oy = (dy / len) * off;
    let path = bands.get(n);
    if (!path) bands.set(n, (path = new Path2D()));
    path.moveTo(ax + ox, ay + oy); path.lineTo(bx + ox, by + oy);
  }
  // both sides of every national border: a band each in its country's color, then the line itself
  private drawBorder(ctx: CanvasRenderingContext2D, bands: Map<number, Path2D>, line: Path2D, k: number, bandPx: number, corePx: number) {
    ctx.save();
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const dev = ctx.getTransform().a / k; // device pixels per css pixel
    // a soft glow in each country's color, spreading out from its band (like the old borders)
    for (const [n, path] of bands) {
      const c = this.nationColor[n] ?? "#888";
      ctx.shadowColor = c; ctx.shadowBlur = bandPx * 3.2 * dev;
      ctx.globalAlpha = 0.7; ctx.strokeStyle = c; ctx.lineWidth = (bandPx * 2.2) / k; ctx.stroke(path);
      ctx.stroke(path); // twice, for a brighter halo
    }
    ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
    // the bands themselves
    ctx.globalAlpha = 0.95;
    for (const [n, path] of bands) { ctx.strokeStyle = this.nationColor[n] ?? "#888"; ctx.lineWidth = bandPx / k; ctx.stroke(path); }
    ctx.globalAlpha = 1;
    // the line between: dark, with a bright thread down its middle
    ctx.strokeStyle = "rgba(10,12,16,.95)"; ctx.lineWidth = corePx / k; ctx.stroke(line);
    ctx.strokeStyle = "rgba(255,244,214,.85)"; ctx.lineWidth = Math.max(0.8, corePx * 0.32) / k; ctx.stroke(line);
    ctx.restore();
  }

  // the color of every province for the current map mode
  setColors(colors: RGB[]) {
    const pol = new Uint8ClampedArray(this.w.provinces * 3);
    colors.forEach((c, p) => { pol[p * 3] = c[0]; pol[p * 3 + 1] = c[1]; pol[p * 3 + 2] = c[2]; });
    this.pol = pol;
    this.polVersion++;
    this.version++;
  }

  // ---------- the smooth color images, per chunk ----------
  // kind: "lt" land in terrain colors, "lp" land in map mode colors, "wt" and "wp" the sea, "far" the
  // whole picture zoomed out (1 px per hex)
  private chunk(kind: string, cx: number, cy: number, mix: number): HTMLCanvasElement {
    const far = kind === "far", size = far ? FAR : CH, key = `${kind}:${cx}:${cy}`;
    const political = kind === "lp" || kind === "wp" || kind === "wn" || far, v = political ? this.polVersion * 100 + Math.round(mix * 100) : 0;
    const hit = this.chunks.get(key);
    if (hit && hit.v === v) { this.chunks.delete(key); this.chunks.set(key, hit); return hit.img; }
    const img = this.makeChunk(kind, cx * size, cy * size, size, mix);
    this.chunks.set(key, { img, v });
    if (this.chunks.size > 900) for (const k of [...this.chunks.keys()].slice(0, 120)) this.chunks.delete(k);
    return img;
  }
  private makeChunk(kind: string, c0: number, r0: number, size: number, mix: number): HTMLCanvasElement {
    const w = this.w, far = kind === "far", M = SPILL + 1, cols = size + M * 2, rows = size + M * 2;
    const col = new Float32Array(cols * rows * 3), has = new Uint8Array(cols * rows);
    const land = kind === "lt" || kind === "lp" || kind === "lh";
    for (let y = 0; y < rows; y++) {
      const r = r0 + y - M;
      if (r < 0 || r >= w.rows) continue;
      for (let x = 0; x < cols; x++) {
        const i = w.index(c0 + x - M, r), o = (y * cols + x) * 3, isLand = w.own[i] !== WATER;
        let rgb: RGB | null = null;
        if (kind === "wn" || kind === "wnt") rgb = isLand ? null : this.waterColor(i, kind === "wn"); // the sea alone, no spill onto land
        else if (far) rgb = isLand ? this.landColor(i, mix) : this.waterColor(i, true);
        else if (kind === "lh" && isLand) { const t = w.terrain(i); rgb = [(HEIGHT[t] ?? 0.08) * 255, t === "fields" ? 255 : 0, (CANOPY[t] ?? 0) * 255]; } // what the detailed ground reads: height, farmland, forest
        else if (land && isLand) rgb = kind === "lp" ? this.landColor(i, mix) : [this.landT[i * 3], this.landT[i * 3 + 1], this.landT[i * 3 + 2]];
        else if (!land && !isLand) rgb = this.waterColor(i, kind === "wp");
        if (!rgb) continue;
        col[o] = rgb[0]; col[o + 1] = rgb[1]; col[o + 2] = rgb[2]; has[y * cols + x] = 1;
      }
    }
    // spill into the other side a few hexes, so the scaled-up image never shows a seam at the coast
    if (!far && kind !== "wn" && kind !== "wnt") for (let pass = 0; pass < SPILL; pass++) {
      const next = has.slice();
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const q = y * cols + x;
        if (has[q]) continue;
        const d = (r0 + y - M) & 1 ? NBO : NBE;
        let k = 0, R = 0, G = 0, B = 0;
        for (const [dx, dy] of d) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue; const j = yy * cols + xx; if (has[j]) { k++; R += col[j * 3]; G += col[j * 3 + 1]; B += col[j * 3 + 2]; } }
        if (k) { col[q * 3] = R / k; col[q * 3 + 1] = G / k; col[q * 3 + 2] = B / k; next[q] = 1; }
      }
      has.set(next);
    }
    // 2 px per hex (odd rows shifted a pixel), 1 hex of margin all round so smoothing doesn't seam
    const W = far ? size + 2 : size * 2 + 1 + 4, H = size + 2;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const g = cv.getContext("2d")!, id = g.createImageData(W, H), d = id.data;
    for (let y = 0; y < H; y++) {
      const ly = y - 1 + M, r = r0 + y - 1;
      for (let x = 0; x < W; x++) {
        const lx = far ? x - 1 + M : ((x - 2 - (r & 1)) >> 1) + M, cell = ly * cols + Math.max(0, Math.min(cols - 1, lx)), q = cell * 3, o = (y * W + x) * 4;
        // past the spill there's nothing: see-through, so the land image doesn't cover the sea
        d[o] = col[q]; d[o + 1] = col[q + 1]; d[o + 2] = col[q + 2]; d[o + 3] = has[cell] ? 255 : 0;
      }
    }
    g.putImageData(id, 0, 0);
    return cv;
  }
  private landColor(i: number, mix: number): RGB {
    const p = this.w.own[i], t = this.landT, o = i * 3, q = p * 3, sh = 0.72 + (this.w.shade[i] / 255) * 0.56;
    return [t[o] + (this.pol[q] * sh - t[o]) * mix, t[o + 1] + (this.pol[q + 1] * sh - t[o + 1]) * mix, t[o + 2] + (this.pol[q + 2] * sh - t[o + 2]) * mix];
  }
  private waterColor(i: number, political: boolean): RGB {
    const d = this.w.aux[i], j = 1 + (hsh(i) - 0.5) * 0.03;
    const a = political ? [44, 76, 112] : [64, 128, 164], b = political ? [12, 23, 40] : [20, 54, 92], t = Math.min(1, (d - 1) / (political ? 8 : 7));
    return [(a[0] + (b[0] - a[0]) * t) * j, (a[1] + (b[1] - a[1]) * t) * j, (a[2] + (b[2] - a[2]) * t) * j];
  }
  // make the far images ahead of time, `count` of them starting at `from`; false when all are made
  warm(from: number, count: number, terrain: boolean): boolean {
    const cols = Math.ceil(this.w.cols / FAR), rows = Math.ceil(this.w.rows / FAR), total = cols * rows;
    for (let i = from; i < Math.min(total, from + count); i++) this.chunk("far", i % cols, Math.floor(i / cols), terrain ? 0.8 : 0.9);
    return from + count < total;
  }
  // ---------- the land up close: a detailed ground, made per chunk when first seen ----------
  // the soft per-hex colors scaled up, then worked over pixel by pixel so it reads as land and not as
  // colored tiles (robby asked): relief lit from the north west with ridges in the high ground, rock
  // on the slopes and snow on the peaks, broad mottling, a quilt of crops on farmland, a darker
  // speckled canopy under forest. the hex sprites still stand on top of it
  private makeDetail(lod: number, cx: number, cy: number): HTMLCanvasElement {
    const { d: D, size } = DETAIL[lod], c0 = cx * size, r0 = cy * size, w = this.w;
    const color = this.makeChunk("lt", c0, r0, size, 0), field = this.makeChunk("lh", c0, r0, size, 0);
    // the whole small image scaled up (2 px a hex across, 1 px a row), margin and all, so the
    // smoothing and the slopes have neighbors at the edges; the chunk itself is cut out at the end
    const sx = D / 2, sy = D * (w.rh / w.hw), W = Math.round(color.width * sx), H = Math.round(color.height * sy);
    const tmp = document.createElement("canvas");
    tmp.width = W; tmp.height = H;
    const g = tmp.getContext("2d", { willReadFrequently: true })!;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(field, 0, 0, W, H);
    const fd = g.getImageData(0, 0, W, H).data;
    g.clearRect(0, 0, W, H);
    g.drawImage(color, 0, 0, W, H);
    const id = g.getImageData(0, 0, W, H), px = id.data;
    // where a pixel is on the grid, in hex widths (the same numbers in every chunk)
    const u0 = c0 - 1, v0 = (r0 - 1) * (w.rh / w.hw), fine = Math.min(5, D / 3.2);
    const hgt = new Float32Array(W * H), n1s = new Float32Array(W * H), n3s = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = y * W + x;
      if (!px[q * 4 + 3]) continue;
      const u = u0 + x / D, v = v0 + y / D;
      const n1 = vnoise(u * 0.31, v * 0.31, 11) * 0.65 + vnoise(u * 0.9, v * 0.9, 12) * 0.35, n3 = vnoise(u * fine, v * fine, 14);
      // ridgelines: long ones that wander (the point is pushed about first, so they don't run in a
      // regular maze), with smaller spurs off them
      const wu = u + (vnoise(u * 0.22, v * 0.22, 15) - 0.5) * 3.2, wv = v + (vnoise(u * 0.22, v * 0.22, 16) - 0.5) * 3.2;
      const big = 1 - Math.abs(2 * vnoise(wu * 0.42, wv * 0.42, 13) - 1), spur = 1 - Math.abs(2 * vnoise(wu * 1.5, wv * 1.5, 17) - 1);
      const ridge = big * big * 0.72 + spur * 0.28, base = fd[q * 4] / 255;
      hgt[q] = base * (0.45 + 0.9 * ridge) + 0.06 * n1 + 0.02 * n3;
      n1s[q] = n1; n3s[q] = n3;
    }
    const K = 0.95 * D;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = y * W + x, o = q * 4;
      if (!px[o + 3]) continue;
      const xl = x > 0 ? q - 1 : q, xr = x < W - 1 ? q + 1 : q, yu = y > 0 ? q - W : q, yd = y < H - 1 ? q + W : q;
      // lit from the north west: ground rising to the south east faces the light
      const lit = Math.max(0.66, Math.min(1.34, 1 + (hgt[xr] - hgt[xl] + hgt[yd] - hgt[yu]) * K));
      const n1 = n1s[q], n3 = n3s[q], h = hgt[q], farm = fd[o + 1] / 255, trees = fd[o + 2] / 255;
      let r = px[o], gg = px[o + 1], b = px[o + 2];
      // broad mottling, a little warmer here and cooler there
      const m = 0.86 + 0.28 * n1, warm = (n3 - 0.5) * 12;
      r = r * m + warm; gg = gg * m; b = b * m - warm * 0.6;
      if (farm > 0.12) {
        // a quilt of crops, the plots a little askew
        const u = u0 + x / D, v = v0 + y / D, a = u * 0.94 - v * 0.34, c = u * 0.34 + v * 0.94;
        const crop = CROPS[Math.floor(lattice(Math.floor(a * 2.3), Math.floor(c * 3.1), 21) * CROPS.length) % CROPS.length], t = farm * 0.5;
        r += (crop[0] - r) * t; gg += (crop[1] - gg) * t; b += (crop[2] - b) * t;
      }
      if (trees > 0.12) { const t = 1 - trees * (0.16 + 0.24 * n3); r *= t * 0.96; gg *= t; b *= t * 0.94; } // canopy
      // bare rock on the high slopes, snow only along the highest ridges
      const rock = smooth(0.42, 0.85, h) * 0.55, snow = smooth(1.13, 1.32, h) * 0.85;
      r += (122 - r) * rock; gg += (114 - gg) * rock; b += (102 - b) * rock;
      r *= lit; gg *= lit; b *= lit;
      r += (240 - r) * snow; gg += (243 - gg) * snow; b += (247 - b) * snow;
      px[o] = r < 0 ? 0 : r > 255 ? 255 : r; px[o + 1] = gg < 0 ? 0 : gg > 255 ? 255 : gg; px[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    g.putImageData(id, 0, 0);
    // the chunk: from the small image's pixel (2, 1), as wide as its hexes and half a hex more
    const out = document.createElement("canvas");
    out.width = Math.round((size * 2 + 1) * sx); out.height = Math.round(size * sy);
    out.getContext("2d")!.drawImage(tmp, -Math.round(2 * sx), -Math.round(sy));
    return out;
  }
  // draw the detailed ground over the view, where it's made already; a few new chunks a frame. true
  // while some are still to come (the soft ground shows there until then)
  private landDetail(ctx: CanvasRenderingContext2D, view: number[], k: number): boolean {
    const w = this.w, lod = w.hw * k >= DETAIL_NEAR ? 1 : 0, size = DETAIL[lod].size;
    const c0 = Math.max(0, Math.floor((view[0] - w.x0) / w.hw / size)), c1 = Math.min(Math.ceil(w.cols / size) - 1, Math.floor((view[2] - w.x0) / w.hw / size));
    const r0 = Math.max(0, Math.floor((view[1] - w.y0) / w.rh / size)), r1 = Math.min(Math.ceil(w.rows / size) - 1, Math.floor((view[3] - w.y0) / w.rh / size));
    let waiting = false;
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
      const key = `${lod}:${cx}:${cy}`;
      let img = this.details.get(key);
      if (!img) {
        if (this.detailBudget <= 0) { waiting = true; continue; }
        this.detailBudget--;
        img = this.makeDetail(lod, cx, cy);
        if (this.details.size > 140) for (const old of [...this.details.keys()].slice(0, 30)) this.details.delete(old);
      } else this.details.delete(key); // back to the young end
      this.details.set(key, img);
      ctx.drawImage(img, w.x0 + cx * size * w.hw, w.y0 + w.r - w.rh / 2 + cy * size * w.rh, (size + 0.5) * w.hw, size * w.rh);
    }
    return waiting;
  }

  // draw one kind of image over the view, chunk by chunk (in map units, this world copy)
  private images(ctx: CanvasRenderingContext2D, view: number[], kind: string, mix: number, alpha = 1) {
    const w = this.w, far = kind === "far", size = far ? FAR : CH;
    const c0 = Math.max(0, Math.floor((view[0] - w.x0) / w.hw / size)), c1 = Math.min(Math.ceil(w.cols / size) - 1, Math.floor((view[2] - w.x0) / w.hw / size));
    const r0 = Math.max(0, Math.floor((view[1] - w.y0) / w.rh / size)), r1 = Math.min(Math.ceil(w.rows / size) - 1, Math.floor((view[3] - w.y0) / w.rh / size));
    ctx.globalAlpha = alpha;
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
      const img = this.chunk(kind, cx, cy, mix), y = w.y0 + w.r - w.rh / 2 + cy * size * w.rh;
      if (far) ctx.drawImage(img, 1, 1, size, size, w.x0 + cx * size * w.hw, y, size * w.hw, size * w.rh);
      else ctx.drawImage(img, 2, 1, size * 2 + 1, size, w.x0 + cx * size * w.hw, y, (size + 0.5) * w.hw, size * w.rh);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- borders zoomed out, baked ----------
  private paintBorders(g: CanvasRenderingContext2D, box: [number, number, number, number], s: number) {
    const w = this.w;
    const r0 = Math.max(0, Math.floor((box[1] - w.y0) / w.rh) - 1), r1 = Math.min(w.rows - 1, Math.ceil((box[3] - w.y0) / w.rh) + 1);
    const coast = new Path2D(), state = new Path2D(), nation = new Path2D(), prov = new Path2D();
    const showProv = s > 3.5;
    for (let r = r0; r <= r1; r++) {
      const ca = Math.floor((box[0] - w.x0) / w.hw) - 1, cb = Math.ceil((box[2] - w.x0) / w.hw) + 1;
      for (let c = ca; c <= cb; c++) {
        const i = w.index(c, r), p = w.own[i];
        if (p === WATER) continue;
        const x = w.cx(c, r), y = w.cy(r);
        for (let k = 0; k < 6; k++) {
          const j = w.neighbor(i, k);
          if (j < 0) continue;
          const q = w.own[j];
          let path: Path2D | null = null;
          if (q === WATER) path = coast;
          else if (k < 3 && q !== p) path = this.nationOf[q] !== this.nationOf[p] ? nation : this.stateOf[q] !== this.stateOf[p] ? state : showProv ? prov : null;
          if (!path) continue;
          const a = w.corner(x, y, k), b = w.corner(x, y, k + 1);
          path.moveTo(a[0], a[1]); path.lineTo(b[0], b[1]);
        }
      }
    }
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = "rgba(140,185,220,.16)"; g.lineWidth = 7 / s + 0.5 * w.r; g.stroke(coast);
    g.strokeStyle = "rgba(205,222,235,.55)"; g.lineWidth = 1 / s; g.stroke(coast);
    if (showProv) { g.strokeStyle = "rgba(20,30,48,.22)"; g.lineWidth = 0.7 / s; g.stroke(prov); }
    g.strokeStyle = "rgba(20,30,48,.5)"; g.lineWidth = 1 / s; g.stroke(state);
    g.strokeStyle = "rgba(16,18,24,.85)"; g.lineWidth = 2 / s; g.stroke(nation);
  }

  // ---------- one frame, in map units (the context is already set to this world copy) ----------
  // k: pixels per map unit. terrain: the political modes, whose colors fade to the land up close
  // the coast, state and country lines zoomed out (under 16px hexes), from baked tiles. drawn over the
  // cached ground every frame, so a tile coming in doesn't repaint the ground. true while some are
  // still being made (draw again soon). up to `budget` new tiles a call
  drawBorders(ctx: CanvasRenderingContext2D, view: number[], k: number, dpr: number, budget: number): boolean {
    if (zoomPx(k) >= GRID_PX) return false;
    return !this.borders.draw(ctx, k, dpr, view as [number, number, number, number], budget);
  }
  // the ground (the borders zoomed out are drawn apart, drawBorders). returns true while it still needs
  // more frames
  draw(ctx: CanvasRenderingContext2D, view: number[], k: number, terrain: boolean): boolean {
    const w = this.w, hexPx = zoomPx(k);
    // bilinear: these images are only ever scaled up, where "high" looks the same and costs several
    // times as much on the gpu
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "low";
    const mix = terrain ? 0.8 : 0.9;
    if (!this.grain) this.grain = makeGrain(ctx);
    if (hexPx < 6) {
      this.images(ctx, view, "far", mix);
      return false;
    }
    if (hexPx < GRID_PX) {
      // the near images, blended into the political ones
      this.images(ctx, view, "wp", mix);
      this.images(ctx, view, "lp", mix);
      // the land image runs a few hexes out to sea (so there's no seam): the sea alone goes back over
      // it, or the land looks swollen past its coast at this size (robby saw it)
      this.images(ctx, view, "wn", mix);
      this.overlay(ctx, view, 0.55);
      return false;
    }
    if (hexPx < 16) {
      // the County Level: the same soft ground with every hex drawn, and the coast, county, state
      // and country lines along the hex edges (no clipping or beach yet: cheap enough for many hexes)
      // the land's own colors come through as you zoom in: the map mode's colors fade on top
      const tint = tintFor(hexPx, terrain);
      this.images(ctx, view, "wt", mix);
      if (tint > 0) this.images(ctx, view, "wp", mix, tint);
      this.images(ctx, view, "lt", mix);
      this.detailBudget = 1;
      const more = this.landDetail(ctx, view, k);
      if (tint > 0) this.images(ctx, view, "lp", mix, tint);
      this.overlay(ctx, view, 0.4);
      this.edges(ctx, view, k, hexPx, mix, tint);
      return more;
    }
    // close: live hexes
    const tint = tintFor(hexPx, terrain), u = Math.min(1, hexPx / 84);
    const rr0 = Math.max(0, Math.floor((view[1] - w.y0) / w.rh) - 1), rr1 = Math.min(w.rows - 1, Math.ceil((view[3] - w.y0) / w.rh) + 1);
    const cc0 = Math.floor((view[0] - w.x0) / w.hw) - 1, cc1 = Math.ceil((view[2] - w.x0) / w.hw) + 1;
    const landP = new Path2D(), coast = new Path2D(), grid = new Path2D(), prov = new Path2D(), state = new Path2D(), nation = new Path2D();
    const bands = new Map<number, Path2D>(), bandPx = 8 + 6 * u, corePx = 3 + 2 * u, off = (bandPx / 2 + corePx / 2) / k;
    const g = 1.01;
    for (let r = rr0; r <= rr1; r++) for (let c = cc0; c <= cc1; c++) {
      const i = w.index(c, r), p = w.own[i];
      if (p === WATER) continue;
      const x = w.cx(c, r), y = w.cy(r);
      for (let q = 0; q < 6; q++) { const a = -Math.PI / 6 + (q * Math.PI) / 3, px = x + Math.cos(a) * w.r * g, py = y + Math.sin(a) * w.r * g; if (q) landP.lineTo(px, py); else landP.moveTo(px, py); }
      for (let q = 0; q < 6; q++) {
        const j = w.neighbor(i, q);
        if (j < 0) continue;
        const o = w.own[j];
        let path: Path2D | null = null;
        if (o === WATER) path = coast;
        else if (q < 3) path = o === p ? grid : this.nationOf[o] !== this.nationOf[p] ? nation : this.stateOf[o] !== this.stateOf[p] ? state : prov;
        if (!path) continue;
        const a = w.corner(x, y, q), b = w.corner(x, y, q + 1);
        path.moveTo(a[0], a[1]); path.lineTo(b[0], b[1]);
        if (path === nation) {
          // a band each side: this hex's country toward its middle, the neighbor's toward the neighbor's
          const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          this.band(bands, this.nationOf[p], a[0], a[1], b[0], b[1], x, y, off);
          this.band(bands, this.nationOf[o], a[0], a[1], b[0], b[1], 2 * mx - x, 2 * my - y, off);
        }
      }
    }
    // the sea: smooth depth, then wave marks
    this.images(ctx, view, "wt", mix);
    if (tint > 0) this.images(ctx, view, "wp", mix, tint);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(150,205,225,.28)"; ctx.lineWidth = (16 * u + 3) / k; ctx.stroke(coast); // shallows glow under the land edge
    // the land, clipped to its hexes
    ctx.save(); ctx.clip(landP);
    this.images(ctx, view, "lt", mix);
    this.detailBudget = 1;
    const more = this.landDetail(ctx, view, k);
    if (tint > 0) this.images(ctx, view, "lp", mix, tint);
    this.overlay(ctx, view, 0.45);
    ctx.strokeStyle = `rgba(${(196 + 9 * tint) | 0},${(178 + 44 * tint) | 0},${(128 + 107 * tint) | 0},.9)`; ctx.lineWidth = (9 * u + 2) / k; ctx.stroke(coast); // beach, only on the land side
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = (1.4 * u + 0.5) / k; ctx.stroke(coast);
    if (hexPx >= 26) { ctx.strokeStyle = `rgba(20,30,10,${0.05 + 0.09 * u})`; ctx.lineWidth = 1 / k; ctx.stroke(grid); }
    // county and state lines keep a few pixels of width even on small hexes, so they read over the terrain
    ctx.strokeStyle = `rgba(30,26,12,${0.4 + 0.2 * u})`; ctx.lineWidth = (1.3 + 1.4 * u) / k; ctx.stroke(prov);
    ctx.strokeStyle = "rgba(20,16,8,.85)"; ctx.lineWidth = (2.8 + 3.4 * u) / k; ctx.stroke(state); ctx.strokeStyle = "rgba(232,210,140,.85)"; ctx.lineWidth = (1 + 1.1 * u) / k; ctx.stroke(state);
    // sprites: terrain on every land hex, or what a layer put there
    if (hexPx >= SPRITE_PX) {
      ctx.globalAlpha = Math.min(1, (hexPx - SPRITE_PX) / 4 + 0.8);
      for (let r = rr0; r <= rr1; r++) for (let c = cc0; c <= cc1; c++) {
        const i = w.index(c, r);
        if (w.own[i] === WATER) continue;
        const x = w.cx(c, r), y = w.cy(r), mine = this.sprites.get(i);
        if (mine) { for (const s of mine) this.drawSprite(ctx, s, x, y); continue; }
        const t = w.terrain(i), sp = t in TSPR ? TSPR[t] : t;
        if (sp) this.drawSprite(ctx, `def_t_${sp}_${"abc"[w.aux[i] & 3] ?? "a"}`, x, y);
      }
      ctx.globalAlpha = 1;
    }
    // national borders last, over the terrain and buildings: each side banded in its country's color
    this.drawBorder(ctx, bands, nation, k, bandPx, corePx);
    return more;
  }
  // hex edges as lines: the grid between hexes of one county, then county, state and country lines
  // and the coast (each edge once: the three on the east and south sides of every land hex, and the
  // coast on all six)
  private edges(ctx: CanvasRenderingContext2D, view: number[], k: number, hexPx: number, mix: number, tint: number) {
    const w = this.w;
    const rr0 = Math.max(0, Math.floor((view[1] - w.y0) / w.rh) - 1), rr1 = Math.min(w.rows - 1, Math.ceil((view[3] - w.y0) / w.rh) + 1);
    const cc0 = Math.floor((view[0] - w.x0) / w.hw) - 1, cc1 = Math.ceil((view[2] - w.x0) / w.hw) + 1;
    const coast = new Path2D(), prov = new Path2D(), state = new Path2D(), nationP = new Path2D();
    const bands = new Map<number, Path2D>(), bandPx = 6, corePx = 2.4, off = (bandPx / 2 + corePx / 2) / k;
    const cs = Array.from({ length: 7 }, (_, q) => [Math.cos(-Math.PI / 6 + (q * Math.PI) / 3) * w.r, Math.sin(-Math.PI / 6 + (q * Math.PI) / 3) * w.r]);
    // neighbors worked out inline (this runs over tens of thousands of hexes): e, se, sw from the
    // offsets of the row's parity, w, nw, ne only for the coast
    const own = w.own, C = w.cols, nation = this.nationOf, st = this.stateOf;
    for (let r = rr0; r <= rr1; r++) {
      const y = w.cy(r), d = r & 1 ? NBO : NBE, row = r * C;
      for (let c = cc0; c <= cc1; c++) {
        const cw = ((c % C) + C) % C, i = row + cw, p = own[i];
        if (p === WATER) continue;
        const x = w.cx(c, r);
        for (let q = 0; q < 6; q++) {
          const rr = r + d[q][1];
          if (rr < 0 || rr >= w.rows) continue;
          let nc = cw + d[q][0];
          if (nc < 0) nc += C; else if (nc >= C) nc -= C;
          const o = own[rr * C + nc];
          let path: Path2D | null = null;
          if (o === WATER) path = coast;
          else if (q < 3) path = o === p ? null : nation[o] !== nation[p] ? nationP : st[o] !== st[p] ? state : prov;
          if (!path) continue;
          const ax = x + cs[q][0], ay = y + cs[q][1], bx = x + cs[q + 1][0], by = y + cs[q + 1][1];
          path.moveTo(ax, ay); path.lineTo(bx, by);
          if (path === nationP) {
            const mx = (ax + bx) / 2, my = (ay + by) / 2;
            this.band(bands, nation[p], ax, ay, bx, by, x, y, off);
            this.band(bands, nation[o], ax, ay, bx, by, 2 * mx - x, 2 * my - y, off);
          }
        }
      }
    }
    this.gridOverLand(ctx, view, 0.1 + 0.1 * Math.min(1, (hexPx - GRID_PX) / 4), mix, tint);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(20,26,36,.45)"; ctx.lineWidth = 1 / k; ctx.stroke(prov);
    ctx.strokeStyle = "rgba(150,205,225,.25)"; ctx.lineWidth = 6 / k; ctx.stroke(coast);
    ctx.strokeStyle = "rgba(225,236,240,.7)"; ctx.lineWidth = 1.1 / k; ctx.stroke(coast);
    ctx.strokeStyle = "rgba(14,16,22,.75)"; ctx.lineWidth = 2 / k; ctx.stroke(state);
    this.drawBorder(ctx, bands, nationP, k, bandPx, corePx);
  }
  // the hex grid, as a repeating pattern (one hex wide, two rows tall) laid over everything, then the
  // sea drawn again on top without its spill onto the land, so the grid is left only on the land.
  // stroking every hex edge separately costs the gpu far more
  private gridTile: { k: number; pat: CanvasPattern | null } = { k: 0, pat: null };
  private gridOverLand(ctx: CanvasRenderingContext2D, view: number[], alpha: number, mix: number, tint: number) {
    const w = this.w, scale = ctx.getTransform().a; // device pixels per map unit
    if (this.gridTile.k !== scale) {
      const tw = Math.max(4, Math.round(w.hw * scale)), th = Math.max(4, Math.round(2 * w.rh * scale));
      const t = document.createElement("canvas");
      t.width = tw; t.height = th;
      const g = t.getContext("2d")!, sx = tw / w.hw, sy = th / (2 * w.rh);
      g.setTransform(sx, 0, 0, sy, 0, 0);
      g.strokeStyle = "#000"; g.lineWidth = 1 / scale;
      // every hex touching the tile, so it repeats without seams: even rows centered on half hexes,
      // odd rows (shifted half a hex) on whole ones
      for (const [hx, hy] of [[-1, 0], [0, 0], [1, 0], [-0.5, 1], [0.5, 1], [1.5, 1], [-1, 2], [0, 2], [1, 2], [-0.5, -1], [0.5, -1], [1.5, -1]]) {
        const x = (hx + 0.5) * w.hw, y = w.r + hy * w.rh;
        g.beginPath();
        for (let q = 0; q < 6; q++) { const a = -Math.PI / 6 + (q * Math.PI) / 3, px = x + Math.cos(a) * w.r, py = y + Math.sin(a) * w.r; if (q) g.lineTo(px, py); else g.moveTo(px, py); }
        g.closePath(); g.stroke();
      }
      const pat = ctx.createPattern(t, "repeat");
      pat?.setTransform(new DOMMatrix().scale(1 / sx, 1 / sy));
      this.gridTile = { k: scale, pat };
    }
    const pat = this.gridTile.pat;
    if (!pat) return;
    ctx.save();
    // the pattern's origin on the grid's origin (x0 and the top of the first row)
    ctx.translate(w.x0, w.y0);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pat;
    ctx.fillRect(view[0] - w.x0, view[1] - w.y0, view[2] - view[0], view[3] - view[1]);
    ctx.restore();
    // the sea again, terrain colors then the map mode's faded on top, as underneath
    this.images(ctx, view, "wnt", mix);
    if (tint > 0) this.images(ctx, view, "wn", mix, tint);
  }
  // a sprite on a hex middle, scaled so its hex is the grid's hex
  drawSprite(ctx: CanvasRenderingContext2D, name: string, x: number, y: number) {
    const s = sprite(name, this.base, this.redraw);
    if (!s) return;
    // the size version nearest the hex's real size in device pixels, so it scales down cleanly
    const dev = this.w.hw * ctx.getTransform().a;
    const src = dev <= 32 ? s[0] : dev <= 96 ? s[1] : dev <= 260 ? s[2] : s[3], q = this.w.hw / SPR.hexW;
    ctx.drawImage(src, x - SPR.cx * q, y - SPR.cy * q, SPR.w * q, SPR.h * q);
  }
  // paper grain, so flat color never looks flat (256 px over 8 hexes, in map units)
  private overlay(ctx: CanvasRenderingContext2D, view: number[], alpha: number) {
    if (!this.grain) return;
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.grain;
    ctx.fillRect(view[0], view[1], view[2] - view[0], view[3] - view[1]);
    ctx.restore();
  }
}

function makeGrain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const s = 256, c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = "#808080"; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) {
    const v = rnd(), x = rnd() * s, y = rnd() * s, r = 1 + rnd() * 5;
    g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.03 + rnd() * 0.05})` : `rgba(255,255,255,${0.03 + rnd() * 0.05})`;
    const rot = rnd() * 3;
    for (const [dx, dy] of [[0, 0], [s, 0], [0, s], [-s, 0], [0, -s]]) { g.beginPath(); g.ellipse(x + dx, y + dy, r * 1.6, r, rot, 0, 7); g.fill(); }
  }
  const pat = ctx.createPattern(c, "repeat");
  pat?.setTransform(new DOMMatrix().scale(6 / s));
  return pat;
}

// "#rrggbb", "rgb(...)" or any css color to rgb, through a canvas (remembered)
const parsed = new Map<string, RGB>();
let probe: CanvasRenderingContext2D | null = null;
export function rgbOf(css: string): RGB {
  const hit = parsed.get(css);
  if (hit) return hit;
  probe ??= document.createElement("canvas").getContext("2d")!;
  probe.fillStyle = "#000";
  probe.fillStyle = css;
  const v = String(probe.fillStyle);
  let out: RGB = [94, 134, 174];
  if (v.startsWith("#")) out = [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  else { const m = v.match(/[\d.]+/g); if (m) out = [+m[0], +m[1], +m[2]]; }
  parsed.set(css, out);
  return out;
}
