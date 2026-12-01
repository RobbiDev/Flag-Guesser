// bakes the cities abroad the map labels: every 1936 country's capital (drawn as a star) and the big
// cities of each country, with the country that holds them.
//
// usage: node tools/map/bake-cities.mjs <ne_10m_populated_places_simple.geojson>
//   reads src/scenarios/1936/countries.ts (capital names) and src/scenarios/1936/theater.json (owners)
//   writes public/maps/world-cities.json  { cities: [{ name, lon, lat, pop, owner, capital }] }
//   pop is millions, from natural earth (today's numbers: used only to size and rank labels)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const src = process.argv[2];
if (!src) { console.error("usage: node tools/map/bake-cities.mjs <places.geojson>"); process.exit(1); }
const places = JSON.parse(fs.readFileSync(src, "utf8")).features.map((f) => ({ ...f.properties, lon: f.properties.longitude, lat: f.properties.latitude }));
const graph = JSON.parse(fs.readFileSync(path.join(root, "src/scenarios/1936/theater.json"), "utf8"));
const table = fs.readFileSync(path.join(root, "src/scenarios/1936/countries.ts"), "utf8").split("`")[1].trim().split("\n");
const countries = table.map((l) => l.split("|")).map(([id, name, , , , capital]) => ({ id, name, capital }));

// today's names for 1936 capitals
const ALIAS = { Nanking: "Nanjing", "Ciudad Trujillo": "Santo Domingo", Washington: "Washington, D.C.", Copenhagen: "København", "Andorra la Vella": "Andorra" };
const ownerAt = (lon, lat) => {
  let best = -1, bestD = Infinity;
  const k = Math.cos((lat * Math.PI) / 180);
  graph.p.forEach((p, i) => { const d = ((p[2] - lon) * k) ** 2 + (p[3] - lat) ** 2; if (d < bestD) { bestD = d; best = i; } });
  return best >= 0 ? graph.p[best][0] : "";
};

const out = [];
const used = new Set();
for (const c of countries) {
  const want = ALIAS[c.capital] ?? c.capital;
  const hits = places.filter((p) => p.name === want || p.nameascii === want).map((p) => ({ p, owner: ownerAt(p.lon, p.lat) }));
  // the one inside the country, else the biggest
  const pick = hits.find((h) => h.owner === c.id) ?? hits.sort((a, b) => b.p.pop_max - a.p.pop_max)[0];
  if (!pick) { console.warn(`no capital found for ${c.id}: ${c.capital}`); continue; }
  used.add(pick.p.ne_id);
  out.push({ name: c.capital, lon: round(pick.p.lon), lat: round(pick.p.lat), pop: round1(pick.p.pop_max / 1e6), owner: c.id, capital: 1 });
}
// the big cities abroad: over 1.2 million, plus each country's two biggest
const abroad = places.filter((p) => !used.has(p.ne_id) && p.adm0_a3 !== "USA").map((p) => ({ p, owner: ownerAt(p.lon, p.lat) })).filter((x) => x.owner && x.owner !== "USA");
const byOwner = new Map();
for (const x of abroad.sort((a, b) => b.p.pop_max - a.p.pop_max)) {
  const list = byOwner.get(x.owner) ?? [];
  if (x.p.pop_max >= 1.2e6 || list.length < 2) { list.push(x); byOwner.set(x.owner, list); }
}
for (const list of byOwner.values()) for (const { p, owner } of list) out.push({ name: p.name, lon: round(p.lon), lat: round(p.lat), pop: round1(p.pop_max / 1e6), owner, capital: 0 });
function round(v) { return Math.round(v * 100) / 100; }
function round1(v) { return Math.round(v * 10) / 10; }

const file = path.join(root, "public/maps/world-cities.json");
fs.writeFileSync(file, JSON.stringify({ source: "natural earth populated places (public domain); capitals from the 1936 scenario", cities: out }));
console.log(`${out.filter((c) => c.capital).length} capitals, ${out.filter((c) => !c.capital).length} cities -> ${file}`);
