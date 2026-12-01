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

// ---------- merge small counties into provinces, hoi style ----------
// the east has thousands of tiny counties. small ones join their smallest neighbor in the same state
// until every province is at least MIN_AREA (in square degrees, shrunk by latitude). the west's big
// counties stay as they are. a province is named after its biggest county, or the county a big city
// sits in.
const MIN_AREA = Number(process.env.MIN_AREA ?? 0.22);
const BIG_CITIES = [[-74.0, 40.71], [-87.63, 41.88], [-75.16, 39.95], [-83.05, 42.33], [-118.24, 34.05], [-81.69, 41.5], [-76.61, 39.29], [-90.2, 38.63], [-71.06, 42.36], [-79.99, 40.44], [-77.04, 38.91], [-122.42, 37.77], [-87.91, 43.04], [-78.88, 42.89], [-90.07, 29.95], [-93.27, 44.98], [-84.51, 39.1], [-74.17, 40.74], [-94.58, 39.1], [-86.16, 39.77]];
const areaOf = counties.map((c, i) => polysOf(kept[i]).reduce((t, poly) => t + area(ring(poly[0])), 0) * Math.cos((c.center[1] * Math.PI) / 180));
const inRing = (r, x, y) => { let hit = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) { const [xa, ya] = r[a], [xb, yb] = r[b]; if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) hit = !hit; } return hit; };
const cityCounty = new Set(BIG_CITIES.map(([x, y]) => kept.findIndex((g) => polysOf(g).some((poly) => inRing(ring(poly[0]), x, y)))).filter((i) => i >= 0));
// washington dc stays a province of its own: the capital, not part of a maryland county
const alone = new Set(counties.map((c, i) => (c.id === "11001" ? i : -1)).filter((i) => i >= 0));
const group = counties.map((_, i) => i);
const find = (i) => (group[i] === i ? i : (group[i] = find(group[i])));
const gArea = new Map(counties.map((_, i) => [i, areaOf[i]]));
for (;;) {
  // the smallest province that's still too small and has a neighbor in its state
  let pick = -1;
  for (const [g, a] of gArea) if (!alone.has(g) && a < MIN_AREA && (pick < 0 || a < gArea.get(pick) || (a === gArea.get(pick) && g < pick))) {
    const nb = new Set();
    counties.forEach((c, i) => { if (find(i) === g) for (const n of c.neighbors) if (find(n) !== g && !alone.has(find(n)) && counties[n].state === c.state) nb.add(find(n)); });
    if (nb.size) pick = g;
  }
  if (pick < 0) break;
  const nb = new Set();
  counties.forEach((c, i) => { if (find(i) === pick) for (const n of c.neighbors) if (find(n) !== pick && !alone.has(find(n)) && counties[n].state === c.state) nb.add(find(n)); });
  const into = [...nb].sort((a, b) => gArea.get(a) - gArea.get(b) || a - b)[0];
  group[pick] = into;
  gArea.set(into, gArea.get(into) + gArea.get(pick));
  gArea.delete(pick);
}
const roots = [...gArea.keys()].sort((a, b) => a - b);
const indexOf = new Map(roots.map((r, i) => [r, i]));
const members = roots.map((r) => counties.map((_, i) => i).filter((i) => find(i) === r));
const provinces = members.map((list, pi) => {
  const anchor = list.find((i) => cityCounty.has(i)) ?? list.reduce((a, b) => (areaOf[b] > areaOf[a] ? b : a));
  const total = list.reduce((t, i) => t + areaOf[i], 0);
  const neighbors = new Set();
  for (const i of list) for (const n of counties[i].neighbors) { const q = indexOf.get(find(n)); if (q !== pi) neighbors.add(q); }
  const polys = list.flatMap((i) => (counties[i].type === "Polygon" ? [counties[i].arcs] : counties[i].arcs));
  return {
    id: counties[anchor].id,
    name: counties[anchor].name,
    state: counties[anchor].state,
    counties: list.length,
    center: counties[anchor].center,
    neighbors: [...neighbors].sort((a, b) => a - b),
    elev: Math.round((list.reduce((t, i) => t + counties[i].elev * areaOf[i], 0) / total) * 100) / 100,
    type: polys.length === 1 ? "Polygon" : "MultiPolygon",
    arcs: polys.length === 1 ? polys[0] : polys,
  };
});

const out = {
  source: "us-atlas counties-10m (census tiger, ISC license), small counties merged into provinces. DC is its own province (in Maryland for the sim), territories are left out.",
  transform: topo.transform,
  arcs,
  counties: provinces,
};
fs.writeFileSync(path.join(root, "public/maps/provinces.json"), JSON.stringify(out));
console.log(`baked ${counties.length} counties into ${provinces.length} provinces, ${arcs.length} arcs`);
