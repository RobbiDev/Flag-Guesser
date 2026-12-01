// bakes the lakes the map paints over the land. the 1938 country shapes and the provinces abroad
// run straight across big lakes (the great lakes, victoria, baikal...), so the map draws these on top.
//
// usage: node tools/map/bake-lakes.mjs <ne_50m_lakes.geojson>
//   input: natural earth 1:50m lakes (public domain), from nvkelso/natural-earth-vector
//   output: public/maps/lakes.json (big natural lakes only, see MIN_KM2)  { lakes: [{ name, polygons: [[lon, lat, lon, lat, ...], ...] }] }
//   each polygon is one ring; islands inside a lake are extra rings, filled even-odd.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const src = process.argv[2];
if (!src) { console.error("usage: node tools/map/bake-lakes.mjs <ne_50m_lakes.geojson>"); process.exit(1); }
const geo = JSON.parse(fs.readFileSync(src, "utf8"));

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
      const d = len < 1e-9 ? Math.hypot(ring[i][0] - ax, ring[i][1] - ay) : Math.abs(dy * ring[i][0] - dx * ring[i][1] + bx * ay - by * ax) / len;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return ring.filter((_, i) => keep[i]);
}
const r3 = (v) => Math.round(v * 1000) / 1000;

// only the big natural lakes: no reservoirs (most were built after 1936), no dry salt pans, and
// nothing under 4,000 km2. the small ones read as holes in the land at map scale.
const MIN_KM2 = 4000;
const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a / 2); };
const km2 = (polys) => polys.reduce((t, p) => t + ringArea(p[0]) * 12321 * Math.cos((p[0][0][1] * Math.PI) / 180), 0);
const lakes = [];
const seen = new Set();
for (const f of geo.features) {
  const g = f.geometry;
  if (!g || f.properties.featurecla !== "Lake") continue;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  if (km2(polys) < MIN_KM2) continue;
  const key = `${f.properties.name}:${polys[0][0][0]}`;
  if (seen.has(key)) continue;
  seen.add(key);
  const rings = [];
  for (const poly of polys) for (const ring of poly) {
    const s = simplify(ring, 0.01);
    if (s.length >= 4) rings.push(s.flatMap(([x, y]) => [r3(x), r3(y)]));
  }
  if (rings.length) lakes.push({ name: f.properties.name ?? "", polygons: rings });
}
const out = path.join(root, "public/maps/lakes.json");
fs.writeFileSync(out, JSON.stringify({ source: "Natural Earth 1:50m lakes (public domain)", lakes }));
console.log(`${lakes.length} lakes, ${(fs.statSync(out).size / 1024).toFixed(0)} KB -> ${out}`);
