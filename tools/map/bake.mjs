// bakes the province map the game draws.
//
// usage: node tools/map/bake.mjs
//
// inputs:
//   node_modules/us-atlas/counties-10m.json   us counties from census tiger (us-atlas, ISC license)
//   public/maps/world1936.json                 1938 country regions, baked earlier by scripts/prepare-maps.mjs
//
// output:
//   public/maps/provinces.json
//     us: the county topology (shared arcs, so borders draw once) plus, for every county:
//         id (fips), name, state (postal code), center [lon, lat], neighbors (county indexes), elev 0 to 1
//
// the sim never reads this file. it works on states; counties are how the map shows them.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const topo = JSON.parse(fs.readFileSync(path.join(root, "node_modules/us-atlas/counties-10m.json"), "utf8"));

// state fips to postal code. dc goes to maryland (the sim has no dc). territories are left out,
// the world layer already draws puerto rico, guam and the philippines as us regions.
const FIPS = {
  "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT", "10": "DE", "11": "MD", "12": "FL",
  "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME",
  "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
  "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
  "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI",
  "56": "WY",
};

// ---------- topology helpers ----------
const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;
const decoded = topo.arcs.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; });
});
const polysOf = (g) => (g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : []);
function ring(ids) {
  const pts = [];
  for (const i of ids) {
    const a = i >= 0 ? decoded[i] : decoded[~i].slice().reverse();
    for (let j = pts.length ? 1 : 0; j < a.length; j++) pts.push(a[j]);
  }
  return pts;
}
const area = (r) => {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) a += r[i][0] * r[(i + 1) % n][1] - r[(i + 1) % n][0] * r[i][1];
  return Math.abs(a / 2);
};

// ---------- terrain (rough relief: rockies, sierra, appalachians, rising plains) ----------
function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.15;
const gauss = (d, r) => Math.exp(-(d * d) / (r * r));
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function elevation(lon, lat) {
  if (lon < -140) return clamp01(0.45 + (fbm(lon / 3, lat / 3, 3) - 0.5) * 0.6); // alaska and hawaii
  const wob = (fbm(lat / 2.5, lon / 2.5, 11) - 0.5) * 5;
  const rough = 0.45 + fbm(lon / 1.3, lat / 1.3, 12) * 0.75;
  const rockies = gauss(lon + 108 + wob, 3.6) * (lat > 31 && lat < 50 ? 1 : 0.4) * rough;
  const sierra = gauss(lon + 120.5 + wob * 0.4, 1.8) * (lat > 35 && lat < 49 ? 0.75 : 0.2) * rough;
  const t = clamp01((lon + 84) / 11);
  const appalachian = gauss(lat - (34 + t * 10), 1.6) * (lon > -85 && lon < -72 ? 0.45 : 0);
  const plains = clamp01((-95 - lon) / 12) * 0.3;
  return clamp01(rockies * 0.8 + sierra + appalachian + plains + (fbm(lon / 3, lat / 3, 3) - 0.5) * 0.25);
}

// ---------- bake ----------
const kept = topo.objects.counties.geometries.filter((g) => FIPS[g.id.slice(0, 2)] && polysOf(g).length);
const arcUsers = new Map();
kept.forEach((g, index) => {
  for (const poly of polysOf(g)) for (const r of poly) for (const i of r) {
    const k = i < 0 ? ~i : i;
    if (!arcUsers.has(k)) arcUsers.set(k, new Set());
    arcUsers.get(k).add(index);
  }
});

// keep only the arcs we use, renumbered
const arcMap = new Map();
const arcs = [];
for (const k of [...arcUsers.keys()].sort((a, b) => a - b)) { arcMap.set(k, arcs.length); arcs.push(topo.arcs[k]); }
const remap = (i) => (i < 0 ? ~arcMap.get(~i) : arcMap.get(i));

const counties = kept.map((g, index) => {
  const polys = polysOf(g);
  let best = null, bestArea = -1;
  for (const poly of polys) { const r = ring(poly[0]); const a = area(r); if (a > bestArea) { bestArea = a; best = r; } }
  let cx = 0, cy = 0;
  for (const [x, y] of best) { cx += x; cy += y; }
  cx /= best.length; cy /= best.length;
  const neighbors = new Set();
  for (const poly of polys) for (const r of poly) for (const i of r) for (const other of arcUsers.get(i < 0 ? ~i : i)) if (other !== index) neighbors.add(other);
  return {
    id: g.id,
    name: g.properties?.name ?? g.id,
    state: FIPS[g.id.slice(0, 2)],
    center: [Math.round(cx * 1000) / 1000, Math.round(cy * 1000) / 1000],
    neighbors: [...neighbors].sort((a, b) => a - b),
    elev: Math.round(elevation(cx, cy) * 100) / 100,
    type: g.type,
    arcs: g.type === "Polygon" ? g.arcs.map((r) => r.map(remap)) : g.arcs.map((p) => p.map((r) => r.map(remap))),
  };
});

const out = {
  source: "us-atlas counties-10m (census tiger, ISC license). DC is folded into Maryland, territories are left out.",
  transform: topo.transform,
  arcs,
  counties,
};
fs.writeFileSync(path.join(root, "public/maps/provinces.json"), JSON.stringify(out));
console.log(`baked ${counties.length} counties, ${arcs.length} arcs`);
