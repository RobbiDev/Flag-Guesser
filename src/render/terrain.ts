// painted terrain under the map, like hoi4. north america gets real looking land: green east, wheat
// plains, dry west, desert southwest, rock and snow on the mountains, dark forests and hill shading.
// it's made in square tiles at the detail the zoom needs and cached. the political colors then go on
// top see-through, so you see the land under them. render only, never the sim.

import { clamp01, fbm, hash, noise, project, unproject } from "./geo";

const PX = 192; // pixels per tile
const MAX_TILES = 420;
const RAD = Math.PI / 180, S = 320;
// the whole world from the antarctic coast to the arctic
const NA = (() => { const [x0, y1] = project([-180, -58]), [x1, y0] = project([180, 84]); return { x0, y0, x1, y1 }; })();
type RGB = [number, number, number];
const lerpC = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const FIELDS: RGB[] = [[142, 150, 82], [160, 150, 88], [124, 140, 72], [168, 158, 100], [136, 124, 80], [114, 134, 68], [152, 146, 84]];
const C: Record<string, RGB> = {
  lush: [104, 128, 72], forest: [66, 92, 52], plains: [150, 146, 92], wheat: [170, 154, 98], dry: [168, 142, 98], desert: [196, 168, 122],
  rock: [112, 98, 80], snow: [226, 226, 222], boreal: [70, 92, 66], tundra: [140, 136, 112], swamp: [88, 108, 70],
};
const gauss = (d: number, r: number) => Math.exp(-(d * d) / (r * r));

// the world's big mountain ranges as lines: [lon, lat] points, half width in degrees, height 0 to 1
const RANGES: Array<[Array<[number, number]>, number, number]> = [
  [[[-68, -55], [-71, -40], [-70, -30], [-69, -18], [-75, -8], [-78, 0], [-76, 6], [-73, 10]], 2.2, 0.95], // andes
  [[[-105, 19], [-104, 23], [-107, 28], [-109, 31]], 1.6, 0.6], // sierra madre occidental
  [[[-99, 19], [-100, 23], [-101, 26]], 1.2, 0.45], // sierra madre oriental
  [[[-115, 49], [-120, 53], [-126, 57], [-132, 60], [-140, 61], [-150, 63], [-153, 60]], 2.4, 0.8], // canadian rockies, alaska
  [[[6, 44], [8, 46], [11, 47], [14, 47]], 1.2, 0.8], // alps
  [[[-1, 42.8], [2, 42.6]], 0.8, 0.55], // pyrenees
  [[[6, 59], [8, 62], [13, 65], [17, 68], [20, 69.5]], 1.6, 0.5], // scandinavia
  [[[14, 49], [19, 49.5], [24, 48], [26, 46], [23, 45]], 1.0, 0.4], // carpathians
  [[[40, 43.5], [44, 42.5], [48, 41]], 1.0, 0.75], // caucasus
  [[[59, 51], [59, 56], [60, 61], [63, 66]], 1.3, 0.35], // urals
  [[[44, 37], [48, 34], [52, 31], [56, 28]], 1.6, 0.6], // zagros
  [[[-8, 31], [-4, 32.5], [1, 34], [6, 35.5]], 1.4, 0.5], // atlas
  [[[68, 36], [72, 35], [77, 34], [82, 30.5], [87, 28], [92, 28], [96, 28.5]], 2.2, 1.0], // himalaya and hindu kush
  [[[80, 35.5], [86, 35.8], [92, 34], [98, 33]], 3.0, 0.8], // tibet
  [[[71, 41], [76, 42], [82, 43], [88, 43]], 1.8, 0.7], // tian shan
  [[[98, 25], [99, 20], [99, 15]], 1.4, 0.45], // burma hills
  [[[37, 13], [39, 9], [38, 6]], 2.0, 0.55], // ethiopia
  [[[29, -26], [30, -29], [27, -32]], 1.2, 0.4], // drakensberg
  [[[146, -38], [149, -33], [151, -28], [146, -18]], 1.4, 0.35], // great dividing range
  [[[136, 35], [138, 36], [140, 38], [141, 40]], 0.9, 0.55], // japan
  [[[100, 50], [104, 51], [110, 52]], 2.0, 0.45], // sayan and baikal
];
function rangeHeight(lon: number, lat: number) {
  let h = 0;
  for (const [pts, w, top] of RANGES) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      if (lon < Math.min(ax, bx) - w * 3 || lon > Math.max(ax, bx) + w * 3 || lat < Math.min(ay, by) - w * 3 || lat > Math.max(ay, by) + w * 3) continue;
      const dx = bx - ax, dy = by - ay, t = clamp01(((lon - ax) * dx + (lat - ay) * dy) / (dx * dx + dy * dy));
      const d = Math.hypot(lon - (ax + dx * t), lat - (ay + dy * t));
      h = Math.max(h, gauss(d, w) * top);
    }
  }
  return h;
}

// rough height of the land 0 to 1: rockies, sierra, appalachians and the high plains in the us, the big
// ranges everywhere else. the edges ramp smoothly (hard cutoffs made bright lines across the shading)
export function elevation(lon: number, lat: number): number {
  const rough = 0.45 + fbm(lon / 1.3, lat / 1.3, 12) * 0.75;
  const world = rangeHeight(lon + (fbm(lat / 2.5, lon / 2.5, 11) - 0.5) * 1.2, lat) * rough;
  const base = world + (fbm(lon / 3, lat / 3, 3) - 0.5) * 0.25 + 0.1;
  // the hand-made us relief fades in across a few degrees, so there's no seam at its edges
  const w = clamp01((54 - lat) / 4) * clamp01((lat - 18) / 4) * clamp01((lon + 132) / 4) * clamp01((-58 - lon) / 4);
  if (w <= 0) return clamp01(base);
  return clamp01(Math.max(world, base + (usElevation(lon, lat) - base) * w));
}
function usElevation(lon: number, lat: number): number {
  const wob = (fbm(lat / 2.5, lon / 2.5, 11) - 0.5) * 5;
  const rough = 0.45 + fbm(lon / 1.3, lat / 1.3, 12) * 0.75;
  const rockies = gauss(lon + 108 + wob, 3.6) * (0.4 + 0.6 * clamp01((lat - 29) / 4) * clamp01((52 - lat) / 4)) * rough;
  const sierra = gauss(lon + 120.5 + wob * 0.4, 1.8) * (0.2 + 0.55 * clamp01((lat - 33) / 4) * clamp01((51 - lat) / 4)) * rough;
  const t = clamp01((lon + 84) / 11);
  const appalachian = gauss(lat - (34 + t * 10), 1.6) * 0.45 * clamp01((lon + 87) / 3) * clamp01((-70 - lon) / 3);
  const plains = clamp01((-95 - lon) / 12) * 0.3;
  return clamp01(rockies * 0.8 + sierra + appalachian + plains + (fbm(lon / 3, lat / 3, 3) - 0.5) * 0.25);
}

// how high the land is, with ridged noise in the mountains so they have ridgelines, not soft lumps
function relief(lon: number, lat: number) {
  const e = elevation(lon, lat);
  const ridge = 1 - Math.abs(noise(lon * 2.6, lat * 2.6, 31) * 2 - 1), ridge2 = 1 - Math.abs(noise(lon * 7, lat * 7, 35) * 2 - 1);
  const m = clamp01((e - 0.2) * 2);
  return e * (0.8 + m * (ridge * 0.26 + ridge2 * 0.05)) + (noise(lon * 14, lat * 14, 33) - 0.5) * 0.02 * (0.2 + e);
}

// deserts as soft blobs: [lon, lat, radius lon, radius lat]
const DESERTS: Array<[number, number, number, number]> = [
  [10, 23, 22, 8], [45, 22, 10, 7], [57, 28, 8, 5], [65, 30, 7, 4], [104, 42, 14, 4], [82, 39, 7, 3], [133, -25, 13, 7], [20, -23, 6, 5], [-70, -24, 3, 6], [-114, 33, 6, 4], [-104, 29, 4, 4],
];
const blob = (lon: number, lat: number, [x, y, rx, ry]: [number, number, number, number]) => clamp01(1.4 - Math.hypot((lon - x) / rx, (lat - y) / ry));
// the world outside north america: biomes by latitude, deserts, rain forest along the equator
function worldColor(lon: number, lat: number, e: number): { c: RGB; forest: number; farm: number } {
  const a = Math.abs(lat), n = (fbm(lon / 4, lat / 4, 41) - 0.5) * 0.35;
  const desert = Math.min(1, DESERTS.reduce((m, d) => Math.max(m, blob(lon, lat, d)), 0) * 1.3 + n * 0.5);
  const tropic = clamp01(1 - a / 13) * (1 - desert);
  let c = lerpC(C.plains, C.lush, clamp01(0.55 + n));
  c = lerpC(c, C.dry, clamp01((desert - 0.2) * 1.6) * 0.6);
  c = lerpC(c, C.desert, clamp01((desert - 0.45) * 2));
  c = lerpC(c, [58, 96, 50], tropic * 0.85);
  const f = fbm(lon * 1.1, lat * 1.1, 47) + tropic * 0.4 + (a > 48 ? 0.15 : 0);
  const forest = desert < 0.3 ? clamp01((f - 0.62) * 4) : 0;
  c = lerpC(c, C.forest, forest);
  if (a > 52) c = lerpC(c, C.boreal, clamp01((a - 52) / 5));
  if (a > 64) c = lerpC(c, C.tundra, clamp01((a - 64) / 5));
  c = lerpC(c, C.rock, clamp01((e - 0.45) * 2.6) * 0.85);
  c = lerpC(c, C.snow, clamp01((e - 0.9) * 6) * 0.8);
  if (a > 70) c = lerpC(c, C.snow, clamp01((a - 70) / 8) * 0.7);
  const scrub = 1 + (noise(lon * 30, lat * 30, 61) - 0.5) * 0.14 * desert;
  c = [c[0] * scrub, c[1] * scrub, c[2] * scrub];
  return { c, forest, farm: clamp01(1 - forest * 1.5) * clamp01(1 - desert * 2) * clamp01(1 - tropic) * clamp01(1 - (e - 0.3) * 4) * (a < 55 ? 0.8 : 0) };
}

// north america has its own hand-tuned colors; they blend into the world's over a few degrees
function landColor(lon: number, lat: number, e: number): { c: RGB; forest: number; farm: number } {
  const t = clamp01((lat - 12) / 4) * clamp01((-50 - lon) / 4) * clamp01((lon + 172) / 4);
  if (t <= 0) return worldColor(lon, lat, e);
  const na = naColor(lon, lat, e);
  if (t >= 1) return na;
  const w = worldColor(lon, lat, e);
  return { c: lerpC(w.c, na.c, t), forest: w.forest + (na.forest - w.forest) * t, farm: w.farm + (na.farm - w.farm) * t };
}
function naColor(lon: number, lat: number, e: number): { c: RGB; forest: number; farm: number } {
  // wet in the east and up the pacific coast, dry across the west
  const wet = clamp01((lon + 103) / 9) * 0.85 + clamp01((-121 - lon) / 3) * clamp01((lat - 41) / 3) + (fbm(lon / 4, lat / 4, 41) - 0.5) * 0.35;
  const desert = clamp01((37 - lat) / 4) * clamp01((-104 - lon) / 6) * clamp01((lon + 121) / 4);
  let c = lerpC(C.dry, C.plains, clamp01(wet * 1.4));
  c = lerpC(c, C.lush, clamp01((wet - 0.55) * 2.4));
  const belt = clamp01(1 - Math.abs(lon + 98) / 5) * clamp01(1 - Math.abs(lat - 42) / 7);
  c = lerpC(c, C.wheat, belt * 0.4);
  c = lerpC(c, C.desert, desert * 0.9);
  // california: the central valley is farmland
  const valley = clamp01(1 - Math.abs(lon + 120.6 + (lat - 37) * 0.45) / 0.9) * clamp01((40.5 - lat) / 1.2) * clamp01((lat - 35) / 1);
  c = lerpC(c, C.plains, valley * 0.85);
  // forests: patchy in the east and north, thick in the pacific northwest
  const f = fbm(lon * 1.1, lat * 1.1, 47) + (lat > 44 ? 0.12 : 0) + clamp01((-121 - lon) / 3) * clamp01((lat - 41) / 3) * 0.35 + (lon > -90 && lat > 32 ? 0.06 : 0);
  const forest = wet > 0.45 ? clamp01((f - 0.6) * 4) : 0;
  c = lerpC(c, C.forest, forest);
  if (lat < 31.5 && lon > -92) c = lerpC(c, C.swamp, 0.3);
  // canada: boreal forest, then tundra up north
  if (lat > 50) c = lerpC(c, C.boreal, clamp01((lat - 50) / 4));
  if (lat > 60) c = lerpC(c, C.tundra, clamp01((lat - 60) / 5));
  // mountains: rock, then a little snow on the highest peaks
  c = lerpC(c, C.rock, clamp01((e - 0.45) * 2.6) * 0.85);
  c = lerpC(c, C.snow, clamp01((e - 0.95) * 6) * clamp01((lat - 36) / 6) * 0.8);
  const scrub = 1 + (noise(lon * 30, lat * 30, 61) - 0.5) * 0.16 * (1 - clamp01(wet * 1.6));
  c = [c[0] * scrub, c[1] * scrub, c[2] * scrub];
  const farm = clamp01(1 - forest * 1.5) * clamp01(1 - (e - 0.3) * 4) * clamp01(1 - desert * 2) * clamp01((wet + 0.2) * 1.6 + valley) * (lat < 50 ? 1 : 0);
  return { c, forest, farm };
}

function makeTile(lv: number, ix: number, iy: number, mask: Path2D): HTMLCanvasElement {
  const T = 2 ** lv, n = PX, x0 = ix * T, y0 = iy * T, d = T / n;
  const cv = document.createElement("canvas");
  cv.width = n;
  cv.height = n;
  const g = cv.getContext("2d")!;
  const img = g.createImageData(n, n), px = img.data;
  // height on a grid one pixel bigger than the tile, for the shading
  const H = new Float32Array((n + 2) * (n + 2));
  const LL = new Float32Array(n * n * 2);
  for (let j = -1; j <= n; j++) {
    const [, lat] = unproject([0, y0 + (j + 0.5) * d]);
    for (let i = -1; i <= n; i++) {
      const [lon] = unproject([x0 + (i + 0.5) * d, 0]);
      H[(j + 1) * (n + 2) + i + 1] = relief(lon, lat);
      if (i >= 0 && j >= 0 && i < n && j < n) { LL[(j * n + i) * 2] = lon; LL[(j * n + i) * 2 + 1] = lat; }
    }
  }
  const zs = (1 / Math.max(0.15, d)) * 0.9; // steeper shading zoomed out, so mountains still read
  const detail = clamp01((0.03 * RAD * S / d - 3) / 8); // fade fields in once a field is a few pixels wide
  let p = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j + 1) * (n + 2) + i + 1, e = H[k];
    const dx = H[k + 1] - H[k - 1], dy = H[k + n + 2] - H[k - n - 2];
    const shade = 1 + (-dx * 0.75 - dy * 0.65) * zs * 3.4; // light from the upper left
    const lon = LL[p * 2], lat = LL[p * 2 + 1];
    const { c, forest, farm } = landColor(lon, lat, e);
    if (detail > 0) {
      if (farm > 0.05) {
        // fields: a half mile grid, some pairs merged into long fields, each with its own crop and rows
        const fx = lon / 0.03, fy = lat / 0.0225, cx = Math.floor(fx), cy = Math.floor(fy);
        const wide = hash(cx >> 1, cy, 19) < 0.5, gx = wide ? cx >> 1 : cx, h = hash(gx * 3 + (wide ? 1 : 0), cy, 9);
        const crop = FIELDS[Math.floor(h * FIELDS.length)];
        const lx = wide ? fx / 2 - gx : fx - cx, edge = Math.min(lx, 1 - lx, fy - cy, 1 - (fy - cy));
        const rows = 1 + (Math.sin((h > 0.5 ? fx : fy) * 40) * 0.5 + 0.5) * 0.05;
        const t = farm * detail * 0.3;
        c[0] += (crop[0] * rows - c[0]) * t; c[1] += (crop[1] * rows - c[1]) * t; c[2] += (crop[2] * rows - c[2]) * t;
        if (edge < 0.035) { const k2 = 1 - 0.07 * farm * detail; c[0] *= k2; c[1] *= k2; c[2] *= k2; }
      }
      if (forest > 0.05) { const sp = 1 + (noise(lon * 70, lat * 70, 51) - 0.5) * 0.45 * forest * detail; c[0] *= sp; c[1] *= sp; c[2] *= sp; }
    }
    const grain = 1 + (hash((x0 / d + i) | 0, (y0 / d + j) | 0, 5) - 0.5) * 0.06;
    const s = Math.max(0.55, Math.min(1.35, shade)) * grain;
    px[p * 4] = c[0] * s; px[p * 4 + 1] = c[1] * s; px[p * 4 + 2] = c[2] * s; px[p * 4 + 3] = 255;
    p++;
  }
  g.putImageData(img, 0, 0);
  // cut the land to the real coastlines (counties, not the us outline, so the great lakes stay water)
  g.globalCompositeOperation = "destination-in";
  g.setTransform(n / T, 0, 0, n / T, -x0 * (n / T), -y0 * (n / T));
  g.fillStyle = "#000";
  g.fill(mask);
  return cv;
}

// how see-through the political colors are: solid zoomed out like hoi4, the land shows as you zoom in
export function politicalAlpha(k: number) {
  return k < 2.6 ? 0.78 : k > 9 ? 0.16 : 0.78 - ((k - 2.6) / 6.4) * 0.62;
}

export class Terrain {
  private cache = new Map<string, HTMLCanvasElement>();
  constructor(private mask: Path2D) {}
  private make(lv: number, ix: number, iy: number) {
    const t = makeTile(lv, ix, iy, this.mask);
    this.cache.set(`${lv}:${ix}:${iy}`, t);
    return t;
  }
  // draws the tiles in view into ctx (already in world transform). false = more tiles still to make
  draw(ctx: CanvasRenderingContext2D, k: number, dpr: number, view: [number, number, number, number]): boolean {
    const want = Math.max(1, Math.min(7, Math.round(Math.log2(PX / (k * Math.min(dpr, 1.5))))));
    const x0 = Math.max(view[0], NA.x0), x1 = Math.min(view[2], NA.x1), y0 = Math.max(view[1], NA.y0), y1 = Math.min(view[3], NA.y1);
    if (x0 >= x1 || y0 >= y1) return true;
    let budget = 3, done = true;
    const T = 2 ** want;
    // the sharp tile where it's made, else a coarser one we already have (or can make) as a stand-in.
    // at most 3 new sharp tiles a frame, so panning stays smooth
    for (let iy = Math.floor(y0 / T); iy <= Math.floor(y1 / T); iy++) for (let ix = Math.floor(x0 / T); ix <= Math.floor(x1 / T); ix++) {
      let t = this.cache.get(`${want}:${ix}:${iy}`);
      if (!t && budget > 0) { budget--; t = this.make(want, ix, iy); }
      if (t) { ctx.drawImage(t, ix * T, iy * T, T + T / PX, T + T / PX); continue; }
      done = false;
      for (let lv = want + 1; lv <= Math.min(7, want + 3); lv++) {
        const U = 2 ** lv, jx = Math.floor((ix * T) / U), jy = Math.floor((iy * T) / U);
        const c = this.cache.get(`${lv}:${jx}:${jy}`) ?? (lv === Math.min(7, want + 3) ? this.make(lv, jx, jy) : undefined);
        if (!c) continue;
        // just the part of the coarse tile under this one
        const f = PX / U, sx = (ix * T - jx * U) * f, sy = (iy * T - jy * U) * f, sw = T * f;
        ctx.drawImage(c, sx, sy, sw, sw, ix * T, iy * T, T + T / PX, T + T / PX);
        break;
      }
    }
    if (this.cache.size > MAX_TILES) [...this.cache.keys()].slice(0, 120).forEach((key) => this.cache.delete(key));
    return done;
  }
}
