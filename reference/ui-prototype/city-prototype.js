// ---------- city editor: keep zooming into a city and the map turns into the city ----------
// ui prototype only. blocks are generated from the real county shapes, so the city sits on the
// real coastline (chicago stops at lake michigan). zoning paint works so you can feel the tools,
// nothing else is simulated yet.

const CITY_IN = 50, CITY_FULL = 120; // zoom where the city starts to show, and where it's fully in
const city = { active: null, alpha: 0, tool: "zone", sub: "res", view: "zones", hover: null, cache: new Map() };
const zones = {
  res: { name: "Residential", color: "#8ea06a", roof: "#a9b985" },
  dense: { name: "Apartments", color: "#6f8f5a", roof: "#8aa876" },
  com: { name: "Commercial", color: "#5f86ae", roof: "#7ea2c6" },
  office: { name: "Offices", color: "#47678f", roof: "#6383ab" },
  ind: { name: "Industrial", color: "#b58a52", roof: "#cfa46a" },
  park: { name: "Park", color: "#4f7a45", roof: "#5f8c52" },
  gov: { name: "Government", color: "#9a7fa8", roof: "#b39ac0" },
  open: { name: "Open land", color: "#7c7462", roof: "#8f8673" },
};
const mayors = { Chicago: "Edward J. Kelly", "New York": "Fiorello La Guardia", Detroit: "Frank Couzens", "Los Angeles": "Frank L. Shaw", Philadelphia: "S. Davis Wilson" };
const hoods = {
  Chicago: [["The Loop", -87.632, 41.881], ["Near North", -87.632, 41.9], ["Lincoln Park", -87.645, 41.922], ["Lakeview", -87.66, 41.94], ["West Side", -87.7, 41.88], ["Back of the Yards", -87.66, 41.81], ["Hyde Park", -87.595, 41.8], ["South Chicago", -87.56, 41.74], ["Pullman", -87.61, 41.69], ["Uptown", -87.66, 41.966]],
};

function cityOn() { return city.alpha > 0.6 && !!city.active; }

// build the block grid for one city (cached)
function buildCity(c) {
  if (city.cache.has(c.name)) return city.cache.get(c.name);
  const probe = document.createElement("canvas").getContext("2d");
  const near = counties.filter((k) => Math.hypot(k.lon - c.lon, k.lat - c.lat) < 0.75);
  const onLand = (x, y) => near.some((k) => probe.isPointInPath(k.path, x, y));
  const land = new Map(); // land test per grid cell, done once
  const landAt = (i, j, x, y) => { const key = i + "," + j; if (!land.has(key)) land.set(key, onLand(x, y)); return land.get(key); };
  const step = 0.0065; // degrees per block, stylized (real blocks are smaller)
  const [cx, cy] = c.xy;
  const bw = projection([c.lon + step, c.lat])[0] - cx;
  const bh = cy - projection([c.lon, c.lat + step])[1];
  const radius = 0.085 + Math.sqrt(c.pop) * 0.075; // bigger cities spread further
  const n = Math.ceil(radius / step);
  const blocks = [], byKey = new Map(), water = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const lon = c.lon + i * step, lat = c.lat + j * step;
    const d = Math.hypot(i * step, j * step * 1.25) / radius;
    // ragged edge so the city fades out into farms instead of a perfect circle
    if (d > 1 + (fbm(i / 6, j / 6, 88) - 0.5) * 0.45) continue;
    const x = cx + i * bw, y = cy - j * bh;
    if (!landAt(i, j, x + bw / 2, y + bh / 2)) continue;
    // avenues every 8 blocks and a river that cuts west from downtown
    if (i % 8 === 0 || j % 8 === 0) continue;
    const river = Math.abs(j - Math.round(Math.sin(i / 9) * 3) - 1);
    if (c.name === "Chicago" && i < 2 && river < 1) { water.push([x, y]); continue; }
    const wet = !landAt(i + 2, j, x + bw * 2.5, y + bh / 2) || !landAt(i - 2, j, x - bw * 1.5, y + bh / 2);
    const nz = fbm(i / 7, j / 7, 41), core = d < 0.13;
    let zone = core ? (nz > 0.5 ? "office" : "com")
      : wet && d < 0.8 ? "park"
      : (j < -6 && nz > 0.45) || (river < 3 && i < -3) ? "ind"
      : d < 0.35 && nz > 0.55 ? "dense"
      : fbm(i / 2, j / 2, 7) > 0.74 ? "park"
      : d > 0.82 && nz < 0.4 ? "open"
      : (i * 7 + j * 13) % 97 === 0 ? "gov" : "res";
    const height = zone === "office" ? 6 + (1 - d) * 14 : zone === "com" ? 3 + (1 - d) * 5 : zone === "dense" ? 2.6 : zone === "ind" ? 1.6 : zone === "res" ? 0.8 : zone === "gov" ? 2 : 0;
    const b = {
      i, j, x, y, zone, height,
      value: clamp01(1 - d + (nz - 0.5) * 0.4 + (wet ? 0.15 : 0)),
      crime: clamp01(0.25 + (zone === "ind" ? 0.25 : 0) + (fbm(i / 5, j / 5, 12) - 0.5) * 0.7),
      smoke: clamp01(zone === "ind" ? 0.75 : 0.1 + Math.max(0, 0.6 - Math.hypot(i + 10, j + 12) / 25)),
      traffic: clamp01(1 - d * 1.2 + (i % 8 === 1 || j % 8 === 1 ? 0.3 : 0)),
    };
    blocks.push(b); byKey.set(i + "," + j, b);
  }
  blocks.sort((p, q) => p.y - q.y); // north to south, so taller buildings overlap the right way
  const data = { c, blocks, byKey, water, bw, bh, step, labels: (hoods[c.name] || []).map(([t, lo, la]) => ({ t, xy: projection([lo, la]) })) };
  city.cache.set(c.name, data);
  return data;
}

const viewScale = {
  value: scale(["#4a3c30", "#8a7a52", "#c9b46a", "#e8dca0"]),
  crime: scales.crime, smoke: scale(["#5a6a50", "#8a8a5a", "#9a6a3a", "#4a2a1a"]), traffic: scale(["#4f6a4f", "#c9b45a", "#c9622f", "#8f1f1f"]),
};
// draw the active city in world coordinates (called inside the map's world transform)
function drawCity(k) {
  // pick the city closest to the middle of the screen
  const [wx, wy] = toWorld(vw / 2, vh / 2);
  let best = null, bd = Infinity;
  for (const c of cities) {
    const lap = WORLD_W, dx = ((c.xy[0] - wx) % lap + lap * 1.5) % lap - lap / 2;
    const d = Math.hypot(dx, c.xy[1] - wy) * k;
    if (d < bd) { bd = d; best = c; }
  }
  const target = best && bd < Math.max(vw, vh) * 0.9 && k > CITY_IN ? best : null;
  const a = target ? clamp01((k - CITY_IN) / (CITY_FULL - CITY_IN)) : 0;
  if (target !== city.active || Math.abs(a - city.alpha) > 0.01) setCityUi(target, a);
  if (!target || a <= 0) return;
  const data = buildCity(target);
  const { bw, bh } = data, gap = 0.16;
  ctx.save();
  // dim the rest of the map so the city is the focus
  const [ax, ay] = toWorld(0, 0), [bx, by] = toWorld(vw, vh), off = ox / k;
  ctx.fillStyle = `rgba(8,10,14,${0.5 * a})`; ctx.fillRect(ax - off, ay, bx - ax, by - ay);
  ctx.globalAlpha = a;
  // asphalt under the city: the gaps between blocks read as streets
  ctx.fillStyle = "#3b3a33";
  for (const b of data.blocks) ctx.fillRect(b.x - bw * 0.5, b.y - bh * 0.5, bw * 2, bh * 2);
  ctx.fillStyle = "#1d2b37";
  for (const [x, y] of data.water) ctx.fillRect(x, y, bw, bh);
  const lift = Math.min(1, k / 300); // buildings only get tall once you're close
  for (const b of data.blocks) {
    const zx = b.x + bw * gap / 2, zy = b.y + bh * gap / 2, w = bw * (1 - gap), h = bh * (1 - gap);
    const z = zones[b.zone];
    let fill = z.color;
    if (city.view !== "zones") fill = viewScale[city.view](b[city.view]);
    const up = Math.min(1, b.height / 20) * lift * bh * 0.75;
    if (up > 0.0001) { ctx.fillStyle = "rgba(10,10,8,.45)"; ctx.fillRect(zx + up * 0.6, zy + up * 0.2, w, h); }
    ctx.fillStyle = fill; ctx.fillRect(zx, zy - up, w, h);
    if (up > 0.0001 && city.view === "zones") { ctx.fillStyle = z.roof; ctx.fillRect(zx + w * 0.12, zy - up + h * 0.12, w * 0.76, h * 0.5); }
  }
  // brush outline under the cursor
  if (city.hover) {
    const b = city.hover, t = tools[city.tool];
    ctx.strokeStyle = t.brush || "#ffd24a"; ctx.lineWidth = 2 / k;
    const r = city.tool === "zone" ? 1 : 0;
    ctx.strokeRect(b.x - r * bw, b.y - r * bh, bw * (1 + 2 * r), bh * (1 + 2 * r));
  }
  // neighborhood names
  if (k > 90) {
    ctx.font = `800 ${16 / k}px "Barlow Condensed", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    for (const l of data.labels) {
      ctx.lineWidth = 3.5 / k; ctx.strokeStyle = "rgba(18,20,24,.75)"; ctx.strokeText(l.t.toUpperCase(), l.xy[0], l.xy[1]);
      ctx.fillStyle = "#f2ead6"; ctx.fillText(l.t.toUpperCase(), l.xy[0], l.xy[1]);
    }
  }
  ctx.restore();
  if (a < 1 || city.hover) schedule();
}

function blockAt(x, y) {
  if (!city.active) return null;
  const data = buildCity(city.active), [wx, wy] = toWorld(x, y);
  // undo the world wrap for the copy the city is drawn on
  const lap = WORLD_W, cx = data.c.xy[0];
  const ux = cx + (((wx - cx) % lap) + lap * 1.5) % lap - lap / 2;
  const i = Math.floor((ux - cx) / data.bw), j = Math.ceil((data.c.xy[1] - wy) / data.bh);
  return data.byKey.get(i + "," + j) || null;
}
function cityHover(x, y) {
  const b = blockAt(x, y);
  if (b !== city.hover) { city.hover = b; schedule(); }
  return !!b;
}
uiTipFor = (x, y) => {
  if (!cityOn()) return null;
  const b = blockAt(x, y);
  if (!b) return null;
  const z = zones[b.zone], money = "$".repeat(1 + Math.round(b.value * 3));
  return `<b>${esc(z.name)}</b><span>Block ${Math.abs(b.i * 91 + b.j * 17) % 900 + 100}, ${esc(city.active.name)}</span><em>Land value ${money} · Crime ${pct(b.crime)} · Smoke ${pct(b.smoke)}</em>`;
};
function cityClick(x, y) {
  const b = blockAt(x, y);
  if (!b) return false;
  const t = tools[city.tool], opt = t.opts.find((o) => o.id === city.sub);
  if (city.tool === "zone") {
    const data = buildCity(city.active);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const nb = data.byKey.get(b.i + di + "," + (b.j + dj));
      if (nb) { nb.zone = city.sub; nb.height = { res: 0.8, dense: 2.6, com: 4, office: 9, ind: 1.6, park: 0, gov: 2, open: 0 }[city.sub]; }
    }
  } else if (city.tool === "bulldoze") { b.zone = "open"; b.height = 0; }
  else order(`${opt ? opt.name : t.name} planned in ${city.active.name}${opt && opt.cost ? `, ${opt.cost}` : ""}`);
  schedule();
  return true;
}

// ---------- the editor ui ----------
const toolIcon = {
  zone: '<path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/>',
  roads: '<path d="M8 21L10 3M16 21L14 3M12 6v2M12 11v2M12 16v2"/>',
  transit: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/>',
  services: '<path d="M12 3l8 4v5c0 4-3.5 7.5-8 9-4.5-1.5-8-5-8-9V7z"/><path d="M12 8v8M8 12h8"/>',
  districts: '<path d="M4 4h16v16H4z" stroke-dasharray="3 2"/><path d="M9 9h6v6H9z"/>',
  landmarks: '<path d="M12 2l3 6h-6zM9 8h6v13H9zM5 21h14"/>',
  bulldoze: '<path d="M3 17h11l3-6h4v6M3 17l2-6h6v6M6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
};
const tools = {
  zone: { name: "Zoning", brush: "#ffd24a", opts: Object.entries(zones).filter(([id]) => id !== "open").map(([id, z]) => ({ id, name: z.name, color: z.color })) },
  roads: { name: "Roads", opts: [{ id: "street", name: "Street", cost: "$40K a block" }, { id: "avenue", name: "Avenue", cost: "$90K a block" }, { id: "boulevard", name: "Boulevard", cost: "$150K a block" }, { id: "highway", name: "Highway", cost: "unlocks 1956", locked: true }] },
  transit: { name: "Transit", opts: [{ id: "streetcar", name: "Streetcar", cost: "$0.4M a line" }, { id: "bus", name: "Bus route", cost: "$0.1M a line" }, { id: "el", name: "Elevated train", cost: "$2.5M a mile" }, { id: "subway", name: "Subway", cost: "$6M a mile" }] },
  services: { name: "Services", opts: [{ id: "police", name: "Police station", cost: "$0.3M" }, { id: "fire", name: "Fire house", cost: "$0.2M" }, { id: "hospital", name: "Hospital", cost: "$1.2M" }, { id: "school", name: "School", cost: "$0.4M" }, { id: "library", name: "Library", cost: "$0.15M" }] },
  districts: { name: "Districts", opts: [{ id: "paint", name: "Paint a district" }, { id: "curfew", name: "Curfew zone" }, { id: "dry", name: "Dry district" }, { id: "rent", name: "Rent control" }] },
  landmarks: { name: "Landmarks", opts: [{ id: "stadium", name: "Stadium", cost: "$3M" }, { id: "airport", name: "Airport", cost: "$5M" }, { id: "university", name: "University", cost: "$4M" }, { id: "fair", name: "World's fair", cost: "$12M" }] },
  bulldoze: { name: "Bulldoze", brush: "#d0705e", opts: [] },
};
const views = [["zones", "Zones"], ["value", "Land value"], ["crime", "Crime"], ["smoke", "Pollution"], ["traffic", "Traffic"]];

function setCityUi(target, a) {
  const was = city.active;
  city.active = target; city.alpha = a;
  const on = !!target && a > 0.6;
  document.body.classList.toggle("in-city", on);
  uiSuppressLabels = a > 0.25;
  $("cityUi").style.opacity = on ? 1 : 0;
  $("cityUi").style.pointerEvents = on ? "" : "none";
  if (target && target !== was) renderCityPanel();
  $("cityHint").hidden = true;
}
function renderCityPanel() {
  const c = city.active; if (!c) return;
  const data = buildCity(c);
  const count = (z) => data.blocks.filter((b) => b.zone === z).length;
  const total = data.blocks.length || 1;
  const mayor = mayors[c.name] || `${firstNames[c.name.length % firstNames.length]} ${lastNames[(c.name.length * 3) % lastNames.length]}`;
  const st = (counties.find((k) => Math.hypot(k.lon - c.lon, k.lat - c.lat) < 0.4) || {}).state || "";
  $("cityPanel").innerHTML = `<div class="cityhead"><div class="portrait">${faceSvg(mayor)}</div><div><span class="stamp black">City hall</span><h2>${esc(c.name)}</h2><small>${esc(st)}. Mayor ${esc(mayor)}.</small></div></div>
    <div class="cstats">
      <div><span>Population</span><b>${(c.pop * 1000).toFixed(0)}K</b><i class="up">▲ 0.4%</i></div>
      <div><span>Jobs filled</span><b>${Math.round(78 + c.pop * 2)}%</b><i class="down">▼ 1.2%</i></div>
      <div><span>Happiness</span><b>61%</b><i></i></div>
      <div><span>City budget</span><b>$${(c.pop * 22).toFixed(0)}M</b><i class="down">deficit</i></div>
    </div>
    <div class="h">Land use<small>${total} blocks</small></div>
    <div class="landuse">${["res", "dense", "com", "office", "ind", "park"].map((z) => `<i style="width:${(count(z) / total) * 100}%;background:${zones[z].color}" title="${zones[z].name}"></i>`).join("")}</div>
    <div class="legendz">${["res", "dense", "com", "office", "ind", "park"].map((z) => `<span><i style="background:${zones[z].color}"></i>${zones[z].name}</span>`).join("")}</div>
    <div class="h">Info view<small>what the colors show</small></div>
    <div class="views">${views.map(([id, n]) => `<button data-view="${id}" aria-pressed="${city.view === id}">${n}</button>`).join("")}</div>
    <div class="h">The city wants<small>from the mayor's office</small></div>
    <ul class="wants"><li>More housing on the West Side</li><li>Police for Back of the Yards</li><li>A streetcar line to the stockyards</li></ul>
    <button class="act" id="cityBack" style="width:100%;margin-top:10px">Back to the map<small>or zoom out</small></button>`;
  $("cityPanel").querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { city.view = b.dataset.view; renderCityPanel(); schedule(); }));
  $("cityBack").onclick = () => { const c2 = city.active; flyToWorld(c2.xy, 18); };
  renderTools();
}
function renderTools() {
  $("ctools").innerHTML = Object.entries(tools).map(([id, t]) => `<button data-tool="${id}" aria-pressed="${city.tool === id}"><svg viewBox="0 0 24 24">${toolIcon[id]}</svg><span>${t.name}</span></button>`).join("");
  const t = tools[city.tool];
  $("csub").innerHTML = t.opts.length
    ? t.opts.map((o) => `<button data-sub="${o.id}" aria-pressed="${city.sub === o.id}"${o.locked ? " disabled" : ""}>${o.color ? `<i style="background:${o.color}"></i>` : ""}<b>${esc(o.name)}</b>${o.cost ? `<small>${esc(o.cost)}</small>` : ""}</button>`).join("")
    : `<span class="csubnote">Click a block to clear it.</span>`;
  $("csub").hidden = false;
  $("ctools").querySelectorAll("[data-tool]").forEach((b) => (b.onclick = () => { city.tool = b.dataset.tool; city.sub = (tools[city.tool].opts.find((o) => !o.locked) || {}).id; renderTools(); }));
  $("csub").querySelectorAll("[data-sub]").forEach((b) => (b.onclick = () => { city.sub = b.dataset.sub; renderTools(); }));
}
function enterCity(c) { flyToWorld(c.xy, 220); }

// hint while you're zooming toward a city
const baseAfter = uiAfterDraw;
uiAfterDraw = () => {
  if (baseAfter) baseAfter();
  const hint = $("cityHint");
  if (!city.active && cam.k > 14 && cam.k < CITY_IN) {
    const [wx, wy] = toWorld(vw / 2, vh / 2);
    const c = cities.find((q) => Math.hypot(q.xy[0] - wx, q.xy[1] - wy) * cam.k < 220);
    if (c) {
      const [sx, sy] = nearestScreen(c.xy);
      hint.hidden = false; hint.textContent = `Keep zooming to enter ${c.name}`;
      hint.style.transform = `translate(${sx - hint.offsetWidth / 2}px,${sy + 18}px)`;
      return;
    }
  }
  hint.hidden = true;
};
// handy for testing in the browser console: mandateDebug.fly("Chicago", 200)
window.mandateDebug = { fly: (name, k) => { const c = cities.find((q) => q.name === name); if (c) flyToWorld(c.xy, k); } };
