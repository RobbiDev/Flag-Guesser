// the whole world on one pointy-top hex grid (robby's full map), in our own map units (the miller
// projection of src/render/geo.ts), wrapping east to west with no seam. every hex belongs to one
// province of the war graph: a us county (our combined counties, so no city keeps hexes to itself)
// or a state or province abroad. the rest is sea. each land hex also gets a terrain and a relief
// shade, each sea hex its depth (steps from land).
//
// usage: node tools/map/bake-hexmap.mjs
//   reads public/maps/provinces.json, world-provinces.json, world1936.json, lakes.json and
//   src/scenarios/1936/theater.json
//   writes public/maps/hexmap.json (+ hexmap-own.bin.gz, hexmap-aux.bin.gz, hexmap-shade.bin.gz),
//   src/scenarios/1936/hexes.json (the us provinces' hexes, for building) and the coast flags in
//   theater.json (a province touches the water if one of its hexes has a sea neighbor)

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const topo = read("public/maps/provinces.json");
const world = read("public/maps/world-provinces.json");
const regions = read("public/maps/world1936.json").regions;
const lakes = read("public/maps/lakes.json").lakes;
const graphPath = path.join(root, "src/scenarios/1936/theater.json");
const graph = JSON.parse(fs.readFileSync(graphPath, "utf8"));

// ---------- the projection and the grid (keep in step with src/render/geo.ts and src/render/hexgrid.ts) ----------
const S = 320, TX = 1000, TY = 550 + 120, RAD = Math.PI / 180;
const project = (lon, lat) => [lon * RAD * S + TX, -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * Math.max(-89, Math.min(89, lat)) * RAD)) * S + TY];
const unproject = (x, y) => [(x - TX) / (RAD * S), (2.5 * Math.atan(Math.exp(-(y - TY) / S / 1.25)) - (5 * Math.PI) / 8) / RAD];
const WORLD_W = 2 * Math.PI * S, X0 = TX - Math.PI * S;
// how many hexes across the world. 3000 was the first grid (a 13 km hex); 1500 makes every hex twice
// as wide (robby's experiment: bigger hexes). FINE is the first grid's, so things tuned to it keep
// their real size
const FINE = 3000;
export const COLS = Number(process.env.HEX_COLS ?? 1500);
const COARSE = FINE / COLS;
const HW = WORLD_W / COLS, R = HW / Math.sqrt(3), RH = 1.5 * R;
const Y0 = project(0, 84)[1], ROWS = Math.ceil((project(0, -62)[1] - Y0) / RH);
const N = COLS * ROWS;
const cx = (c, r) => X0 + HW * (c + 0.5 + (r & 1) * 0.5), cy = (r) => Y0 + R + r * RH;
const wrap = (c) => ((c % COLS) + COLS) % COLS;
// neighbors e, se, sw, w, nw, ne (odd rows are shifted half a hex right)
const NBE = [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]], NBO = [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]];
function nbs(i) {
  const r = (i / COLS) | 0, c = i - r * COLS, d = r & 1 ? NBO : NBE, out = [];
  for (const [dc, dr] of d) { const rr = r + dr; if (rr < 0 || rr >= ROWS) { out.push(-1); continue; } out.push(rr * COLS + wrap(c + dc)); }
  return out;
}
console.log(`grid ${COLS} x ${ROWS} = ${N} hexes, ${(HW * 19.93).toFixed(1)} km across at the equator`);

// ---------- fill polygons into the grid: a hex belongs to the shape its middle is in ----------
const WATER = 0xffff;
const own = new Uint16Array(N).fill(WATER);
// rings in map units, unwrapped across the date line so they don't streak around the world
function projRing(pts) {
  const out = [];
  let prev = pts[0][0], shift = 0;
  for (const [lon, lat] of pts) {
    if (lon - prev > 180) shift -= 360; else if (prev - lon > 180) shift += 360;
    prev = lon;
    out.push(project(lon + shift, lat));
  }
  return out;
}
// even-odd scanline over all the shape's rings, one scan per hex row
function fill(rings, value, test) {
  let y0 = Infinity, y1 = -Infinity;
  for (const r of rings) for (const p of r) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const r0 = Math.max(0, Math.ceil((y0 - Y0 - R) / RH)), r1 = Math.min(ROWS - 1, Math.floor((y1 - Y0 - R) / RH));
  for (let row = r0; row <= r1; row++) {
    const y = cy(row), xs = [];
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xa, ya] = ring[j], [xb, yb] = ring[i];
      if ((ya > y) !== (yb > y)) xs.push(xa + ((y - ya) * (xb - xa)) / (yb - ya));
    }
    xs.sort((a, b) => a - b);
    const off = 0.5 + (row & 1) * 0.5;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.ceil((xs[k] - X0) / HW - off), c1 = Math.floor((xs[k + 1] - X0) / HW - off);
      for (let c = c0; c <= c1; c++) { const i = row * COLS + wrap(c); if (!test || test(own[i])) own[i] = value; }
    }
  }
}
const flat = (polys) => polys.map((f) => { const r = []; for (let i = 0; i < f.length; i += 2) r.push([f[i], f[i + 1]]); return projRing(r); });

// provinces abroad first (their index in the war graph follows the counties), then the counties on top
const offset = world.offset ?? topo.counties.length;
world.provinces.forEach((p, i) => fill(flat(p.polygons), offset + i));
const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
const ringOf = (ids) => { const out = []; for (const id of ids) { const a = id < 0 ? [...arcs[~id]].reverse() : arcs[id]; out.push(...(out.length ? a.slice(1) : a)); } return out; };
topo.counties.forEach((c, i) => fill((c.type === "Polygon" ? [c.arcs] : c.arcs).flatMap((poly) => poly.map((r) => projRing(ringOf(r)))), i));
// the big lakes are water
for (const l of lakes) fill(flat(l.polygons), WATER);

// ---------- clean up: one-hex ponds fill in, every province gets at least one hex ----------
for (let i = 0; i < N; i++) {
  if (own[i] !== WATER) continue;
  const n = nbs(i).map((j) => (j < 0 ? WATER : own[j]));
  if (n.every((o) => o !== WATER)) { const cnt = new Map(); for (const o of n) cnt.set(o, (cnt.get(o) ?? 0) + 1); own[i] = [...cnt].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; }
}
const P = graph.p.length;
const counts = new Uint32Array(P);
for (let i = 0; i < N; i++) if (own[i] !== WATER) counts[own[i]]++;
const hexAt = (x, y) => { const r = Math.round((y - Y0 - R) / RH); if (r < 0 || r >= ROWS) return -1; return r * COLS + wrap(Math.round((x - X0) / HW - 0.5 - (r & 1) * 0.5)); };
// a us province too small for a few hexes (washington, a city) gives them to the neighbor it borders
// most: no city has hexes to itself. it stays a place in the war graph, the map just doesn't show it
const MIN_US = Math.max(2, Math.round(4 / (COARSE * COARSE))), folded = [];
const hexesOf = new Map();
for (let i = 0; i < N; i++) { const o = own[i]; if (o < topo.counties.length && counts[o] < MIN_US) { let l = hexesOf.get(o); if (!l) hexesOf.set(o, (l = [])); l.push(i); } }
for (const [p, list] of hexesOf) {
  const border = new Map();
  for (const i of list) for (const j of nbs(i)) { if (j < 0) continue; const o = own[j]; if (o !== WATER && o !== p && o < topo.counties.length) border.set(o, (border.get(o) ?? 0) + 1); }
  const into = [...border].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  if (into === undefined) continue;
  for (const i of list) own[i] = into;
  counts[into] += list.length; counts[p] = 0;
  folded.push(`${graph.p[p][7]} ${graph.p[p][1]} -> ${graph.p[into][7]}`);
}
console.log(`folded ${folded.length} small us provinces: ${folded.join(", ")}`);
let rescued = 0;
for (let p = 0; p < P; p++) {
  if (counts[p] || p < topo.counties.length) continue;
  const [lon, lat] = [graph.p[p][2], graph.p[p][3]], [x, y] = project(lon, lat), home = hexAt(x, y);
  if (home < 0) continue;
  // the nearest hex that's sea, or land of a province that can spare it
  let pick = -1;
  const seen = new Set([home]);
  let ring = [home];
  for (let step = 0; step < 8 && pick < 0; step++) {
    for (const i of ring) { const o = own[i]; if (o === WATER || counts[o] > 3) { pick = i; break; } }
    if (pick >= 0) break;
    const next = [];
    for (const i of ring) for (const j of nbs(i)) if (j >= 0 && !seen.has(j)) { seen.add(j); next.push(j); }
    ring = next;
  }
  if (pick < 0) continue;
  if (own[pick] !== WATER) counts[own[pick]]--;
  own[pick] = p; counts[p] = 1; rescued++;
}

// ---------- sea depth: steps from land ----------
const depth = new Uint8Array(N);
let front = [];
for (let i = 0; i < N; i++) if (own[i] === WATER && nbs(i).some((j) => j >= 0 && own[j] !== WATER)) { depth[i] = 1; front.push(i); }
while (front.length) {
  const next = [];
  for (const i of front) for (const j of nbs(i)) if (j >= 0 && own[j] === WATER && !depth[j]) { depth[j] = Math.min(12, depth[i] + Math.round(COARSE)); next.push(j); } // the shallows stay as wide as they were
  front = next;
}
for (let i = 0; i < N; i++) if (own[i] === WATER && !depth[i]) depth[i] = 12;

// ---------- terrain: a rough model of the world's mountains and climate ----------
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function noise(x, y, s) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, y, s) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.15;
const c01 = (v) => Math.max(0, Math.min(1, v)), gauss = (d, r) => Math.exp(-(d * d) / (r * r));
// mountain ranges as lines [lon, lat, ...], each with a width (degrees) and a height 0 to 1
const RANGES = [
  [[-150, 63, -141, 61, -135, 59, -128, 55, -122, 50, -116, 46, -111, 43, -107, 39, -106, 35, -108, 31], 3.4, 0.85], // rockies
  [[-123, 49, -121.5, 46, -121.8, 42, -120.5, 39, -118.5, 36.5], 1.5, 0.75], // cascades, sierra
  [[-84, 34.5, -82, 36, -80, 37.5, -78, 39.5, -75.5, 41.5, -72.5, 44], 1.4, 0.4], // appalachians
  [[-107, 28, -104.5, 24, -102, 21], 1.6, 0.6], [[-100, 24, -98.5, 20.5, -97, 18.5], 1.0, 0.55], [[-92, 16.5, -88, 14.5, -85, 13], 1.0, 0.5], // sierra madres, central america
  [[-75, 10, -77, 4, -78.5, -2, -76, -10, -70, -17, -68.5, -23, -70, -30, -70.5, -37, -72, -45, -73.5, -52], 2.0, 0.95], // andes
  [[-44, -20, -42, -15], 2.5, 0.35], [[-61, 7, -64, 5], 2.0, 0.35], // brazilian and guiana highlands
  [[-1, 43, 2, 42.7], 1.0, 0.6], [[5.5, 44.5, 7, 46, 10, 46.5, 13, 47, 15.5, 47.3], 1.2, 0.85], [[17, 49, 22, 48.8, 25, 47.5, 26, 45.5, 23, 45.3], 1.1, 0.5], // pyrenees, alps, carpathians
  [[15.5, 44, 19, 42, 21, 40], 1.2, 0.45], [[8, 44.5, 11, 43.5, 13.5, 42, 16, 40], 0.9, 0.45], [[6, 62, 9, 63.5, 13, 66, 17, 68.5, 20, 69.5], 2.0, 0.5], // dinarics, apennines, scandes
  [[40, 43.5, 44, 42.5, 48, 41.5], 1.3, 0.8], [[59, 51, 59.5, 56, 59.5, 61, 60.5, 66], 1.4, 0.4], // caucasus, urals
  [[30, 37.5, 35, 38, 40, 39.5, 43, 39.5], 2.4, 0.55], [[45, 36, 50, 32, 54, 29.5, 57, 27.5], 2.2, 0.6], [[61, 35, 66, 35.5, 70, 36], 2.0, 0.8], // anatolia, zagros, hindu kush
  [[72, 35.5, 76, 34, 80, 31, 84, 28.8, 88, 27.8, 92, 28, 96, 28.8], 2.4, 1.0], [[78, 34, 84, 33, 90, 32.5, 96, 33, 100, 34], 5.0, 0.85], // himalaya, tibet
  [[71, 41.5, 76, 42, 80, 42.5, 85, 43.5, 90, 43.5], 1.6, 0.75], [[86, 49.5, 89, 49, 93, 47.5, 98, 46.5], 1.6, 0.6], [[97, 26, 99, 22, 99, 17], 1.4, 0.5], // tian shan, altai, burmese hills
  [[103, 52, 108, 54, 112, 56, 120, 57, 130, 58, 140, 60, 150, 62, 160, 65], 2.2, 0.45], [[115, 40, 115, 45, 120, 50], 1.4, 0.35], // siberian ranges, greater khingan
  [[136, 35, 138, 36.5, 140, 39, 141, 42.5, 143, 43.5], 0.9, 0.55], [[-8, 31, -4, 32.5, 0, 33.5, 4, 35, 8, 36], 1.4, 0.55], // japan, atlas
  [[37, 15, 38.5, 11, 39.5, 7, 37.5, 3], 2.3, 0.65], [[36, -3, 35, -8, 34, -12], 1.8, 0.45], [[27, -29, 29.5, -31, 30.5, -28.5], 1.2, 0.5], // ethiopia, rift, drakensberg
  [[145, -16, 147, -21, 150, -26, 151.5, -31, 149, -36], 1.5, 0.35], [[168, -45.5, 171, -43.5, 173.5, -41.5], 1.0, 0.6], [[-48, 62, -40, 66, -35, 71, -38, 76], 3, 0.6], // australia, new zealand, greenland
];
function lineDist(lon, lat, pts) {
  let best = Infinity;
  const k = Math.cos(lat * RAD);
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i] * k, ay = pts[i + 1], bx = pts[i + 2] * k, by = pts[i + 3], px = lon * k, py = lat;
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return best;
}
function elevation(lon, lat) {
  const wob = (fbm(lat / 2.5, lon / 2.5, 11) - 0.5) * 1.6, rough = 0.45 + fbm(lon / 1.3, lat / 1.3, 12) * 0.75;
  let e = 0;
  for (const [pts, w, h] of RANGES) { const d = lineDist(lon, lat, pts) + wob * 0.3; if (d < w * 3) e = Math.max(e, gauss(d, w) * h * rough); }
  const plains = c01((-95 - lon) / 12) * 0.3 * c01((lat - 26) / 4) * c01((62 - lat) / 6) * (lon < -60 ? 1 : 0);
  return c01(e + plains + (fbm(lon / 3, lat / 3, 3) - 0.5) * 0.25);
}
const TER = ["", "grass", "forest", "pine", "hills", "mountain", "fields", "marsh", "desert", "scrub", "peaks", "tundra", "jungle", "ice"], T = Object.fromEntries(TER.map((t, i) => [t, i]));
const box = (lon, lat, a, b, c, d) => lon >= a && lon <= b && lat >= c && lat <= d;
// how dry a place is, 0 wet to 1 desert: the big deserts by hand, then the rain shadows
function dryness(lon, lat) {
  let d = 0;
  // warp the point so the edges wander instead of running along lines of longitude and latitude
  const wl = lon + (fbm(lon / 6, lat / 6, 61) - 0.5) * 14, wa = lat + (fbm(lat / 6, lon / 6, 62) - 0.5) * 9;
  const soft = (a, b, c, e, f = 3) => c01(Math.min(wl - a, b - wl, wa - c, e - wa) / (f * 1.8) + 0.4);
  d = Math.max(d, soft(-17, 33, 15, 31, 4), soft(34, 60, 13, 32, 3), soft(55, 72, 24, 38, 3), soft(69, 76, 23, 30, 2), soft(76, 92, 36, 42, 2.5), soft(90, 115, 39, 47, 3));
  d = Math.max(d, soft(115, 140, -31, -20, 3) * 0.95, soft(11, 25, -30, -17, 2.5), soft(-72, -68, -28, -16, 1.2), soft(-70, -63, -50, -38, 2) * 0.7, soft(-118, -104, 25, 37, 2.5) * 0.8, soft(50, 68, 38, 48, 3) * 0.7);
  return d;
}
// north america uses the full map demo's own model, tuned by hand for it
function elevNA(lon, lat) { const wob = (fbm(lat / 2.5, lon / 2.5, 11) - 0.5) * 5, rough = 0.45 + fbm(lon / 1.3, lat / 1.3, 12) * 0.75;
  const ax = lat < 49 ? -108 : -108 - (lat - 49) * 2.5, cx2 = lat < 49 ? -120.5 : -121.5 - (lat - 49) * 2.2;
  const rockies = gauss(lon - ax + wob, 3.6) * (0.4 + 0.6 * c01((lat - 29) / 4) * c01((68 - lat) / 4)) * rough, sierra = gauss(lon - cx2 + wob * 0.4, 1.8) * (0.2 + 0.55 * c01((lat - 33) / 4) * c01((64 - lat) / 4)) * rough;
  const t = c01((lon + 84) / 11), app = gauss(lat - (34 + t * 10), 1.6) * 0.45 * c01((lon + 87) / 3) * c01((-70 - lon) / 3), plains = c01((-95 - lon) / 12) * 0.3 * c01((lat - 26) / 4) * c01((62 - lat) / 6);
  const smo = gauss(lon - (-104 - (lat - 22) * 0.48) + wob * 0.3, 1.5) * 0.7 * c01((lat - 17) / 2) * c01((32 - lat) / 2) * rough, sme = gauss(lon - (-99.3 - (lat - 20) * 0.22) + wob * 0.3, 1.0) * 0.6 * c01((lat - 17) / 2) * c01((27 - lat) / 2) * rough;
  const ca = gauss(lat - (15.5 - (lon + 92) * 0.72), 1.1) * 0.6 * c01((lon + 94) / 2) * c01((-77 - lon) / 2) * rough;
  return c01(rockies * 0.8 + sierra + app + plains + smo + sme + ca + (fbm(lon / 3, lat / 3, 3) - 0.5) * 0.25); }
const inNA = (lon, lat) => lon > -170 && lon < -52 && lat > 8.5 && lat < 72;
const reliefAt = (lon, lat) => { const e = inNA(lon, lat) ? elevNA(lon, lat) : elevation(lon, lat), ridge = 1 - Math.abs(noise(lon * 2.6, lat * 2.6, 31) * 2 - 1), m = c01((e - 0.2) * 2); return e * (0.8 + m * ridge * 0.3); };
function terrainNA(lon, lat, e, us, coast, n2) {
  const wet = c01((lon + 103) / 9) * 0.85 + c01((-121 - lon) / 3) * c01((lat - 41) / 3) + (fbm(lon / 4, lat / 4, 41) - 0.5) * 0.35, desert = c01((37 - lat) / 4) * c01((-104 - lon) / 6) * c01((lon + 121) / 4);
  const f = fbm(lon * 1.1, lat * 1.1, 47) + (lat > 44 ? 0.12 : 0) + c01((-121 - lon) / 3) * c01((lat - 41) / 3) * 0.35 + (lon > -90 && lat > 32 ? 0.06 : 0), forest = wet > 0.45 ? c01((f - 0.47 + (lon > -95 ? 0.07 : 0)) * 4) : 0;
  const valley = c01(1 - Math.abs(lon + 120.6 + (lat - 37) * 0.45) / 0.9) * c01((40.5 - lat) / 1.2) * c01((lat - 35) / 1), belt = c01(1 - Math.abs(lon + 92) / 9) * c01(1 - Math.abs(lat - 41.5) / 5.5), delta = c01(1 - Math.abs(lon + 90.8) / 1.2) * c01((37 - lat) / 2);
  const east = lon > -95 && lat > 24;
  if (lat > 69.5 + n2 * 2) return "ice";
  if (lat > 58 + n2 * 5 && e < 0.55) return lat > 63 + n2 * 4 ? "tundra" : "pine";
  if (lat > 50 && e < 0.5) return forest > 0.2 || lon > -100 || lon < -118 ? "pine" : n2 > 0.5 ? "fields" : "grass";
  if (lat < 23.5 && lon > -100 || lat < 20) return e > 0.45 ? "mountain" : e > 0.3 ? "hills" : n2 > 0.4 ? "jungle" : n2 > 0.3 ? "fields" : "grass";
  if (!us && lat < 32 && lon < -97) return e > 0.5 ? "peaks" : e > 0.38 ? "hills" : lat > 24 && lon < -100 ? (n2 > 0.55 ? "scrub" : "desert") : "scrub";
  if (east ? e > 0.3 : e > 0.6) return east ? "mountain" : "peaks";
  if (!east && e > 0.5) return wet > 0.5 ? "mountain" : "hills";
  if (east ? e > 0.21 : e > 0.45 && n2 > 0.45) return "hills";
  if (valley > 0.5) return "fields";
  if (desert > 0.35) return "desert";
  if (wet < 0.32) return "scrub";
  if (lat < 31.3 && lon > -92.5 && n2 > 0.52 || coast && lat < 37 && lon > -98 && rnd() < 0.3) return "marsh";
  if (forest > 0.5) return lat > 44 || lon < -110 || lat < 33.5 && n2 > 0.5 ? "pine" : "forest";
  if ((belt > 0.25 || delta > 0.4) && n2 > 0.36 || wet > 0.4 && n2 > 0.62) return "fields";
  return "grass";
}
const terr = new Uint8Array(N), vari = new Uint8Array(N), shade = new Uint8Array(N);
let seed = 777; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < N; i++) {
  if (own[i] === WATER) continue;
  const r = (i / COLS) | 0, c = i - r * COLS, [lon, lat] = unproject(cx(c, r), cy(r)), e = reliefAt(lon, lat);
  shade[i] = Math.max(0, Math.min(255, Math.round(128 + (reliefAt(lon - 0.12, lat + 0.08) - reliefAt(lon + 0.12, lat - 0.08)) * 560 + (fbm(lon * 0.9, lat * 0.9, 91) - 0.5) * 60 + (noise(lon * 9, lat * 9, 93) - 0.5) * 16)));
  vari[i] = Math.floor(rnd() * 3);
  const n2 = fbm(lon * 3, lat * 3, 71), dry = dryness(lon, lat), alat = Math.abs(lat);
  const coast = nbs(i).some((j) => j >= 0 && own[j] === WATER);
  // greenland is denmark's, out past the canadian islands
  const greenland = graph.p[own[i]][0] === "DEN" && lon < -10;
  const us = own[i] < topo.counties.length || graph.p[own[i]][0] === "USA";
  let t;
  // climate lines wander: the rules read a warped spot, so no belt edge runs straight
  const wl = lon + (fbm(lon / 7, lat / 7, 66) - 0.5) * 9, wa = lat + (fbm(lat / 7, lon / 7, 67) - 0.5) * 7;
  const awa = Math.abs(wa);
  // the demo's rules draw lines along meridians, so north america wobbles finer and harder
  const nl = lon + (fbm(lon / 2.2, lat / 2.2, 68) - 0.5) * 7 + (wl - lon) * 0.4, na = lat + (fbm(lat / 2.2, lon / 2.2, 69) - 0.5) * 4 + (wa - lat) * 0.4;
  if (inNA(lon, lat) && !greenland) t = terrainNA(nl, na, e, us, coast, n2);
  else if (greenland && (lat > 61 || n2 > 0.45) || alat > 70 + n2 * 3 || lat < -60) t = "ice";
  else if (e > 0.62) t = "peaks";
  else if (e > 0.45) t = dry > 0.5 ? "hills" : "mountain";
  else if (awa > 61 + n2 * 9) t = "tundra";
  else if (dry > 0.6) t = n2 > 0.6 ? "scrub" : "desert";
  else if (e > 0.3) t = "hills";
  else if (wa > 50 + n2 * 6 || wa < -48) t = n2 > 0.62 && wa < 58 ? "fields" : "pine";
  else if (awa < 9 + n2 * 9 && dry < 0.3) t = n2 > 0.66 ? "fields" : "jungle";
  else if (dry > 0.35 || awa < 17 + n2 * 5) t = n2 > 0.55 ? "grass" : "scrub";
  else if (coast && alat < 37 && rnd() < 0.25 || (lat < 31.3 && lon > -92.5 && lon < -80 && n2 > 0.52)) t = "marsh";
  else {
    // the farmed belts: the us midwest and central valley, europe, ukraine, the ganges, east china, the pampas
    const wl = lon + (fbm(lon / 5, lat / 5, 63) - 0.5) * 10, wa = lat + (fbm(lat / 5, lon / 5, 64) - 0.5) * 6;
    const farm = box(wl, wa, -5, 40, 43, 55) || box(wl, wa, 72, 90, 22, 30) || box(wl, wa, 108, 122, 28, 40) || box(wl, wa, -64, -57, -38, -30);
    const f = fbm(lon * 1.1, lat * 1.1, 47);
    t = farm ? (n2 > 0.36 ? "fields" : f > 0.55 ? "forest" : "grass") : f > 0.5 ? (lat > 44 ? "pine" : "forest") : n2 > 0.6 ? "fields" : "grass";
  }
  terr[i] = T[t];
}
const aux = new Uint8Array(N);
for (let i = 0; i < N; i++) aux[i] = own[i] === WATER ? depth[i] : (terr[i] << 2) | vari[i];

// ---------- the 1938 country region of each province abroad, for its color on the map ----------
function inRings(rings, lon, lat) {
  let hit = false;
  for (const flatRing of rings) for (let i = 0, j = flatRing.length - 2; i < flatRing.length; j = i, i += 2) {
    const xi = flatRing[i], yi = flatRing[i + 1], xj = flatRing[j], yj = flatRing[j + 1];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const counties = topo.counties.length;
const regionOf = [];
for (let p = counties; p < P; p++) {
  const [owner, , lon, lat] = graph.p[p];
  let reg = regions.findIndex((rg) => inRings(rg.polygons, lon, lat));
  if (reg < 0) reg = regions.findIndex((rg) => rg.owner === owner);
  regionOf.push(reg);
}

// ---------- coasts in the war graph: a province touches the water if one of its hexes does ----------
const wet = new Uint8Array(P);
for (let i = 0; i < N; i++) if (own[i] !== WATER && !wet[own[i]] && nbs(i).some((j) => j >= 0 && own[j] === WATER)) wet[own[i]] = 1;
let wetCount = 0;
for (let p = 0; p < P; p++) { graph.p[p][5] = wet[p]; if (p < counties && wet[p]) wetCount++; }
fs.writeFileSync(graphPath, JSON.stringify(graph));

// ---------- the us provinces' hexes for building: runs of hexes per row ----------
const runs = Array.from({ length: counties }, () => []);
for (let r = 0; r < ROWS; r++) {
  let c = 0;
  while (c < COLS) {
    const o = own[r * COLS + c];
    if (o === WATER || o >= counties) { c++; continue; }
    let n = 1;
    while (c + n < COLS && own[r * COLS + c + n] === o) n++;
    runs[o].push(r, c, n);
    c += n;
  }
}
const meta = { cols: COLS, rows: ROWS, hw: HW, x0: X0, y0: Y0 };
fs.writeFileSync(path.join(root, "src/scenarios/1936/hexes.json"), JSON.stringify({ ...meta, provinces: runs }));

// ---------- the map's own files ----------
const gz = (a) => zlib.gzipSync(Buffer.from(a.buffer, a.byteOffset, a.byteLength), { level: 9 });
fs.writeFileSync(path.join(root, "public/maps/hexmap-own.bin.gz"), gz(own));
fs.writeFileSync(path.join(root, "public/maps/hexmap-aux.bin.gz"), gz(aux));
fs.writeFileSync(path.join(root, "public/maps/hexmap-shade.bin.gz"), gz(shade));
fs.writeFileSync(path.join(root, "public/maps/hexmap.json"), JSON.stringify({ ...meta, counties, provinces: P, ter: TER, regionOf, owner: graph.p.map((p) => p[0]) }));

const land = counts.reduce((t, n) => t + n, 0);
const usHex = [...counts.slice(0, counties)].sort((a, b) => a - b);
console.log(`${land} land hexes; ${rescued} provinces had none and got one; us provinces: min ${usHex[0]}, median ${usHex[usHex.length >> 1]}, max ${usHex.at(-1)}; ${wetCount} us provinces on the water`);
for (const f of ["hexmap-own.bin.gz", "hexmap-aux.bin.gz", "hexmap-shade.bin.gz"]) console.log(f, (fs.statSync(path.join(root, "public/maps", f)).size / 1e6).toFixed(2), "MB");
console.log("hexes.json", (fs.statSync(path.join(root, "src/scenarios/1936/hexes.json")).size / 1e3).toFixed(0), "KB");
