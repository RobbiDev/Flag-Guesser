// builds the simplified map files the game loads.
//
// usage: node scripts/prepare-maps.mjs <raw-dir>
//   <raw-dir> must hold:
//     world_1938.geojson   from github.com/aourednik/historical-basemaps (GPL-3.0, check before release)
//     ne_50m_admin_1_states_provinces.geojson   from natural earth (public domain)
//
// outputs:
//   public/maps/world1936.json   country regions (polygons in lon/lat, simplified)
//   public/maps/usstates.json    us states (polygons in lon/lat, simplified)
//   src/scenarios/1936/geo.json  neighbor lists + centroids the sim uses (no polygons)

import fs from "node:fs";
import path from "node:path";

const rawDir = process.argv[2];
if (!rawDir) {
  console.error("usage: node scripts/prepare-maps.mjs <raw-dir>");
  process.exit(1);
}

// which 1936 country owns each 1938 feature. anything not listed owns itself by name lookup below
const ownerByName = {
  "United States": "USA", Philippines: "USA", Guam: "USA", "Puerto Rico": "USA", "American Samoa": "USA",
  "United States Virgin Islands": "USA",
  "United Kingdom": "GBR", "British Raj": "GBR", India: "GBR", "Oman (British Raj)": "GBR", Israel: "GBR",
  "Mandatory Palestine (GB)": "GBR", "Sierra Leone": "GBR", "Tanzania, United Republic of": "GBR",
  "Northern Rhodesia": "GBR", "Southern Rhodesia": "GBR", Botswana: "GBR", Swaziland: "GBR", Lesotho: "GBR",
  "Gold Coast": "GBR", Malaysia: "GBR", Nigeria: "GBR", Kenya: "GBR", Uganda: "GBR", "Yemen (UK)": "GBR",
  "British Somaliland": "GBR", "Walbis Bay": "ZAF", "Gilbert and Ellice Islands": "GBR", "Hong Kong": "GBR",
  Qatar: "GBR", "Trucial Oman": "GBR", "Muscat and Oman": "OMN", Ceylon: "GBR", "Gambia, The": "GBR",
  Belize: "GBR", Jamaica: "GBR", Bahamas: "GBR", Trinidad: "GBR", Barbados: "GBR", Grenada: "GBR",
  "Saint Lucia": "GBR", "Saint Vincent and the Grenadines": "GBR", Dominica: "GBR", "Antigua and Barbuda": "GBR",
  "Saint Kitts and Nevis": "GBR", Montserrat: "GBR", Anguilla: "GBR", "Turks and Caicos Islands": "GBR",
  Guyana: "GBR", Brunei: "GBR", Malawi: "GBR", Fiji: "GBR", Tonga: "GBR", Kuwait: "GBR", Sudan: "GBR",
  Jordan: "GBR", "Dominion of Newfoundland": "NFL", Niue: "NZL", Samoa: "NZL",
  France: "FRA", "Algeria (France)": "FRA", "Morocco (France)": "FRA", Tunisia: "FRA", "Syria (France)": "FRA",
  "Madagascar (France)": "FRA", "French Cameroons": "FRA", "French West Africa": "FRA",
  "French Equatorial Africa": "FRA", "Congo (France)": "FRA", "French Indo-China": "FRA", Cambodia: "FRA",
  "Cochin China": "FRA", Laos: "FRA", "French Somaliland": "FRA", "French Guiana": "FRA",
  "New Hebrides": "FRA", "New Caledonia": "FRA", Guadeloupe: "FRA", Martinique: "FRA", Togo: "FRA",
  "Saint Martin": "FRA", "Saint Barthelemy": "FRA", "Wallis and Futuna Islands": "FRA",
  Italy: "ITA", "Eritrea (Italy)": "ITA", "Italian Somaliland": "ITA", Libya: "ITA", Albania: "ALB",
  "Ethiopia (Italy)": "ETH",
  Spain: "ESP", "Equatorial Guinea": "ESP", "Spanish Sahara": "ESP", "Rio De Oro": "ESP",
  Portugal: "PRT", "Angola (Portugal)": "PRT", "Mozambique (Portugal)": "PRT", "Guinea-Bissau": "PRT",
  Belgium: "BEL", "Belgian Congo": "BEL", "Rwanda (Belgium)": "BEL", Burundi: "BEL",
  Netherlands: "NLD", "Dutch East Indies": "NLD", Suriname: "NLD", "Netherlands Antilles": "NLD",
  "Empire of Japan": "JPN", Saipan: "JPN",
  USSR: "SOV", Armenia: "SOV",
  "Chinese warlords": "CHN", Xinjiang: "CHN", Tibet: "TIB",
  "Hejaz": "SAU", "Hail": "SAU", "Saudi Arabia": "SAU", "Emirate of Bin Shal'an": "SAU",
  "Mesopotamia (GB)": "IRQ", Yemen: "YEM", "Rapa Nui": "CHL", "Union of South Africa": "ZAF",
  Germany: "GER", Poland: "POL", Czechoslovakia: "CZE", Hungary: "HUN", Romania: "ROM", Bulgaria: "BUL",
  Yugoslavia: "YUG", Greece: "GRE", Turkey: "TUR", Iran: "IRN", Afghanistan: "AFG", Siam: "SIA",
  Mongolia: "MON", Nepal: "NEP", Bhutan: "BHU", Egypt: "EGY", Liberia: "LIB", Canada: "CAN",
  Mexico: "MEX", Guatemala: "GUA", Honduras: "HON", "El Salvador": "SAL", Nicaragua: "NIC",
  "Costa Rica": "COS", Panama: "PAN", Cuba: "CUB", Haiti: "HAI", "Dominican Republic": "DOM",
  Colombia: "COL", Venezuela: "VEN", Ecuador: "ECU", Peru: "PER", Bolivia: "BOL", Brazil: "BRA",
  Paraguay: "PAR", Uruguay: "URU", Argentina: "ARG", Chile: "CHL", Australia: "AST", "New Zealand": "NZL",
  Ireland: "IRL", Norway: "NOR", Sweden: "SWE", Finland: "FIN", Denmark: "DEN", Estonia: "EST",
  Latvia: "LAT", Lithuania: "LIT", Switzerland: "SWI", Luxembourg: "LUX", Andorra: "AND",
};

// unnamed islands: give them to whoever is obviously closest
function ownerOfUnnamed(bbox) {
  const [minX, maxX, minY, maxY] = bbox;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  if (minY < -60) return null; // antarctica
  if (cx > -11 && cx < 2 && cy > 49 && cy < 62) return "GBR";
  if (cx > 19 && cx < 21 && cy > 59 && cy < 61) return "FIN";
  if (cx > 21 && cx < 24 && cy > 57 && cy < 60) return "EST";
  if (cx > 12 && cx < 15 && cy > 53 && cy < 56) return "GER";
  if (cx > 154 && cx < 163 && cy > -12 && cy < -4) return "GBR";
  return null;
}

// ---- geometry helpers ----

function perpendicularDistance(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const px = a[0] + t * dx;
  const py = a[1] + t * dy;
  return Math.hypot(p[0] - px, p[1] - py);
}

// classic douglas-peucker, iterative so big rings don't blow the stack
function simplify(points, tolerance) {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop();
    let maxDist = 0;
    let index = -1;
    for (let i = start + 1; i < end; i++) {
      const d = perpendicularDistance(points[i], points[start], points[end]);
      if (d > maxDist) {
        maxDist = d;
        index = i;
      }
    }
    if (maxDist > tolerance && index > 0) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function ringArea(ring) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  }
  return Math.abs(area / 2);
}

function polygonsOf(geometry) {
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

// keep outer rings only (holes are rare at this scale and pixi fills look fine without them)
function simplifyGeometry(geometry, tolerance, minArea) {
  const out = [];
  for (const polygon of polygonsOf(geometry)) {
    const outer = polygon[0];
    if (ringArea(outer) < minArea) continue;
    const simple = simplify(outer, tolerance);
    if (simple.length < 4) continue;
    const flat = [];
    for (const [x, y] of simple) flat.push(Math.round(x * 100) / 100, Math.round(y * 100) / 100);
    out.push(flat);
  }
  return out;
}

function bboxOf(geometry) {
  let minX = 999, maxX = -999, minY = 999, maxY = -999;
  for (const polygon of polygonsOf(geometry)) {
    for (const [x, y] of polygon[0]) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  return [minX, maxX, minY, maxY];
}

// area-weighted centroid of the biggest polygon, good enough for labels and distances
function centroidOf(geometry) {
  let best = null;
  let bestArea = -1;
  for (const polygon of polygonsOf(geometry)) {
    const area = ringArea(polygon[0]);
    if (area > bestArea) {
      bestArea = area;
      best = polygon[0];
    }
  }
  if (!best) return [0, 0];
  let x = 0, y = 0;
  for (const [px, py] of best) { x += px; y += py; }
  return [Math.round((x / best.length) * 100) / 100, Math.round((y / best.length) * 100) / 100];
}

// two shapes are neighbors if any of their vertices sit (almost) on top of each other
function vertexKeys(geometry, precision) {
  const keys = new Set();
  for (const polygon of polygonsOf(geometry)) {
    for (const [x, y] of polygon[0]) keys.add(`${Math.round(x * precision)},${Math.round(y * precision)}`);
  }
  return keys;
}

function neighborsOf(items, precision) {
  const owners = new Map();
  for (const item of items) {
    for (const key of vertexKeys(item.geometry, precision)) {
      if (!owners.has(key)) owners.set(key, new Set());
      owners.get(key).add(item.id);
    }
  }
  const result = {};
  for (const item of items) result[item.id] = new Set();
  for (const set of owners.values()) {
    if (set.size < 2) continue;
    for (const a of set) for (const b of set) if (a !== b) result[a].add(b);
  }
  const out = {};
  for (const id of Object.keys(result).sort()) out[id] = [...result[id]].sort();
  return out;
}

// ---- world ----

const world = JSON.parse(fs.readFileSync(path.join(rawDir, "world_1938.geojson"), "utf8"));
const regions = [];
let regionIndex = 0;
for (const feature of world.features) {
  const name = feature.properties.NAME;
  const owner = name ? ownerByName[name] : ownerOfUnnamed(bboxOf(feature.geometry));
  if (!owner) {
    if (name) console.warn("no owner for", name);
    continue;
  }
  const polygons = simplifyGeometry(feature.geometry, 0.08, 0.02);
  if (!polygons.length) continue;
  regions.push({
    id: `r${regionIndex++}`,
    name: name ?? "Islands",
    owner,
    polygons,
    geometry: feature.geometry,
  });
}

// the 1938 map already has austria inside germany. in 1936 it's independent, so we draw
// natural earth's austria on top (it's drawn last, so it wins hover tests too)
const admin0 = JSON.parse(fs.readFileSync(path.join(rawDir, "ne_50m_admin_0_countries.geojson"), "utf8"));
const austria = admin0.features.find((f) => f.properties.ADM0_A3 === "AUT");
regions.push({
  id: `r${regionIndex++}`,
  name: "Austria",
  owner: "AUS",
  polygons: simplifyGeometry(austria.geometry, 0.05, 0.02),
  geometry: austria.geometry,
});

// country neighbors come from region neighbors
const regionNeighbors = neighborsOf(regions, 10);
const ownerOfRegion = Object.fromEntries(regions.map((r) => [r.id, r.owner]));
const countryNeighbors = {};
for (const [regionId, list] of Object.entries(regionNeighbors)) {
  const owner = ownerOfRegion[regionId];
  countryNeighbors[owner] ??= new Set();
  for (const other of list) if (ownerOfRegion[other] !== owner) countryNeighbors[owner].add(ownerOfRegion[other]);
}

// austria's borders don't share vertices with the 1938 shapes, so set them by hand
for (const id of ["GER", "CZE", "HUN", "ITA", "SWI", "YUG"]) {
  countryNeighbors[id].add("AUS");
}
countryNeighbors.AUS = new Set(["GER", "CZE", "HUN", "ITA", "SWI", "YUG"]);
for (const id of ["HUN", "YUG", "ITA"]) {
  countryNeighbors.GER.delete(id);
  countryNeighbors[id].delete("GER");
}

// country centroid = centroid of its biggest region
const countryCentroids = {};
const biggest = {};
for (const region of regions) {
  const area = Math.max(...polygonsOf(region.geometry).map((p) => ringArea(p[0])));
  if (!biggest[region.owner] || area > biggest[region.owner].area) {
    biggest[region.owner] = { area, centroid: centroidOf(region.geometry) };
  }
}
for (const [id, b] of Object.entries(biggest)) countryCentroids[id] = b.centroid;

// ---- us states ----

const admin1 = JSON.parse(fs.readFileSync(path.join(rawDir, "ne_50m_admin_1_states_provinces.geojson"), "utf8"));
const states = admin1.features
  .filter((f) => f.properties.adm0_a3 === "USA" && f.properties.postal !== "DC")
  .map((f) => ({ id: f.properties.postal, name: f.properties.name, geometry: f.geometry }));
const stateNeighbors = neighborsOf(states, 100);
const stateCentroids = Object.fromEntries(states.map((s) => [s.id, centroidOf(s.geometry)]));
// natural earth puts these label points in odd places, nudge them
stateCentroids.MI = [-84.7, 43.6];
stateCentroids.FL = [-81.6, 28.3];
stateCentroids.LA = [-92.2, 31.0];
stateCentroids.AK = [-152, 64];
stateCentroids.HI = [-157, 20.6];

const worldOut = {
  source: "aourednik/historical-basemaps world_1938 (GPL-3.0), simplified",
  regions: regions.map(({ id, name, owner, polygons }) => ({ id, name, owner, polygons })),
};
const statesOut = {
  source: "natural earth admin-1 50m (public domain), simplified",
  states: states.map((s) => ({ id: s.id, name: s.name, polygons: simplifyGeometry(s.geometry, 0.03, 0.001) })),
};
const geoOut = {
  stateNeighbors,
  stateCentroids,
  countryNeighbors: Object.fromEntries(
    Object.keys(countryNeighbors).sort().map((k) => [k, [...countryNeighbors[k]].sort()]),
  ),
  countryCentroids: Object.fromEntries(Object.keys(countryCentroids).sort().map((k) => [k, countryCentroids[k]])),
};

fs.mkdirSync("public/maps", { recursive: true });
fs.writeFileSync("public/maps/world1936.json", JSON.stringify(worldOut));
fs.writeFileSync("public/maps/usstates.json", JSON.stringify(statesOut));
fs.writeFileSync("src/scenarios/1936/geo.json", JSON.stringify(geoOut, null, 1));
console.log(
  `regions: ${regions.length}, countries: ${Object.keys(countryCentroids).length}, states: ${states.length}`,
);
