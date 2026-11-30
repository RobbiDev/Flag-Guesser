{
// mandate map modes prototype
// how it works:
// 1. load us counties + world countries (topojson), project once with a miller projection
// 2. every county/country gets a cached Path2D + a unique "province color" for picking
// 3. each map mode is just a function: province -> color, plus a legend and optional icons
// 4. hover reads the hidden pick canvas (the province color trick) to find what's under the mouse
// no libraries: topojson decoding, the projection and path building are all done by hand below

const canvas = document.getElementById("map");
const ctx = canvas.getContext("2d");
const pick = document.createElement("canvas");
const pctx = pick.getContext("2d", { willReadFrequently: true });

// ---------- sample data helpers ----------
// tiny seeded value noise so the fake data looks regional, not random static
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
function fbm(x, y, s) {
  return noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.15;
}
const gauss = (d, r) => Math.exp(-(d * d) / (r * r));
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// 20 biggest us cities around 1940 (approx populations, millions)
const cities = [
  ["New York", -74.0, 40.71, 7.45], ["Chicago", -87.63, 41.88, 3.4], ["Philadelphia", -75.16, 39.95, 1.93],
  ["Detroit", -83.05, 42.33, 1.62], ["Los Angeles", -118.24, 34.05, 1.5], ["Cleveland", -81.69, 41.5, 0.88],
  ["Baltimore", -76.61, 39.29, 0.86], ["St. Louis", -90.2, 38.63, 0.82], ["Boston", -71.06, 42.36, 0.77],
  ["Pittsburgh", -79.99, 40.44, 0.67], ["Washington", -77.04, 38.91, 0.66], ["San Francisco", -122.42, 37.77, 0.63],
  ["Milwaukee", -87.91, 43.04, 0.59], ["Buffalo", -78.88, 42.89, 0.58], ["New Orleans", -90.07, 29.95, 0.49],
  ["Minneapolis", -93.27, 44.98, 0.49], ["Cincinnati", -84.51, 39.1, 0.46], ["Newark", -74.17, 40.74, 0.43],
  ["Kansas City", -94.58, 39.1, 0.4], ["Indianapolis", -86.16, 39.77, 0.39],
].map(([name, lon, lat, pop]) => ({ name, lon, lat, pop }));

const bases = [
  ["Fort Bragg", -79.0, 35.14, "army"], ["Fort Benning", -84.95, 32.36, "army"], ["Fort Sam Houston", -98.44, 29.46, "army"],
  ["Fort Knox", -85.96, 37.89, "army"], ["Fort Lewis", -122.58, 47.09, "army"], ["Fort Riley", -96.78, 39.06, "army"],
  ["Langley Field", -76.36, 37.08, "air"], ["Randolph Field", -98.28, 29.53, "air"], ["March Field", -117.26, 33.88, "air"],
  ["Selfridge Field", -82.83, 42.61, "air"], ["Norfolk", -76.31, 36.95, "naval"], ["San Diego", -117.15, 32.71, "naval"],
  ["Brooklyn Navy Yard", -73.97, 40.7, "naval"], ["Mare Island", -122.27, 38.09, "naval"], ["Bremerton", -122.63, 47.56, "naval"],
  ["Pearl Harbor", -157.95, 21.35, "naval"],
].map(([name, lon, lat, type]) => ({ name, lon, lat, type }));

const rail = [
  ["New York", "Philadelphia"], ["Philadelphia", "Baltimore"], ["Baltimore", "Washington"], ["New York", "Boston"],
  ["New York", "Buffalo"], ["Buffalo", "Cleveland"], ["Cleveland", "Chicago"], ["Philadelphia", "Pittsburgh"],
  ["Pittsburgh", "Cleveland"], ["Pittsburgh", "Cincinnati"], ["Cincinnati", "Indianapolis"], ["Indianapolis", "Chicago"],
  ["Indianapolis", "St. Louis"], ["Chicago", "Milwaukee"], ["Chicago", "Minneapolis"], ["Chicago", "Kansas City"],
  ["St. Louis", "Kansas City"], ["St. Louis", "New Orleans"], ["Detroit", "Chicago"], ["Detroit", "Cleveland"],
  ["Kansas City", "Los Angeles"], ["Kansas City", "San Francisco"], ["Los Angeles", "San Francisco"],
];

// things that make the fake data look like 1936
const industrial = [[-83.05, 42.33, 1], [-79.99, 40.44, 0.9], [-81.69, 41.5, 0.8], [-87.63, 41.88, 0.9], [-83.69, 43.01, 0.8]];
const dustBowl = [[-100.5, 36.8, 1], [-101.5, 38.0, 0.8], [-102.5, 35.5, 0.7]];

function elevation(lon, lat) {
  // wobble the ridgelines with noise so they don't look like straight stripes
  const wob = (fbm(lat / 2.5, lon / 2.5, 11) - 0.5) * 5;
  const rough = 0.45 + fbm(lon / 1.3, lat / 1.3, 12) * 0.75;
  const rockies = gauss(lon + 108 + wob, 3.6) * (lat > 31 && lat < 50 ? 1 : 0.4) * rough;
  const sierra = gauss(lon + 120.5 + wob * 0.4, 1.8) * (lat > 35 && lat < 49 ? 0.75 : 0.2) * rough;
  const t = clamp01((lon + 84) / 11);
  const appalachian = gauss(lat - (34 + t * 10), 1.6) * (lon > -85 && lon < -72 ? 0.45 : 0);
  const plains = clamp01((-95 - lon) / 12) * 0.3;
  return clamp01(rockies * 0.8 + sierra + appalachian + plains + (fbm(lon / 3, lat / 3, 3) - 0.5) * 0.25);
}
function cityPull(lon, lat, r) {
  let v = 0;
  for (const c of cities) v += gauss(Math.hypot(lon - c.lon, lat - c.lat), r) * Math.sqrt(c.pop) * 0.5;
  return clamp01(v);
}
function near(list, lon, lat, r) {
  let v = 0;
  for (const [x, y, w] of list) v = Math.max(v, gauss(Math.hypot(lon - x, lat - y), r) * w);
  return v;
}

// ---------- colors ----------
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
function scale(stops) {
  const cs = stops.map(hex);
  return (t) => {
    t = clamp01(t) * (cs.length - 1);
    const i = Math.min(cs.length - 2, Math.floor(t)), f = t - i, a = cs[i], b = cs[i + 1];
    return rgb([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
  };
}
function shade(h, amt) {
  const c = hex(h);
  return rgb(c.map((v) => (amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
}
const muted = ["#7a8a6a", "#8f7b62", "#6c7d8f", "#9a8a70", "#7d6f86", "#86956f", "#a07c6c", "#6f8a86", "#93876a", "#7b8466"];
const countryColor = {
  840: "#5e86ae", 124: "#a15a52", 484: "#5c8a63", 826: "#9b4f4f", 250: "#4f63a0", 276: "#5d6150",
  392: "#c8b27a", 380: "#6f9a6a", 643: "#8a3f3f", 156: "#b8a05a", 76: "#4f8a5a", 724: "#c49a4a",
};

const scales = {
  unrest: scale(["#3a4048", "#7a6a3e", "#b8622f", "#d8332a"]),
  approval: scale(["#b23a2e", "#c9863b", "#c9c06a", "#5e9a5a", "#2f7d4f"]),
  unemployment: scale(["#2f4a5e", "#4f7d6a", "#c9b45a", "#c9622f", "#8f1f1f"]),
  infra: scale(["#3b3428", "#6a5a3a", "#9a8f5a", "#c9c08a"]),
  crime: scale(["#2c3440", "#5a4a6a", "#8f4a7a", "#d24a6a"]),
  election: scale(["#b83a3a", "#c98a8a", "#8a9ac9", "#2f5ab8"]),
  opinion: scale(["#9a2a2a", "#b8703a", "#7a7a6a", "#5a8f9a", "#2f6fb8"]),
  intel: scale(["#2c3138", "#3f5a5a", "#4f8f7a", "#9ad8a0"]),
  terrain: scale(["#4f6a3a", "#7a8a4a", "#a08a5a", "#8a6a4a", "#c9c0b0", "#f0ece4"]),
};
const groups = ["Industrial workers", "Farmers", "Business owners", "Middle class"];
let groupIndex = 0;

// ---------- map modes ----------
// each mode: county color, country color, legend, optional icons
const grey = (c) => shade("#3c424b", (c.n - 0.5) * 0.12);
const modes = [
  { key: "1", id: "political", name: "Political", county: (c) => shade(countryColor[840], c.stateTint),
    country: (f) => countryColor[f.id] || muted[f.idx % muted.length],
    legend: () => swatches([["United States", countryColor[840]], ["Canada", countryColor[124]], ["Mexico", countryColor[484]]]) },
  { key: "2", id: "states", name: "States", county: (c) => c.stateColor, country: () => "#2c3138",
    legend: () => note("Each state in its own color. Merging or splitting states recolors here.") },
  { key: "3", id: "cities", name: "Cities", county: (c) => shade("#3c424b", c.urban * 0.5), country: () => "#2a2f36",
    icons: drawCities, legend: () => note("Circle size is population, about 1940.") },
  { key: "4", id: "unrest", name: "Unrest", county: (c) => scales.unrest(c.unrest), country: () => "#2a2f36",
    icons: drawPerimeter, legend: () => bar(scales.unrest, "Calm", "Revolt risk") + note("Dashed ring: a perimeter around Flint.") },
  { key: "5", id: "approval", name: "Approval", county: (c) => scales.approval(c.approval[groupIndex]), country: () => "#2a2f36",
    legend: () => groupPicker() + bar(scales.approval, "Hates you", "Loves you") },
  { key: "6", id: "economy", name: "Unemployment", county: (c) => scales.unemployment(c.unemp), country: () => "#2a2f36",
    legend: () => bar(scales.unemployment, "5%", "35%") },
  { key: "7", id: "infra", name: "Infrastructure", county: (c) => scales.infra(c.infra), country: () => "#2a2f36",
    icons: drawRail, legend: () => bar(scales.infra, "Dirt roads", "Rail and power") },
  { key: "8", id: "military", name: "Military", county: grey, country: () => "#2a2f36", icons: drawBases,
    legend: () => swatches([["Army base", "#d8c27a"], ["Air base", "#7ab8d8"], ["Naval base", "#d88a7a"]]) },
  { key: "9", id: "crime", name: "Crime and police", county: (c) => scales.crime(c.crime), country: () => "#2a2f36",
    legend: () => bar(scales.crime, "Quiet", "Mob country") },
  { key: "0", id: "elections", name: "Elections", county: (c) => scales.election(c.vote), country: () => "#2a2f36",
    legend: () => bar(scales.election, "Republican", "Democrat") + note("1936 projection. Maine and Vermont lean R.") },
  { key: "Q", id: "diplomacy", name: "Diplomacy", county: () => "#e8e2d0", country: (f) => scales.opinion((f.opinion + 100) / 200),
    legend: () => bar(scales.opinion, "Hostile", "Friendly") + note("How each country sees the US."), world: true },
  { key: "W", id: "intel", name: "Intel", county: () => "#2a2f36", country: (f) => scales.intel(f.intel / 100),
    legend: () => bar(scales.intel, "No network", "Deep network"), world: true },
  { key: "E", id: "terrain", name: "Terrain", county: (c) => scales.terrain(c.elev), country: (f) => scales.terrain(f.elev),
    legend: () => bar(scales.terrain, "Lowland", "Mountains") },
];
let mode = modes[0];

// ---------- legend html ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);
function bar(fn, lo, hi) {
  const stops = Array.from({ length: 9 }, (_, i) => fn(i / 8)).join(",");
  return `<div class="bar" style="background:linear-gradient(90deg,${stops})"></div><div class="ends"><span>${esc(lo)}</span><span>${esc(hi)}</span></div>`;
}
const swatches = (list) => list.map(([n, c]) => `<div class="sw"><i style="background:${c}"></i>${esc(n)}</div>`).join("");
const note = (t) => `<p class="note">${esc(t)}</p>`;
const groupPicker = () =>
  `<label class="grp">Group <select id="grp">${groups.map((g, i) => `<option value="${i}"${i === groupIndex ? " selected" : ""}>${esc(g)}</option>`).join("")}</select></label>`;

// ---------- load + build provinces ----------
const W0 = 2000, H0 = 1100;
// ---------- tiny geo kit (replaces d3-geo + topojson-client) ----------
// miller projection, same math as d3's geoMiller
const S = 320, TX = W0 / 2, TY = H0 / 2 + 120, RAD = Math.PI / 180;
function projection([lon, lat]) {
  const phi = Math.max(-89, Math.min(89, lat)) * RAD;
  return [lon * RAD * S + TX, -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi)) * S + TY];
}
// topojson stores arcs as quantized deltas, turn them back into lon/lat once
function decodeArcs(topo) {
  const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
  return topo.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; });
  });
}
function ringOf(ids, arcs) {
  const pts = [];
  for (const i of ids) {
    const a = i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
    for (let j = pts.length ? 1 : 0; j < a.length; j++) pts.push(a[j]);
  }
  return pts;
}
// a "feature" here is { id, properties, polys: [ [ring, ring...], ... ] } in lon/lat
function features(topo, name) {
  const arcs = topo._arcs || (topo._arcs = decodeArcs(topo));
  return topo.objects[name].geometries.map((g) => {
    const list = g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : [];
    return { id: g.id, properties: g.properties || {}, polys: list.map((poly) => poly.map((r) => ringOf(r, arcs))) };
  });
}
function toPath(f) {
  const p = new Path2D();
  for (const poly of f.polys) for (const ring of poly) {
    // rings that cross the 180 line (russia, fiji) get unwrapped so they don't streak across the map
    let prev = ring[0][0], shift = 0;
    ring.forEach(([lon, lat], i) => {
      if (lon - prev > 180) shift -= 360; else if (prev - lon > 180) shift += 360;
      prev = lon;
      const [x, y] = projection([lon + shift, lat]);
      i ? p.lineTo(x, y) : p.moveTo(x, y);
    });
    p.closePath();
  }
  return p;
}
// borders: arcs used by two different shapes that pass the filter (same idea as topojson.mesh)
function meshPath(topo, name, filter) {
  const arcs = topo._arcs || (topo._arcs = decodeArcs(topo));
  const users = new Map();
  for (const g of topo.objects[name].geometries) {
    const list = g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : [];
    for (const poly of list) for (const ring of poly) for (const i of ring) {
      const k = i < 0 ? ~i : i;
      if (!users.has(k)) users.set(k, []);
      users.get(k).push(g);
    }
  }
  const p = new Path2D();
  for (const [k, gs] of users) {
    if (filter && !filter(gs[0], gs[1] || gs[0])) continue;
    let prev = null;
    for (const pt of arcs[k]) {
      const [x, y] = projection(pt);
      prev === null || Math.abs(pt[0] - prev) > 180 ? p.moveTo(x, y) : p.lineTo(x, y);
      prev = pt[0];
    }
  }
  return p;
}
const ringArea = (ring) => {
  let a = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x0, y0] = projection(ring[i]), [x1, y1] = projection(ring[(i + 1) % n]);
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a / 2);
};
const polyArea = (poly) => ringArea(poly[0]);
const biggest = (f) => f.polys.reduce((a, b) => (polyArea(b) > polyArea(a) ? b : a), f.polys[0]);
const areaPx = (f) => f.polys.reduce((t, p) => t + polyArea(p), 0);
function centroidLL(f) {
  const ring = biggest(f)[0];
  let x = 0, y = 0;
  for (const [a, b] of ring) { x += a; y += b; }
  return [x / ring.length, y / ring.length];
}
const centroidPx = (f) => projection(centroidLL(f));
// label spot: the point deepest inside a shape (like the polylabel trick), plus how much room it has
function spotIn(ring) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const inside = (px, py) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const edge = (px, py) => {
    let best = Infinity;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j], [bx, by] = ring[i], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
    return best;
  };
  // ties (like a long rectangle) go to the spot closest to the middle of the shape
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, half = Math.hypot(x1 - x0, y1 - y0) / 2 || 1;
  let best = { x: mx, y: my, d: 0, score: -1 };
  const scan = (cx, cy, w, h, n) => {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const px = cx - w / 2 + (w * i) / n, py = cy - h / 2 + (h * j) / n;
      if (!inside(px, py)) continue;
      const d = edge(px, py), score = d * (1 - 0.35 * (Math.hypot(px - mx, py - my) / half));
      if (score > best.score) best = { x: px, y: py, d, score };
    }
  };
  scan(mx, my, x1 - x0, y1 - y0, 20);
  scan(best.x, best.y, (x1 - x0) / 10, (y1 - y0) / 10, 10);
  return { ...best, inside, edge };
}
const labelSpot = (f) => spotIn(biggest(f)[0].map(projection));
function boundsPx(f) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pt of biggest(f)[0]) { const [x, y] = projection(pt); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [[x0, y0], [x1, y1]];
}
function gratPath() {
  const p = new Path2D();
  for (let lon = -180; lon <= 180; lon += 10) for (let lat = -80; lat <= 80; lat += 2) {
    const [x, y] = projection([lon, lat]); lat === -80 ? p.moveTo(x, y) : p.lineTo(x, y);
  }
  for (let lat = -80; lat <= 80; lat += 10) {
    const [x0, y0] = projection([-180, lat]), [x1, y1] = projection([180, lat]);
    p.moveTo(x0, y0); p.lineTo(x1, y1);
  }
  return p;
}
let provinces = [], counties = [], countries = [], byPickId = new Map();
let meshCounty, meshState, meshNation, meshWorld, graticule, usFeature;
const stateLabels = [];

async function load() {
  // map data is baked into the page (script tags with json), so it works even opened as a plain file
  const baked = (id) => JSON.parse(document.getElementById(id).textContent);
  const us = baked("us-data"), world = baked("world-data");
  const states = features(us, "states");
  const stateInfo = {};
  states.forEach((s, i) => {
    const [lon, lat] = centroidLL(s);
    const big = areaPx(s);
    stateInfo[s.id] = {
      name: s.properties.name, tint: (hash(i, 3, 9) - 0.5) * 0.14, color: muted[(i * 7) % muted.length],
      vote: ["23", "50"].includes(s.id) ? 0.38 : clamp01(0.62 + (fbm(lon / 6, lat / 6, 21) - 0.5) * 0.4 + (lat < 37 ? 0.2 : 0)),
    };
    if (big > 80 || ["09", "10", "11", "44", "34", "24", "25", "33", "50"].indexOf(s.id) === -1)
      { const spot = labelSpot(s); stateLabels.push({ name: s.properties.name.toUpperCase(), xy: [spot.x, spot.y], room: spot.d, size: Math.sqrt(big) }); }
  });

  let pickId = 1;
  for (const f of features(us, "counties")) {
    const [lon, lat] = centroidLL(f);
    const st = stateInfo[f.id.slice(0, 2)] || { name: "", tint: 0, color: muted[0], vote: 0.5 };
    const n = fbm(lon / 2, lat / 2, 1);
    const urban = cityPull(lon, lat, 0.9);
    const ind = near(industrial, lon, lat, 2.2), dust = near(dustBowl, lon, lat, 3);
    const c = {
      kind: "county", name: f.properties.name, state: st.name, lon, lat, n, urban,
      path: toPath(f), pickId, stateTint: st.tint, stateColor: shade(st.color, (n - 0.5) * 0.08),
      unrest: clamp01(ind * 0.75 + dust * 0.6 + (n - 0.5) * 0.3 + gauss(Math.hypot(lon + 83.69, lat - 43.01), 0.5) * 0.6),
      unemp: clamp01(0.3 + ind * 0.4 + dust * 0.35 + (fbm(lon / 4, lat / 4, 5) - 0.5) * 0.5),
      infra: clamp01(cityPull(lon, lat, 3) * 0.8 + (lon > -95 ? 0.25 : 0) + (n - 0.5) * 0.3),
      crime: clamp01(cityPull(lon, lat, 0.7) * 0.9 + gauss(Math.hypot(lon + 87.63, lat - 41.88), 1) * 0.4 + (n - 0.5) * 0.2),
      vote: clamp01(st.vote + (n - 0.5) * 0.35 - urban * 0.05),
      elev: elevation(lon, lat),
      approval: groups.map((_, g) => clamp01(0.55 + (fbm(lon / 5, lat / 5, 40 + g) - 0.5) * 0.9 - (g === 1 ? dust * 0.4 : 0) - (g === 2 ? urban * 0.3 : 0) + (g === 0 ? ind * 0.2 : 0))),
    };
    counties.push(c); byPickId.set(pickId++, c);
  }

  const opinions = { 124: 75, 484: 35, 826: 55, 250: 45, 276: -30, 392: -55, 380: -20, 643: -35, 156: 40, 76: 30, 724: 0, 372: 30, 36: 60, 554: 55, 528: 35 };
  const intel = { 124: 80, 484: 70, 826: 60, 250: 50, 276: 35, 380: 30, 156: 25, 392: 20, 643: 10, 76: 30 };
  features(world, "countries").forEach((f, idx) => {
    if (f.id === "840") { usFeature = f; return; }
    if (!f.polys.length) return;
    const [lon, lat] = centroidLL(f);
    const c = {
      kind: "country", name: f.properties.name, id: Number(f.id), idx, lon, lat, path: toPath(f), pickId,
      opinion: opinions[Number(f.id)] ?? Math.round((hash(idx, 1, 2) - 0.4) * 40), intel: intel[Number(f.id)] ?? Math.round(hash(idx, 5, 2) * 15),
      elev: clamp01(0.35 + (fbm(lon / 8, lat / 8, 9) - 0.5) * 0.7), area: areaPx(f), feature: f,
    };
    countries.push(c); byPickId.set(pickId++, c);
  });
  provinces = [...countries, ...counties];

  meshCounty = meshPath(us, "counties", (a, b) => a !== b && a.id.slice(0, 2) === b.id.slice(0, 2));
  meshState = meshPath(us, "states", (a, b) => a !== b);
  meshNation = meshPath(us, "nation");
  meshWorld = meshPath(world, "countries", (a, b) => a !== b && a.id !== "840" && b.id !== "840");
  graticule = gratPath();
  for (const c of cities) c.xy = projection([c.lon, c.lat]);
  for (const b of bases) b.xy = projection([b.lon, b.lat]);

  // measure label letters with the real font, but don't wait forever if it can't load
  try { await Promise.race([Promise.all([document.fonts.load('700 40px "Barlow Condensed"'), document.fonts.load('800 40px "Archivo"')]), new Promise((r) => setTimeout(r, 1500))]); } catch (e) {}
  buildLabels();
  buildPaper();
  resize();
  flyTo(-94, 38.5, 2.45, true);
  document.getElementById("loading").remove();
}

// ---------- country labels (big text that follows the country's shape, like a paper strategy map) ----------
// how it works: find the deepest point inside the country, find the direction the country is longest in,
// measure how far you can go that way and stay inside, then lay the letters along a gentle curve on that line
let countryLabels = [];
const niceNames = {
  "Dem. Rep. Congo": "Congo", "Central African Rep.": "Central Africa", "S. Sudan": "South Sudan", "W. Sahara": "Western Sahara",
  "Bosnia and Herz.": "Bosnia", "Dominican Rep.": "Dominican Rep", "Eq. Guinea": "Eq Guinea", "Fr. S. Antarctic Lands": "",
  "Falkland Is.": "", "Solomon Is.": "Solomon Islands", "N. Cyprus": "", "Somaliland": "", "Siachen Glacier": "",
};
// hand-placed label lines for big or oddly shaped countries, as [lon, lat] start and end.
// bow is how much the line arches (share of its length). everything else is placed automatically.
const labelPins = {
  Canada: { from: [-119, 56], to: [-77, 52.5], bow: 0.06 },
  Mexico: { from: [-108.5, 28.8], to: [-97.5, 19.6], bow: 0.03 },
  Greenland: { from: [-49, 72.5], to: [-30, 72], bow: 0.05 },
  Russia: { from: [45, 60], to: [135, 63], bow: 0.06 },
  Brazil: { from: [-64, -5], to: [-41, -12], bow: 0.03 },
  China: { from: [83, 37], to: [117, 33], bow: 0.03 },
  Australia: { from: [119, -24], to: [147, -26], bow: 0.03 },
  Argentina: { from: [-68, -32], to: [-64, -42], bow: 0.02 },
  Chile: { from: [-70.5, -22], to: [-72.5, -40], bow: 0.0 },
  Norway: { from: [9, 61], to: [18, 68], bow: 0.02 },
  Japan: { from: [131, 33], to: [141, 39], bow: 0.03 },
  Indonesia: { from: [100, -1], to: [118, -3], bow: 0.02 },
};
function buildLabels() {
  const ref = document.createElement("canvas").getContext("2d");
  const raster = document.createElement("canvas"), rctx = raster.getContext("2d", { willReadFrequently: true });
  ref.font = `800 100px "Archivo", "Arial Black", sans-serif`;
  const list = countries.filter((c) => c.area > 250).map((c) => ({ name: niceNames[c.name] ?? c.name, f: c.feature }));
  list.push({ name: "United States", f: usFeature, home: true });
  countryLabels = [];
  for (const { name, f, home } of list) {
    if (!name || name === "Antarctica") continue;
    const ring = biggest(f)[0].map(projection);
    // rasterize the country into a small grid and build a distance field,
    // so "is this inside" and "how far to the edge" are instant lookups
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const R = 72, cell = Math.max(x1 - x0, y1 - y0) / (R - 4) || 1;
    const gw = Math.ceil((x1 - x0) / cell) + 4, gh = Math.ceil((y1 - y0) / cell) + 4;
    raster.width = gw; raster.height = gh;
    rctx.clearRect(0, 0, gw, gh);
    rctx.beginPath();
    ring.forEach(([x, y], i) => { const qx = (x - x0) / cell + 2, qy = (y - y0) / cell + 2; i ? rctx.lineTo(qx, qy) : rctx.moveTo(qx, qy); });
    rctx.fill();
    const px = rctx.getImageData(0, 0, gw, gh).data;
    const dist = new Float32Array(gw * gh);
    for (let i = 0; i < gw * gh; i++) dist[i] = px[i * 4 + 3] > 127 ? 1e9 : 0;
    // two-pass chamfer distance transform (distance in cells to the nearest outside cell)
    const D1 = 1, D2 = 1.414;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x; if (!dist[i]) continue;
      let v = dist[i];
      if (x > 0) v = Math.min(v, dist[i - 1] + D1);
      if (y > 0) { v = Math.min(v, dist[i - gw] + D1); if (x > 0) v = Math.min(v, dist[i - gw - 1] + D2); if (x < gw - 1) v = Math.min(v, dist[i - gw + 1] + D2); }
      dist[i] = v;
    }
    for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) {
      const i = y * gw + x; if (!dist[i]) continue;
      let v = dist[i];
      if (x < gw - 1) v = Math.min(v, dist[i + 1] + D1);
      if (y < gh - 1) { v = Math.min(v, dist[i + gw] + D1); if (x < gw - 1) v = Math.min(v, dist[i + gw + 1] + D2); if (x > 0) v = Math.min(v, dist[i + gw - 1] + D2); }
      dist[i] = v;
    }
    const edgeAt = (wx, wy) => {
      const gx = Math.round((wx - x0) / cell + 2), gy = Math.round((wy - y0) / cell + 2);
      if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) return 0;
      return dist[gy * gw + gx] * cell;
    };
    let deepest = 0;
    for (let i = 0; i < dist.length; i++) deepest = Math.max(deepest, dist[i]);
    deepest *= cell;
    if (deepest < 3) continue;
    const text = name.toUpperCase();
    const widths = [...text].map((ch) => ref.measureText(ch).width / 100);
    const gap = 0.04; // tight letters by default, spread out later if there is room
    const unit = widths.reduce((t, w) => t + w, 0) + gap * (text.length - 1);
    // area centroid, so labels lean toward the middle of the country's body
    let ax = 0, ay = 0, A = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const cr = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      A += cr; ax += (ring[j][0] + ring[i][0]) * cr; ay += (ring[j][1] + ring[i][1]) * cr;
    }
    const gx = ax / (3 * A || 1), gy = ay / (3 * A || 1);
    const half = Math.hypot(x1 - x0, y1 - y0) / 2 || 1, step = cell;
    // try lots of spots and a few angles, keep the one where the biggest text fits
    let best = null;
    const pin = labelPins[name];
    if (pin) {
      // hand-placed line for big, awkward countries (the same trick real strategy games use)
      const [sx0, sy0] = projection(pin.from), [sx1, sy1] = projection(pin.to);
      const len = Math.hypot(sx1 - sx0, sy1 - sy0);
      best = { size: Math.min((len * 0.95) / unit, pin.max ? pin.max : Infinity), ang: Math.atan2(sy1 - sy0, sx1 - sx0), len, cx: (sx0 + sx1) / 2, cy: (sy0 + sy1) / 2, bow: pin.bow ?? 0.04, pinned: true };
    }
    const angles = [0, -0.1, 0.1, -0.2, 0.2, -0.3, 0.3];
    for (let cy0 = 0; cy0 < gh && !pin; cy0 += 2) for (let cx0 = 0; cx0 < gw; cx0 += 2) {
      const clearCells = dist[cy0 * gw + cx0];
      if (clearCells * cell < deepest * 0.3) continue;
      const px = (cx0 - 2) * cell + x0, py = (cy0 - 2) * cell + y0, clear = clearCells * cell;
      for (const ang of angles) {
        const ux = Math.cos(ang), uy = Math.sin(ang), keep = clear * 0.45;
        const reach = (dir) => {
          let t = 0;
          while (t < half * 2 && edgeAt(px + ux * (t + step) * dir, py + uy * (t + step) * dir) >= keep) t += step;
          return t;
        };
        const back = reach(-1), fwd = reach(1);
        const size = Math.min(((back + fwd) * 0.86) / unit, clear * 1.25);
        const central = 1 - 0.3 * (Math.hypot(px - gx, py - gy) / half);
        const score = size * central * (1 - 0.9 * Math.abs(ang));
        if (!best || score > best.score) best = { score, size, ang, len: back + fwd, cx: px + ux * ((fwd - back) / 2), cy: py + uy * ((fwd - back) / 2) };
      }
    }
    if (!best || best.size < 2) continue;
    const { size, ang, cx, cy, len, pinned, bow } = best;
    const ux = Math.cos(ang), uy = Math.sin(ang), nx = uy, ny = -ux;
    // if the name is limited by height, spread the letters out to use the length (like M E X I C O)
    const letters = widths.reduce((t, w) => t + w, 0) * size;
    const want = len * (pinned ? 0.95 : 0.8);
    const spread = text.length > 1 ? Math.min(size * 1.1, Math.max(gap * size, (want - letters) / (text.length - 1))) : 0;
    const total = letters + spread * (text.length - 1);
    // follow the middle of the country: at a few points along the line, measure room above and below,
    // then fit a smooth curve through the midpoints so the text bends with the shape
    const room = (x, y, dx, dy) => { let t = 0; while (t < len && edgeAt(x + dx * (t + cell), y + dy * (t + cell)) > 0) t += cell; return t; };
    const samples = [];
    for (let i = 0; i <= 8; i++) {
      const t = -total / 2 + (total * i) / 8, bx = cx + ux * t, by = cy + uy * t;
      if (edgeAt(bx, by) <= 0) continue; // over a bay or lake, skip it
      const up = room(bx, by, nx, ny), down = room(bx, by, -nx, -ny);
      samples.push([t, (up - down) / 2]);
    }
    // least squares fit o(t) = a t^2 + b t + c
    let S0 = 0, S1 = 0, S2 = 0, S3 = 0, S4 = 0, Y0 = 0, Y1 = 0, Y2 = 0;
    for (const [t, o] of samples) { S0++; S1 += t; S2 += t * t; S3 += t ** 3; S4 += t ** 4; Y0 += o; Y1 += o * t; Y2 += o * t * t; }
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const M = [[S4, S3, S2], [S3, S2, S1], [S2, S1, S0]], D = samples.length >= 3 ? det(M) || 1 : 0;
    let qa = D ? det([[Y2, S3, S2], [Y1, S2, S1], [Y0, S1, S0]]) / D : 0;
    let qb = D ? det([[S4, Y2, S2], [S3, Y1, S1], [S2, Y0, S0]]) / D : 0;
    let qc = D ? det([[S4, S3, Y2], [S3, S2, Y1], [S2, S1, Y0]]) / D : 0;
    // keep the bend gentle and don't let it drift too far off the line we tested
    const halfT = total / 2 || 1, maxBow = total * 0.08;
    if (Math.abs(qa * halfT * halfT) > maxBow) qa = (Math.sign(qa) * maxBow) / (halfT * halfT);
    // only a small extra tilt from the fit, so names stay close to level
    qb = Math.max(-0.08, Math.min(0.08, qb));
    qc = Math.max(-size * 0.6, Math.min(size * 0.6, qc));
    if (pinned) { qa = (-4 * bow) / (total || 1); qb = 0; qc = bow * total; } // a clean arch for hand-placed names
    const curve = (t) => qa * t * t + qb * t + qc, slope = (t) => 2 * qa * t + qb;
    const chars = [];
    let at = -total / 2;
    [...text].forEach((ch, i) => {
      const w = widths[i] * size, mid = at + w / 2, o = curve(mid);
      // normal points "up" the page, and a positive slope tilts letters counterclockwise
      chars.push({ ch, x: cx + ux * mid + nx * o, y: cy + uy * mid + ny * o, rot: ang - Math.atan(slope(mid)) });
      at += w + spread;
    });
    countryLabels.push({ size, chars, home });
  }
}
function drawCountryLabels(k) {
  ctx.save();
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  for (const l of countryLabels) {
    const screen = l.size * k;
    // too small to read, or so big you're zoomed into the country: fade it out
    // the us name hands off to the state names as you zoom in (they start at zoom 4.6)
    const fadeOut = l.home ? clamp01((4.9 - k) / 0.9) : clamp01((150 - screen) / 40);
    const alpha = clamp01((screen - 9) / 6) * fadeOut;
    if (alpha <= 0.02) continue;
    ctx.globalAlpha = alpha;
    // dark letters with a thin light edge, like the names printed on a strategy map
    ctx.font = `800 ${l.size}px "Archivo", "Arial Black", sans-serif`;
    ctx.lineWidth = Math.max(1.2 / k, l.size * 0.045);
    ctx.strokeStyle = "rgba(214,222,232,.7)";
    ctx.fillStyle = "rgba(22,26,34,.62)";
    for (const c of l.chars) {
      ctx.setTransform(dpr * k * Math.cos(c.rot), dpr * k * Math.sin(c.rot), -dpr * k * Math.sin(c.rot), dpr * k * Math.cos(c.rot), dpr * (c.x * k + cam.x + ox), dpr * (c.y * k + cam.y));
      ctx.strokeText(c.ch, 0, 0);
      ctx.fillText(c.ch, 0, 0);
    }
  }
  ctx.restore();
}

// ---------- paper texture ----------
let paper;
function buildPaper() {
  const t = document.createElement("canvas");
  t.width = t.height = 256;
  const g = t.getContext("2d"), img = g.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const x = i % 256, y = (i / 256) | 0;
    const v = 128 + (fbm(x / 18, y / 18, 77) - 0.5) * 70 + (hash(x, y, 4) - 0.5) * 26;
    img.data.set([v, v * 0.97, v * 0.9, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  paper = ctx.createPattern(t, "repeat");
}

// ---------- camera ----------
const cam = { x: 0, y: 0, k: 1 };
let dpr = 1, vw = 0, vh = 0;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  vw = canvas.clientWidth; vh = canvas.clientHeight;
  canvas.width = vw * dpr; canvas.height = vh * dpr;
  pick.width = vw; pick.height = vh;
  schedule(true);
}
function flyTo(lon, lat, k) {
  const [x, y] = projection([lon, lat]);
  cam.k = k * Math.min(vw / 1400, vh / 800) * 1.4;
  cam.x = vw / 2 - x * cam.k; cam.y = vh / 2 - y * cam.k;
  schedule(true);
}
const toWorld = (sx, sy) => [(sx - cam.x) / cam.k, (sy - cam.y) / cam.k];
// ---------- wrap-around world ----------
// one trip around the globe in map units (360 degrees with this projection)
const WORLD_W = 2 * Math.PI * S, WORLD_LEFT = TX - Math.PI * S;
let ox = 0, screenBoxes = [];
// keep the camera's x in one lap of the world so numbers don't drift while you pan forever
function wrapCam() {
  const lap = WORLD_W * cam.k;
  while (cam.x > 0) cam.x -= lap;
  while (cam.x < -lap) cam.x += lap;
  // up and down don't wrap: stop at the arctic and antarctica
  const top = projection([0, 84])[1] * cam.k, bottom = projection([0, -62])[1] * cam.k;
  if (bottom - top < vh - 48) cam.y = (vh + 48) / 2 - (top + bottom) / 2;
  else cam.y = Math.min(48 - top, Math.max(vh - bottom, cam.y));
}
// which copies of the world (..., -1, 0, 1, ...) touch the screen right now
function worldCopies() {
  const lap = WORLD_W * cam.k, left = WORLD_LEFT * cam.k + cam.x, list = [];
  for (let n = Math.floor(-left / lap) - 1; left + n * lap < vw; n++) if (left + (n + 1) * lap > 0) list.push(n);
  return list;
}
function zoomAt(sx, sy, f) {
  const k = Math.max(0.5, Math.min(1400, cam.k * f));
  const [wx, wy] = toWorld(sx, sy);
  cam.k = k; cam.x = sx - wx * k; cam.y = sy - wy * k;
  schedule(true);
}

// ---------- drawing ----------
// hooks the ui layer fills in (kept as plain variables so the map works without it)
let uiTipFor = null, uiSuppressLabels = false, uiDrawWorld = null, uiAfterDraw = null, uiClick = null, uiHover = null, uiStart = null, uiKeyGrab = null;
let frameQueued = false, pickDirty = true, pickTimer = 0, showIds = false, fade = null;
function schedule(dirtyPick) {
  if (dirtyPick) { pickDirty = true; clearTimeout(pickTimer); pickTimer = setTimeout(renderPick, 140); }
  if (!frameQueued) { frameQueued = true; requestAnimationFrame(draw); }
}
function draw() {
  frameQueued = false;
  if (!provinces.length) return;
  const k = cam.k;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sea = ctx.createLinearGradient(0, 0, 0, vh);
  sea.addColorStop(0, "#1a2430"); sea.addColorStop(1, "#121a23");
  ctx.fillStyle = sea; ctx.fillRect(0, 0, vw, vh);

  wrapCam();
  const copies = worldCopies();
  // the world wraps east to west, so draw a copy of it for every place it shows up on screen
  const world = (n) => { ox = n * WORLD_W * k; ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (cam.x + ox), dpr * cam.y); };
  for (const n of copies) {
    world(n);
    ctx.strokeStyle = "rgba(160,190,210,.06)"; ctx.lineWidth = 1 / k; ctx.stroke(graticule);
    if (showIds) {
      for (const p of provinces) { ctx.fillStyle = `hsl(${(p.pickId * 137.5) % 360},70%,${45 + (p.pickId % 3) * 8}%)`; ctx.fill(p.path); }
    } else {
      for (const c of countries) { ctx.fillStyle = mode.country(c); ctx.fill(c.path); }
      for (const c of counties) { ctx.fillStyle = mode.county(c); ctx.fill(c.path); }
    }
  }
  if (!showIds) {
    // paper grain over everything, lighter where it matters
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.22; ctx.fillStyle = paper; ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }
  for (const n of copies) {
    if (showIds) break;
    world(n);
    // borders: faint counties, thin states, thick glowing nation
    if (k > 2.2) { ctx.strokeStyle = `rgba(15,18,22,${Math.min(0.35, (k - 2.2) * 0.12)})`; ctx.lineWidth = 0.5 / k; ctx.stroke(meshCounty); }
    ctx.strokeStyle = "rgba(15,18,22,.55)"; ctx.lineWidth = 0.9 / k; ctx.stroke(meshWorld);
    ctx.strokeStyle = "rgba(15,18,22,.6)"; ctx.lineWidth = Math.max(0.6, Math.min(1.6, k / 3)) / k; ctx.stroke(meshState);
    ctx.strokeStyle = "rgba(10,12,16,.35)"; ctx.lineWidth = 5 / k; ctx.stroke(meshNation);
    ctx.strokeStyle = "rgba(230,225,205,.55)"; ctx.lineWidth = 1.2 / k; ctx.stroke(meshNation);
    if (mode.icons) mode.icons(k);
    drawCountryLabels(k);
    if (uiDrawWorld) uiDrawWorld(k);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!showIds) { screenBoxes = []; for (const n of copies) { ox = n * WORLD_W * k; drawScreenLabels(k); } }
  ox = 0;
  // vignette
  const v = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.45)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, vw, vh);
  if (fade) {
    const t = (performance.now() - fade.start) / 220;
    if (t < 1) { ctx.globalAlpha = 1 - t; ctx.drawImage(fade.img, 0, 0, vw, vh); ctx.globalAlpha = 1; schedule(); }
    else fade = null;
  }
  if (uiAfterDraw) uiAfterDraw();
}
const sx = (p) => p[0] * cam.k + cam.x + ox, sy = (p) => p[1] * cam.k + cam.y;
function drawScreenLabels(k) {
  if (uiSuppressLabels) return;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const boxes = screenBoxes;
  const free = (x, y, w, h) => {
    if (boxes.some((b) => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1])) return false;
    boxes.push([x, y, w, h]); return true;
  };
  if (k > 4.6 && k < 14 && !mode.world) {
    ctx.globalAlpha = clamp01((k - 4.6) / 1.2) * clamp01((14 - k) / 3);
    ctx.lineJoin = "round";
    for (const s of stateLabels.sort((a, b) => b.size - a.size)) {
      const x = sx(s.xy), y = sy(s.xy);
      if (x < -50 || y < -20 || x > vw + 50 || y > vh + 20) continue;
      // size the text to the room the state has, and skip it if it can't fit
      const room = s.room * k;
      if (room < 7) continue;
      // try the best size first, then smaller ones, before giving up on a crowded spot
      let size = Math.round(Math.max(10, Math.min(15, room * 0.5))), w = 0, placed = false;
      for (; size >= 9 && !placed; size -= 2) {
        ctx.font = `600 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
        ctx.letterSpacing = size > 11 ? "0.06em" : "0.02em";
        w = ctx.measureText(s.name).width;
        placed = w <= room * 5 && free(x - w / 2 - 2, y - size / 2, w + 4, size);
      }
      if (!placed) continue;
      ctx.strokeStyle = "rgba(16,19,24,.55)"; ctx.lineWidth = 3; ctx.strokeText(s.name, x, y);
      ctx.fillStyle = "rgba(244,240,228,.9)"; ctx.fillText(s.name, x, y);
    }
    ctx.letterSpacing = "0px";
    ctx.globalAlpha = 1;
  }
  if ((k > 5.5 || mode.id === "cities") && !mode.world) {
    for (const c of cities) {
      const x = sx(c.xy), y = sy(c.xy);
      if (mode.id !== "cities") { ctx.fillStyle = "#f0ece0"; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
      if (k < 8 && c.pop < 0.8 && mode.id !== "cities") continue;
      ctx.font = `500 12px Inter, sans-serif`;
      const w = ctx.measureText(c.name).width + 8;
      if (!free(x + 5, y - 16, w, 14)) continue;
      ctx.textAlign = "left"; ctx.fillStyle = "rgba(10,12,16,.8)"; ctx.fillText(c.name, x + 7, y - 8);
      ctx.fillStyle = "#f3efe4"; ctx.fillText(c.name, x + 6, y - 9); ctx.textAlign = "center";
    }
  }
}
function drawCities(k) {
  for (const c of cities) {
    const r = (4 + Math.sqrt(c.pop) * 7) / k;
    ctx.beginPath(); ctx.arc(c.xy[0], c.xy[1], r, 0, 7);
    ctx.fillStyle = "rgba(240,190,90,.35)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,220,140,.9)"; ctx.lineWidth = 1.4 / k; ctx.stroke();
  }
}
function drawRail(k) {
  const at = Object.fromEntries(cities.map((c) => [c.name, c.xy]));
  ctx.setLineDash([6 / k, 3 / k]); ctx.strokeStyle = "rgba(25,22,18,.85)"; ctx.lineWidth = 2.4 / k;
  for (const [a, b] of rail) { ctx.beginPath(); ctx.moveTo(...at[a]); ctx.lineTo(...at[b]); ctx.stroke(); }
  ctx.setLineDash([]);
}
function drawBases(k) {
  const col = { army: "#d8c27a", air: "#7ab8d8", naval: "#d88a7a" };
  for (const b of bases) {
    const s = 6 / k, [x, y] = b.xy;
    ctx.fillStyle = col[b.type]; ctx.strokeStyle = "rgba(10,12,16,.9)"; ctx.lineWidth = 1.2 / k;
    ctx.beginPath();
    if (b.type === "army") ctx.rect(x - s, y - s, s * 2, s * 2);
    else if (b.type === "air") { ctx.moveTo(x, y - s * 1.2); ctx.lineTo(x + s * 1.1, y + s); ctx.lineTo(x - s * 1.1, y + s); ctx.closePath(); }
    else ctx.arc(x, y, s, 0, 7);
    ctx.fill(); ctx.stroke();
    if (k > 5) {
      ctx.font = `600 ${11 / k}px Inter, sans-serif`; ctx.fillStyle = "#f3efe4"; ctx.textAlign = "left";
      ctx.fillText(b.name, x + s * 1.6, y + 4 / k);
    }
  }
}
function drawPerimeter(k) {
  const [x, y] = projection([-83.69, 43.01]);
  const t = performance.now() / 600;
  ctx.setLineDash([5 / k, 4 / k]); ctx.lineDashOffset = -t * 4 / k;
  ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = 2 / k;
  ctx.beginPath(); ctx.arc(x, y, 14 / Math.sqrt(k) , 0, 7); ctx.stroke(); ctx.setLineDash([]);
  if (k > 3) { ctx.font = `700 ${12 / k}px "Barlow Condensed", sans-serif`; ctx.fillStyle = "#ffd24a"; ctx.textAlign = "center"; ctx.fillText("PERIMETER: FLINT", x, y - 18 / Math.sqrt(k)); }
  schedule();
}

// ---------- the province color trick ----------
const idColor = (id) => `rgb(${id & 255},${(id >> 8) & 255},${(id >> 16) & 255})`;
function renderPick() {
  if (!provinces.length) return;
  pctx.setTransform(1, 0, 0, 1, 0, 0);
  pctx.fillStyle = "#000"; pctx.fillRect(0, 0, vw, vh);
  for (const n of worldCopies()) {
    pctx.setTransform(cam.k, 0, 0, cam.k, cam.x + n * WORLD_W * cam.k, cam.y);
    for (const p of provinces) { pctx.fillStyle = idColor(p.pickId); pctx.fill(p.path); }
  }
  pickDirty = false;
}
function provinceAt(x, y) {
  if (pickDirty) renderPick();
  const d = pctx.getImageData(x | 0, y | 0, 1, 1).data;
  return byPickId.get(d[0] | (d[1] << 8) | (d[2] << 16));
}

// ---------- ui ----------
const tip = document.getElementById("tip");
function describe(p) {
  if (p.kind === "country") {
    if (mode.id === "diplomacy") return `Opinion of the US: ${p.opinion > 0 ? "+" : ""}${p.opinion}`;
    if (mode.id === "intel") return `Network reach: ${p.intel}%`;
    return "AI nation";
  }
  const pct = (v) => Math.round(v * 100) + "%";
  switch (mode.id) {
    case "unrest": return `Revolt risk ${pct(p.unrest)}`;
    case "approval": return `${groups[groupIndex]}: ${pct(p.approval[groupIndex])} approve`;
    case "economy": return `Unemployment ${Math.round(5 + p.unemp * 30)}%`;
    case "infra": return `Infrastructure ${pct(p.infra)}`;
    case "crime": return `Crime ${pct(p.crime)}`;
    case "elections": return p.vote >= 0.5 ? `D +${Math.round((p.vote - 0.5) * 60)}` : `R +${Math.round((0.5 - p.vote) * 60)}`;
    case "terrain": return p.elev > 0.6 ? "Mountains" : p.elev > 0.35 ? "Hills" : "Plains";
    default: return `Province #${p.pickId}`;
  }
}
function setMode(m) {
  if (m === mode) return;
  const snap = document.createElement("canvas"); snap.width = canvas.width; snap.height = canvas.height;
  snap.getContext("2d").drawImage(canvas, 0, 0);
  fade = { img: snap, start: performance.now() };
  mode = m;
  document.querySelectorAll("#modes button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.id === m.id));
  document.getElementById("modeName").textContent = m.name;
  document.getElementById("legend").innerHTML = m.legend();
  const g = document.getElementById("grp");
  if (g) g.onchange = () => { groupIndex = +g.value; schedule(); };
  if (m.world && cam.k > 2) flyTo(-45, 35, 1.05);
  schedule();
}
const shortName = { political: "Borders", states: "States", cities: "Cities", unrest: "Unrest", approval: "Support", economy: "Jobs", infra: "Infra", military: "Army", crime: "Crime", elections: "Votes", diplomacy: "Diplo", intel: "Intel", terrain: "Land" };
document.getElementById("modes").innerHTML = modes
  .map((m) => `<button data-id="${m.id}" aria-pressed="${m === mode}" title="${esc(m.name)} (${m.key})">${esc(shortName[m.id] || m.name)}</button>`).join("");
document.getElementById("modes").onclick = (e) => {
  const b = e.target.closest("button"); if (b) setMode(modes.find((m) => m.id === b.dataset.id));
};
document.getElementById("legend").innerHTML = mode.legend();
document.getElementById("ids").onclick = (e) => {
  showIds = !showIds; e.currentTarget.setAttribute("aria-pressed", showIds); schedule();
};
document.getElementById("zin").onclick = () => zoomAt(vw / 2, vh / 2, 1.6);
document.getElementById("zout").onclick = () => zoomAt(vw / 2, vh / 2, 1 / 1.6);
document.getElementById("home").onclick = () => flyTo(-94, 38.5, 2.45);
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "SELECT") return;
  if (uiKeyGrab && uiKeyGrab(e)) return;
  const m = modes.find((m) => m.key === e.key.toUpperCase());
  if (m) setMode(m);
  if (e.key === "i" || e.key === "I") document.getElementById("ids").click();
  // - and = zoom out and in (+ works too)
  if (e.key === "-" || e.key === "_") zoomAt(vw / 2, vh / 2, 1 / 1.4);
  if (e.key === "=" || e.key === "+") zoomAt(vw / 2, vh / 2, 1.4);
});

// pointer: drag to pan, wheel or pinch to zoom
const pts = new Map();
let pinch = 0;
let downAt = null;
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); tip.hidden = true; downAt = [e.offsetX, e.offsetY]; });
canvas.addEventListener("pointermove", (e) => {
  const prev = pts.get(e.pointerId);
  if (!prev) {
    const p = provinceAt(e.offsetX, e.offsetY);
    canvas.classList.toggle("pointing", !!(uiHover && uiHover(e.offsetX, e.offsetY)));
    const custom = uiTipFor && uiTipFor(e.offsetX, e.offsetY);
    if (custom) {
      tip.hidden = false; tip.innerHTML = custom;
      tip.style.transform = `translate(${Math.min(e.offsetX + 16, vw - 240)}px,${e.offsetY + 16}px)`;
      return;
    }
    if (p) {
      tip.hidden = false;
      tip.innerHTML = `<b>${esc(p.name)}</b>${p.state ? `<span>${esc(p.state)}</span>` : ""}<em>${esc(describe(p))}</em>`;
      tip.style.transform = `translate(${Math.min(e.offsetX + 14, vw - 220)}px,${e.offsetY + 14}px)`;
    } else tip.hidden = true;
    return;
  }
  if (pts.size === 2) {
    pts.set(e.pointerId, [e.offsetX, e.offsetY]);
    const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch);
    pinch = d; return;
  }
  cam.x += e.offsetX - prev[0]; cam.y += e.offsetY - prev[1];
  pts.set(e.pointerId, [e.offsetX, e.offsetY]);
  schedule(true);
});
const up = (e) => {
  // a press that barely moved is a click, not a drag
  if (downAt && pts.size === 1 && Math.hypot(e.offsetX - downAt[0], e.offsetY - downAt[1]) < 5 && uiClick && e.type === "pointerup") uiClick(e.offsetX, e.offsetY);
  downAt = null;
  pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
};
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
canvas.addEventListener("pointerleave", () => { if (!pts.size) tip.hidden = true; });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
canvas.addEventListener("dblclick", (e) => zoomAt(e.offsetX, e.offsetY, 2));
new ResizeObserver(resize).observe(canvas);

// @UI@
load().then(() => { if (uiStart) uiStart(); }).catch((err) => { document.getElementById("loading").textContent = "Map failed to load: " + err.message; });

}
