// marks which us counties touch the water, for harbors (and landings). walk out from the county's
// middle in 16 directions until you leave the county, look just past the edge, and if that point
// isn't land (another county, mexico or canada) or is in a big lake, the county is on the water.
//
// usage: node tools/map/bake-coast.mjs
//   reads public/maps/provinces.json, public/maps/world-provinces.json, public/maps/lakes.json
//   rewrites the coastal flag of every county in src/scenarios/1936/theater.json

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const topo = read("public/maps/provinces.json");
const world = read("public/maps/world-provinces.json");
const lakes = read("public/maps/lakes.json").lakes;
const graphPath = path.join(root, "src/scenarios/1936/theater.json");
const graph = JSON.parse(fs.readFileSync(graphPath, "utf8"));

const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
const ringOf = (ids) => {
  const out = [];
  for (const id of ids) { const a = id < 0 ? [...arcs[~id]].reverse() : arcs[id]; out.push(...(out.length ? a.slice(1) : a)); }
  return out;
};
const box = (rings) => { let x0 = 180, y0 = 90, x1 = -180, y1 = -90; for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
const shape = (rings) => ({ rings, box: box(rings) });
// even-odd point in polygon over all rings (holes count as outside)
function inside(s, x, y) {
  if (x < s.box[0] || x > s.box[2] || y < s.box[1] || y > s.box[3]) return false;
  let hit = false;
  for (const r of s.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

const counties = topo.counties.map((c) => shape((c.type === "Polygon" ? [c.arcs] : c.arcs).flatMap((poly) => poly.map(ringOf))));
const flat = (polys) => polys.map((f) => { const r = []; for (let i = 0; i < f.length; i += 2) r.push([f[i], f[i + 1]]); return r; });
const neighbors = world.provinces.filter((p) => p.owner === "MEX" || p.owner === "CAN").map((p) => shape(flat(p.polygons)));
const water = lakes.map((l) => shape(flat(l.polygons)));
const land = (x, y, near) => !water.some((w) => inside(w, x, y)) && (near.some((s) => inside(s, x, y)) || neighbors.some((s) => inside(s, x, y)));

let wet = 0;
counties.forEach((c, i) => {
  const [lon, lat] = topo.counties[i].center;
  const k = 1 / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const near = counties.filter((q) => q.box[2] > c.box[0] - 0.5 && q.box[0] < c.box[2] + 0.5 && q.box[3] > c.box[1] - 0.5 && q.box[1] < c.box[3] + 0.5);
  // start inside the county: the middle, or failing that any point of its first ring nudged in
  let [x0, y0] = [lon, lat];
  if (!inside(c, x0, y0)) { const r = c.rings[0]; x0 = (r[0][0] + r[Math.floor(r.length / 2)][0]) / 2; y0 = (r[0][1] + r[Math.floor(r.length / 2)][1]) / 2; }
  let coastal = false;
  for (let d = 0; d < 16 && !coastal; d++) {
    const a = (d / 16) * Math.PI * 2, dx = Math.cos(a) * k, dy = Math.sin(a);
    let r = 0.01;
    while (r < 5 && inside(c, x0 + dx * r, y0 + dy * r)) r += 0.01;
    if (r < 5 && !land(x0 + dx * (r + 0.03), y0 + dy * (r + 0.03), near)) coastal = true;
  }
  if (coastal) wet++;
  graph.p[i][5] = coastal ? 1 : 0;
});
fs.writeFileSync(graphPath, JSON.stringify(graph));
console.log(`${wet} of ${counties.length} counties touch the water`);
