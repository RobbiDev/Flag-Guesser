// bakes the world's provinces for the war map: every country's first-level divisions (states,
// provinces, prefectures) from natural earth, joined to the us counties the map already has.
//
// usage: node tools/map/bake-world.mjs <admin1.geojson> <places.geojson>
//   admin1: ne_10m_admin_1_states_provinces.geojson (natural earth, public domain)
//   places: ne_10m_populated_places_simple.geojson (natural earth, public domain)
//
// outputs:
//   public/maps/world-provinces.json   the shapes of the foreign provinces (render only)
//   src/scenarios/1936/theater.json    the war graph the sim reads: every province (counties first),
//                                      who owns it, its center, terrain, coast, value and neighbors
//
// owners come from the 1938 country regions, so provinces of 1936 empires belong to their empire.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const [adminPath, placesPath] = process.argv.slice(2);
if (!adminPath || !placesPath) {
  console.error("usage: node tools/map/bake-world.mjs <admin1.geojson> <places.geojson>");
  process.exit(1);
}
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const admin = read(adminPath);
const places = read(placesPath);
const counties = read(path.join(root, "public/maps/provinces.json"));
const regions = read(path.join(root, "public/maps/world1936.json")).regions;

// ---------- geometry helpers ----------
const flatToRing = (flat) => { const r = []; for (let i = 0; i < flat.length; i += 2) r.push([flat[i], flat[i + 1]]); return r; };
function ringArea(r) { let a = 0; for (let i = 0, n = r.length; i < n; i++) a += r[i][0] * r[(i + 1) % n][1] - r[(i + 1) % n][0] * r[i][1]; return a / 2; }
function inRing(r, x, y) {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
function bbox(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}
const inRings = (rings, x, y) => rings.some((r) => inRing(r, x, y));
function centroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % n], c = x0 * y1 - x1 * y0;
    a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  if (Math.abs(a) < 1e-12) return ring[0];
  return [cx / (3 * a), cy / (3 * a)];
}
// douglas-peucker
function simplify(ring, tol) {
  if (ring.length < 5) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, bi = -1;
    const [ax, ay] = ring[a], [bx, by] = ring[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      // a closed ring starts and ends on the same point: measure from that point instead of a line
      const d = len < 1e-9 ? Math.hypot(ring[i][0] - ax, ring[i][1] - ay) : Math.abs(dy * ring[i][0] - dx * ring[i][1] + bx * ay - by * ax) / len;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return ring.filter((_, i) => keep[i]);
}
const round2 = (v) => Math.round(v * 100) / 100;

// ---------- terrain: rough relief outside the us (the counties already have it) ----------
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
const RANGES = [
  // [lon0, lat0, lon1, lat1, height]
  [5, 44, 16, 48, 0.8], [-1.5, 42, 3, 43.5, 0.7], [70, 27, 105, 40, 0.9], [60, 34, 75, 42, 0.75], [-80, -55, -64, 10, 0.75],
  [-140, 49, -112, 66, 0.7], [38, 40, 50, 44, 0.75], [18, 45, 27, 49.5, 0.55], [13, 40, 24, 45, 0.55], [44, 26, 62, 38, 0.55],
  [26, 36, 44, 41, 0.5], [35, 4, 43, 15, 0.6], [-8, 29, 3, 35, 0.55], [93, 20, 110, 30, 0.6], [130, 32, 142, 41, 0.55],
  [5, 59, 14, 70, 0.55], [56, 50, 62, 68, 0.4], [86, 46, 100, 53, 0.65], [-110, 14, -97, 25, 0.55], [140, -38, 151, -20, 0.4],
];
function elevationAt(lon, lat) {
  let e = 0.12 + hash(Math.floor(lon * 2), Math.floor(lat * 2), 3) * 0.2;
  for (const [x0, y0, x1, y1, h] of RANGES) if (lon >= x0 && lon <= x1 && lat >= y0 && lat <= y1) e = Math.max(e, h - hash(Math.floor(lon), Math.floor(lat), 7) * 0.2);
  return e;
}
const terrainOf = (elev) => (elev > 0.6 ? 2 : elev > 0.35 ? 1 : 0); // plains, hills, mountains

// ---------- the us counties, decoded ----------
const [sx, sy] = counties.transform.scale, [tx, ty] = counties.transform.translate;
const arcs = counties.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
const ringFromArcs = (ids) => { const pts = []; for (const i of ids) { const a = i >= 0 ? arcs[i] : arcs[~i].slice().reverse(); for (let j = pts.length ? 1 : 0; j < a.length; j++) pts.push(a[j]); } return pts; };

const provinces = []; // { owner, state, center, elev, name, rings, kind }
for (const c of counties.counties) {
  const polys = c.type === "Polygon" ? [c.arcs] : c.arcs;
  const rings = polys.map((poly) => ringFromArcs(poly[0]));
  provinces.push({ kind: "county", owner: "USA", state: c.state, center: c.center, elev: c.elev, name: c.name, rings, countyNeighbors: c.neighbors });
}
const countyCount = provinces.length;

// ---------- the 1938 regions, to find owners ----------
const regionShapes = regions.map((r) => { const rings = r.polygons.map(flatToRing); return { owner: r.owner, rings, box: bbox(rings) }; });
function ownerAt(x, y) {
  for (const r of regionShapes) {
    const [x0, y0, x1, y1] = r.box;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (inRings(r.rings, x, y)) return r.owner;
  }
  return null;
}

// ---------- the foreign provinces ----------
const shapes = [];
let skipped = 0;
for (const f of admin.features) {
  const p = f.properties;
  if (p.adm0_a3 === "USA" || p.adm0_a3 === "ATA") continue;
  const g = f.geometry;
  if (!g) continue;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  let rings = polys.map((poly) => poly[0]).map((r) => simplify(r, 0.02).map(([x, y]) => [round2(x), round2(y)])).filter((r) => r.length >= 4);
  if (!rings.length) { skipped++; continue; }
  // drop specks, but never the last piece
  const sized = rings.map((r) => ({ r, a: Math.abs(ringArea(r)) })).sort((a, b) => b.a - a.a);
  rings = sized.filter((s, i) => i === 0 || s.a > 0.002).map((s) => s.r);
  const main = sized[0].r;
  let [cx, cy] = centroid(main);
  if (!inRing(main, cx, cy)) [cx, cy] = main[Math.floor(main.length / 2)];
  let owner = ownerAt(cx, cy);
  if (!owner) for (const [x, y] of main) { owner = ownerAt(x, y); if (owner) break; }
  if (!owner) {
    // no 1938 region under it (a sliver or new land): the nearest region wins
    let best = Infinity;
    for (const r of regionShapes) { const mx = (r.box[0] + r.box[2]) / 2, my = (r.box[1] + r.box[3]) / 2, d = (mx - cx) ** 2 + (my - cy) ** 2; if (d < best) { best = d; owner = r.owner; } }
  }
  const elev = elevationAt(cx, cy);
  const index = provinces.length;
  provinces.push({ kind: "admin", owner, state: "", center: [round2(cx), round2(cy)], elev, name: p.name || p.gn_name || "Province", rings });
  shapes.push({ name: p.name || "", polygons: rings.map((r) => r.flat()) });
  void index;
}

// ---------- neighbors and coasts from where the borders run ----------
const CELL = 0.05;
const buckets = new Map(); // "x,y" -> Set of province indexes
const touched = provinces.map(() => new Set());
const addPoint = (i, x, y) => {
  const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  let set = buckets.get(key);
  if (!set) { set = new Set(); buckets.set(key, set); }
  set.add(i);
  touched[i].add(key);
};
provinces.forEach((p, i) => {
  for (const r of p.rings) {
    for (let k = 0; k < r.length; k++) {
      const [x0, y0] = r[k], [x1, y1] = r[(k + 1) % r.length];
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL * 0.7)));
      for (let s = 0; s < steps; s++) addPoint(i, x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps);
    }
  }
});
const neighbors = provinces.map(() => new Map()); // other -> shared cell count
const coastCells = provinces.map(() => 0);
provinces.forEach((p, i) => {
  for (const key of touched[i]) {
    const [bx, by] = key.split(",").map(Number);
    let alone = true;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const set = buckets.get(`${bx + dx},${by + dy}`);
      if (!set) continue;
      for (const j of set) {
        if (j === i) continue;
        alone = false;
        if (dx === 0 && dy === 0) neighbors[i].set(j, (neighbors[i].get(j) ?? 0) + 1);
      }
    }
    if (alone) coastCells[i]++;
  }
});
const nb = provinces.map((p, i) => {
  const list = new Set();
  // counties keep their exact neighbors; the rest need two shared cells, so a corner touch or a strait doesn't count
  if (p.kind === "county") for (const j of p.countyNeighbors) list.add(j);
  for (const [j, n] of neighbors[i]) if (n >= 2 && !(p.kind === "county" && provinces[j].kind === "county")) list.add(j);
  return [...list].sort((a, b) => a - b);
});
// make it symmetric
nb.forEach((list, i) => { for (const j of list) if (!nb[j].includes(i)) nb[j].push(i); });
nb.forEach((list) => list.sort((a, b) => a - b));

// ---------- what each province is worth: capitals and big cities ----------
const vp = provinces.map(() => 1);
const boxes = provinces.map((p) => bbox(p.rings));
function provinceAt(x, y) {
  for (let i = 0; i < provinces.length; i++) {
    const [x0, y0, x1, y1] = boxes[i];
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (inRings(provinces[i].rings, x, y)) return i;
  }
  return -1;
}
const capitals = [];
for (const f of places.features) {
  const p = f.properties;
  const [x, y] = f.geometry.coordinates;
  const capital = p.adm0cap === 1 || String(p.featurecla).startsWith("Admin-0 capital");
  const big = (p.pop_max ?? 0) > 2_000_000;
  if (!capital && !big) continue;
  const i = provinceAt(x, y);
  if (i < 0) continue;
  vp[i] = Math.max(vp[i], capital ? 10 : 3);
  if (capital) capitals.push([i, p.name]);
}
// the 20 us cities from the scenario
const citySrc = fs.readFileSync(path.join(root, "src/scenarios/1936/cities.ts"), "utf8");
for (const m of citySrc.matchAll(/population: (\d+), lon: (-?[\d.]+), lat: (-?[\d.]+)/g)) {
  const i = provinceAt(Number(m[2]), Number(m[3]));
  if (i >= 0) vp[i] = Math.max(vp[i], Number(m[1]) > 1500 ? 6 : 4);
}
// washington: the us capital
{ const i = provinceAt(-77.04, 38.9); if (i >= 0) vp[i] = 10; }

// ---------- write ----------
const out = {
  source: "us-atlas counties (ISC) and natural earth admin-1 and populated places (public domain). owners from the 1938 regions.",
  counties: countyCount,
  // owner, state, lon, lat, terrain (0 plains 1 hills 2 mountains), coastal (0/1), value, name
  p: provinces.map((p, i) => [p.owner, p.state, round2(p.center[0]), round2(p.center[1]), terrainOf(p.elev), coastCells[i] >= 3 ? 1 : 0, vp[i], p.name]),
  nb,
};
fs.writeFileSync(path.join(root, "src/scenarios/1936/theater.json"), JSON.stringify(out));
// (county coast flags get a sharper pass afterwards: npm run maps:coast)
// the countries that share a land border with the counties. the map draws them from these provinces
// instead of their 1938 shapes, so their border lines up with the county border
const borderOwners = [...new Set(nb.flatMap((list, i) => (i < countyCount ? list.filter((j) => j >= countyCount).map((j) => provinces[j].owner) : [])))].sort();
shapes.forEach((sh, i) => { sh.owner = provinces[countyCount + i].owner; });
fs.writeFileSync(path.join(root, "public/maps/world-provinces.json"), JSON.stringify({ source: out.source, offset: countyCount, border: borderOwners, provinces: shapes }));
const owners = new Map();
for (const p of provinces) owners.set(p.owner, (owners.get(p.owner) ?? 0) + 1);
console.log(`baked ${provinces.length} provinces (${countyCount} counties, ${shapes.length} foreign, ${skipped} skipped), ${capitals.length} capitals, ${owners.size} owners`);
console.log("isolated:", nb.filter((l) => !l.length).length, "coastal:", out.p.filter((r) => r[5]).length);
