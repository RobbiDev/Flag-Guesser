// ---------- ui prototype: click the map, files and dispatches instead of drawers and popups ----------
// everything here is sample data. the point is the feel: you act by clicking places on the map,
// a paper card pins itself to what you clicked, news arrives as slips on the right,
// and bigger stuff opens in one file folder that slides up without blocking the map

const ui = {
  day: 0, speed: 1, last: 0, acc: 0,
  treasury: 2.41, capital: 118, stability: 62,
  card: null, // what the pinned card is showing: { kind, ref, anchor:[x,y] }
  tab: null,
  events: [], // live events waiting on the map
  nextEvent: 6,
  hull: null, // secretary of state trip in progress
};
const $ = (id) => document.getElementById(id);
const pct = (v) => Math.round(v * 100) + "%";
const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
function dateText(day) {
  const d = new Date(Date.UTC(1936, 0, 1 + day));
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// ---------- state numbers, rolled up from counties ----------
const firstNames = ["Frank", "Harold", "Walter", "Clyde", "Earl", "Herbert", "Lloyd", "Ralph", "Homer", "Floyd", "Arthur", "Chester"];
const lastNames = ["Murphy", "Lehman", "Talmadge", "Olson", "Allred", "Long", "Landon", "Curley", "Earle", "McNutt", "Horner", "Davey", "Holt", "Moore"];
let stateNameList = null; // filled on first use, once the counties are loaded
function stateStats(name) {
  const stateNames = stateNameList || (stateNameList = [...new Set(counties.map((c) => c.state).filter(Boolean))]);
  const list = counties.filter((c) => c.state === name);
  const avg = (f) => list.reduce((t, c) => t + f(c), 0) / (list.length || 1);
  const label = stateLabels.find((s) => s.name === name.toUpperCase());
  const i = stateNames.indexOf(name);
  return {
    name, list, anchor: label ? label.xy : projection([list[0].lon, list[0].lat]),
    unrest: avg((c) => c.unrest), unemp: avg((c) => c.unemp), crime: avg((c) => c.crime),
    approval: avg((c) => c.approval.reduce((a, b) => a + b, 0) / c.approval.length),
    governor: `Gov. ${firstNames[i % firstNames.length]} ${lastNames[(i * 5) % lastNames.length]}`,
    party: i % 5 === 3 ? "Republican" : "Democrat",
  };
}
function nationStats() {
  const avg = (f) => counties.reduce((t, c) => t + f(c), 0) / counties.length;
  return {
    approval: avg((c) => c.approval.reduce((a, b) => a + b, 0) / c.approval.length),
    unemp: 5 + avg((c) => c.unemp) * 30,
  };
}
const touch = (list, field, by) => { for (const c of list) c[field] = clamp01(c[field] + by); };
const touchApproval = (list, by, group) => {
  for (const c of list) c.approval = c.approval.map((v, g) => (group == null || g === group ? clamp01(v + by) : v));
};

// ---------- top bar ----------
let lastNation = null;
function renderStats() {
  const n = nationStats();
  const trend = (key, v, good) => {
    if (!lastNation) return "";
    const d = v - lastNation[key];
    if (Math.abs(d) < 0.05) return "";
    return `<i class="${(d > 0) === good ? "up" : "down"}">${d > 0 ? "▲" : "▼"}</i>`;
  };
  const items = [
    ["Treasury", `$${ui.treasury.toFixed(2)}B`, trend("t", ui.treasury * 10, true)],
    ["Political capital", Math.round(ui.capital), trend("c", ui.capital, true)],
    ["Approval", pct(n.approval), trend("a", n.approval * 100, true)],
    ["Stability", ui.stability + "%", ""],
    ["Unemployment", n.unemp.toFixed(1) + "%", trend("u", n.unemp, false)],
  ];
  $("stats").innerHTML = items.map(([k, v, t]) => `<div class="stat"><span>${esc(k)}</span><b>${esc(v)}${t}</b></div>`).join("");
  lastNation = { t: ui.treasury * 10, c: ui.capital, a: n.approval * 100, u: n.unemp };
  $("date").textContent = dateText(ui.day);
}
$("speed").onclick = (e) => { const b = e.target.closest("button"); if (b) setSpeed(+b.dataset.s); };
function setSpeed(s) {
  ui.speed = s;
  $("speed").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.s === s));
}

// ---------- dispatches (news and orders as slips of paper) ----------
function dispatch({ title, text, stamp = "Report", kind = "", onOpen = null, ttl = 0 }) {
  const el = document.createElement("div");
  el.className = `slip paper new ${kind}`;
  el.tabIndex = 0;
  el.innerHTML = `<div class="k"><span class="stamp ${stamp === "Order" ? "blue" : stamp === "Report" ? "black" : ""}">${esc(stamp)}</span><small>${esc(dateText(ui.day))}</small></div><h4>${esc(title)}</h4>${text ? `<p class="type">${esc(text)}</p>` : ""}`;
  const open = () => { if (onOpen) onOpen(); else el.remove(); };
  el.onclick = open;
  el.onkeydown = (e) => { if (e.key === "Enter") open(); };
  $("dispatches").prepend(el);
  const all = $("dispatches").children;
  while (all.length > 6) all[all.length - 1].remove();
  if (ttl) setTimeout(() => el.remove(), ttl);
  return el;
}
const order = (text) => dispatch({ title: "Order issued", text, stamp: "Order", kind: "order", ttl: 4500 });

// ---------- events that happen at real places ----------
// each option: [label, short note, effect function, chips to show]. chips are [kind, amount, label]
const eventBook = [
  { kind: "strike", title: "Sit-down strike in Flint", where: "Flint, Michigan", at: [-83.69, 43.01], state: "Michigan", urgent: true,
    headline: "Auto workers seize plant in Flint", deck: "Strikers sleep on the factory floor as company demands troops.",
    text: "Auto workers have shut down a General Motors plant and refuse to leave. Management wants the Guard. The union wants to be recognized, and the whole country is watching.",
    voice: ["Walter Reuther", "Union organizer", "We're not leaving this plant until we're recognized. Send whoever you want."],
    why: ["Auto layoffs up 14%", "Union membership surging", "Revolt risk over 70% in Genesee County"],
    options: [
      ["Send federal mediators", "Slow, but nobody gets hurt.", (s) => { touch(s.list, "unrest", -0.12); ui.capital -= 10; }, [["capital", -10], ["unrest", -12, "Michigan unrest"]]],
      ["Back the union", "Workers will remember this.", (s) => { touch(s.list, "unrest", -0.2); touchApproval(s.list, 0.12, 0); touchApproval(s.list, -0.15, 2); }, [["unrest", -20, "Michigan unrest"], ["approval", 12, "Workers"], ["approval", -15, "Business owners"]]],
      ["Order the Guard in", "Fast. It will be on every front page.", (s) => { touch(s.list, "unrest", -0.28); touchApproval(s.list, -0.18, 0); ui.stability -= 2; }, [["unrest", -28, "Michigan unrest"], ["approval", -18, "Workers"], ["stability", -2]]],
    ] },
  { kind: "dust", title: "Dust storm buries Kansas farms", where: "Dodge City, Kansas", at: [-100.0, 37.75], state: "Kansas", urgent: true,
    headline: "Black blizzard rolls over the plains", deck: "Farm families pack up for California as topsoil blows east.",
    text: "A wall of dust rolled across western Kansas overnight. Fields are gone, cattle are choking, and families are loading trucks for California.",
    voice: ["Hazel Dunn", "Farmer, Ford County", "We had wheat to the fence line in June. Now you can't find the fence."],
    why: ["Fourth year of drought", "Topsoil loss across western Kansas", "Farmer approval falling"],
    options: [
      ["Emergency farm relief", "Money now, questions later.", (s) => { ui.treasury -= 0.04; touchApproval(s.list, 0.15, 1); touch(s.list, "unemp", -0.06); }, [["treasury", -0.04], ["approval", 15, "Farmers"], ["jobs", 6, "Kansas jobs"]]],
      ["Soil conservation program", "Fixes the land, slowly.", (s) => { ui.capital -= 15; touch(s.list, "unrest", -0.06); }, [["capital", -15], ["unrest", -6, "Kansas unrest"]]],
      ["Leave it to the state", "Free. Farmers won't forget.", (s) => { touchApproval(s.list, -0.12, 1); touch(s.list, "unrest", 0.08); }, [["approval", -12, "Farmers"], ["unrest", 8, "Kansas unrest"]]],
    ] },
  { kind: "court", title: "The Court strikes down the farm act", where: "Washington, D.C.", at: [-77.04, 38.91], state: "District of Columbia",
    headline: "Court voids farm act, 6 to 3", deck: "Justices rule Washington overstepped. New Deal allies stunned.",
    text: "In United States v. Butler, the Supreme Court ruled 6 to 3 that the Agricultural Adjustment Act is unconstitutional. Every reporter in town wants to know what you will do about the Court.",
    voice: ["Henry A. Wallace", "Secretary of Agriculture", "Six men just told thirty million farmers to fend for themselves."],
    why: ["Act passed in 1933", "Four conservative justices plus Roberts", "Case brought by a cotton processor"],
    options: [
      ["We respect the Court. We'll write a better law.", "The careful road.", () => { ui.stability += 2; }, [["stability", 2]]],
      ["Take it to the people in a fireside chat.", "Rally the country.", () => { ui.capital += 8; }, [["capital", 8], ["approval", 3, "Workers"], ["approval", -3, "Business owners"]]],
      ["Call it a horse-and-buggy ruling. Start planning.", "The road to court packing.", () => { ui.capital += 12; ui.stability -= 3; }, [["capital", 12], ["stability", -3], ["approval", -3, "Middle class"]]],
    ] },
  { kind: "war", title: "Germany marches into the Rhineland", where: "Cologne, Germany", at: [6.96, 50.94], country: "Germany", urgent: true,
    headline: "Nazi troops enter the Rhineland", deck: "Paris and London argue over a response. Washington stays quiet.",
    text: "German troops crossed into the demilitarized Rhineland at dawn, breaking the treaty. France won't act alone. Everyone wants to know where America stands.",
    voice: ["Cordell Hull", "Secretary of State", "If we say nothing now, we'll be saying it later with louder words."],
    why: ["Germany rearming since 1935", "France unwilling to act alone", "World tension rising"],
    options: [
      ["Lodge a formal protest", "On the record.", (c) => { c.opinion -= 10; }, [["opinion", -10, "Germany"]]],
      ["Stay out of it", "Isolationists cheer.", () => { ui.stability += 2; }, [["stability", 2]]],
      ["Quietly sound out London", "Start building a friendship.", () => { const uk = countries.find((x) => x.name === "United Kingdom"); if (uk) uk.opinion += 8; }, [["opinion", 8, "United Kingdom"]]],
    ] },
  { kind: "bank", title: "Bank run in Cleveland", where: "Cleveland, Ohio", at: [-81.69, 41.5], state: "Ohio",
    headline: "Depositors storm Cleveland bank", deck: "Lines around the block at Union Trust as rumors spread.",
    text: "Depositors lined up around the block at Union Trust after rumors it is out of cash. If it falls, two more banks could follow.",
    voice: ["Earl Hutchins", "Depositor", "Thirty years of savings in there. I'm not leaving without it."],
    why: ["Factory layoffs in Cuyahoga County", "Bank holding bad loans", "Middle class approval falling in Ohio"],
    options: [
      ["Guarantee the deposits", "The panic ends today.", (s) => { ui.treasury -= 0.02; touch(s.list, "unrest", -0.08); touchApproval(s.list, 0.08, 3); }, [["treasury", -0.02], ["approval", 8, "Middle class"]]],
      ["Let the bank fail", "Free, and Ohio is furious.", (s) => { touchApproval(s.list, -0.14, 3); touch(s.list, "unemp", 0.05); }, [["approval", -14, "Middle class"], ["jobs", -5, "Ohio jobs"]]],
    ] },
];

// ---------- little drawings: event scenes, flags, faces (all hand-drawn svg, no images) ----------
const ink = "#2a1f14";
function sceneSvg(kind) {
  const sky = { strike: ["#6f5a44", "#c9a97a"], dust: ["#8a5a2e", "#e0b070"], court: ["#4f5f6f", "#c8c2b0"], war: ["#3d3a33", "#9a8a6a"], bank: ["#55606a", "#c9bfa5"] }[kind] || ["#555", "#bbb"];
  const g = `<defs><linearGradient id="sk${kind}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[0]}"/></linearGradient>
    <pattern id="ht" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="#000" opacity=".22"/></pattern></defs>
    <rect width="720" height="190" fill="url(#sk${kind})"/>`;
  const people = (x0, n, y, h) => Array.from({ length: n }, (_, i) => {
    const x = x0 + i * (h * 0.5) + ((i * 37) % 9), hh = h * (0.85 + ((i * 13) % 5) / 25);
    return `<circle cx="${x}" cy="${y - hh + 6}" r="${h * 0.12}" fill="${ink}"/><rect x="${x - h * 0.15}" y="${y - hh + 12}" width="${h * 0.3}" height="${hh - 12}" rx="${h * 0.08}" fill="${ink}"/>`;
  }).join("");
  let art = "";
  if (kind === "strike") art = `<rect x="380" y="40" width="300" height="150" fill="#3a2e22"/><rect x="420" y="0" width="26" height="70" fill="#3a2e22"/><rect x="480" y="10" width="26" height="60" fill="#3a2e22"/>
    ${Array.from({ length: 6 }, (_, i) => `<rect x="${400 + i * 46}" y="80" width="28" height="22" fill="#c9a97a" opacity=".55"/>`).join("")}
    <path d="M433 0c-20 -10 10 -30 30 -20" stroke="#6f5a44" stroke-width="14" fill="none" opacity=".6"/>
    ${people(40, 16, 190, 70)}<rect x="250" y="60" width="120" height="34" fill="#efe3c8"/><text x="310" y="84" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="20" fill="${ink}">UNION NOW</text><rect x="308" y="94" width="4" height="50" fill="${ink}"/>`;
  if (kind === "dust") art = `<path d="M0 120 C120 40 260 30 420 70 S650 40 720 60 V190 H0z" fill="#a8743c" opacity=".8"/><path d="M0 150 C200 110 400 120 720 130 V190 H0z" fill="#5e3f22"/>
    <rect x="470" y="110" width="80" height="50" fill="${ink}"/><path d="M460 112 L510 80 L560 112z" fill="${ink}"/><rect x="600" y="70" width="5" height="90" fill="${ink}"/>${[0, 1, 2, 3].map((i) => `<rect x="602" y="70" width="34" height="4" fill="${ink}" transform="rotate(${i * 90 + 20} 602 72)"/>`).join("")}`;
  if (kind === "court") art = `<path d="M180 70 L360 20 L540 70z" fill="#e6e0cf"/><rect x="190" y="70" width="340" height="14" fill="#d6cfbb"/>
    ${Array.from({ length: 8 }, (_, i) => `<rect x="${205 + i * 42}" y="86" width="18" height="70" fill="#ece6d6"/>`).join("")}<rect x="170" y="156" width="380" height="12" fill="#d6cfbb"/><rect x="150" y="168" width="420" height="22" fill="#c9c2ad"/>
    ${people(600, 5, 190, 50)}${people(30, 5, 190, 50)}`;
  if (kind === "war") art = `<path d="M0 160 L720 130 V190 H0z" fill="#4a4436"/>${Array.from({ length: 14 }, (_, i) => {
      const x = 40 + i * 48, y = 168 - i * 2;
      return `<circle cx="${x}" cy="${y - 54}" r="8" fill="${ink}"/><path d="M${x - 9} ${y - 60} h18 l-3 -6 h-12z" fill="${ink}"/><rect x="${x - 8}" y="${y - 46}" width="16" height="46" rx="4" fill="${ink}"/><rect x="${x + 6}" y="${y - 78}" width="3" height="50" fill="${ink}" transform="rotate(12 ${x + 7} ${y - 50})"/>`;
    }).join("")}`;
  if (kind === "bank") art = `<rect x="360" y="30" width="300" height="160" fill="#d8d0bc"/><rect x="360" y="30" width="300" height="20" fill="#bdb49c"/><text x="510" y="46" text-anchor="middle" font-family="Playfair Display" font-weight="900" font-size="14" fill="${ink}">UNION TRUST</text>
    ${Array.from({ length: 5 }, (_, i) => `<rect x="${380 + i * 58}" y="60" width="22" height="130" fill="#ece6d6"/>`).join("")}${people(20, 18, 190, 62)}`;
  return `<svg viewBox="0 0 720 190" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${g}${art}<rect width="720" height="190" fill="url(#ht)"/><rect width="720" height="190" fill="#3a2a18" opacity=".18"/></svg>`;
}
// a face as a simple bust silhouette, tinted by name so each person looks a little different
function faceSvg(name) {
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const hair = ["#1f1712", "#4a3a2a", "#7a7266", "#2e2620"][h % 4], tie = ["#7a2a20", "#2f4f7a", "#2a231a"][h % 3];
  return `<svg viewBox="0 0 72 86" aria-hidden="true" style="width:100%;height:100%"><rect width="72" height="86" fill="#c9b994"/><path d="M8 86c2-20 12-27 28-27s26 7 28 27z" fill="#2b2420"/><path d="M30 60l6 10 6-10z" fill="#e8e0cc"/><path d="M34 63h4l2 16h-8z" fill="${tie}"/>
    <rect x="30" y="46" width="12" height="14" fill="#d2b48c"/><ellipse cx="36" cy="34" rx="14" ry="17" fill="#e0c39a"/><path d="M21 30c0-12 8-18 15-18s15 6 15 18c-3-6-8-8-15-8s-12 2-15 8z" fill="${hair}"/>
    <circle cx="31" cy="35" r="1.6" fill="#2a1f14"/><circle cx="41" cy="35" r="1.6" fill="#2a1f14"/><path d="M32 43q4 2 8 0" stroke="#7a5a40" stroke-width="1.4" fill="none"/></svg>`;
}
// the 48-star flag used from 1912 to 1959
function flagSvg() {
  const stripes = Array.from({ length: 13 }, (_, i) => `<rect y="${(i * 100) / 13}" width="190" height="${100 / 13 + 0.2}" fill="${i % 2 ? "#f1ece0" : "#a3302a"}"/>`).join("");
  const stars = [];
  for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) stars.push(`<circle cx="${6.3 + c * 9.6}" cy="${5.8 + r * 8.6}" r="1.9" fill="#f1ece0"/>`);
  return `<svg class="flag" viewBox="0 0 190 100" aria-hidden="true">${stripes}<rect width="76" height="53.8" fill="#2c3c66"/>${stars.join("")}<rect width="190" height="100" fill="url(#none)" opacity="0"/></svg>`;
}
const fxIcon = {
  capital: '<path d="M8 1l2.2 4.5 5 .7-3.6 3.5.9 5L8 12.3 3.5 14.7l.9-5L.8 6.2l5-.7z" fill="currentColor"/>',
  treasury: '<text x="8" y="13" text-anchor="middle" font-family="Inter" font-weight="700" font-size="14" fill="currentColor">$</text>',
  stability: '<path d="M8 1l6 2.5v4.5c0 3.5-2.6 6-6 7-3.4-1-6-3.5-6-7V3.5z" fill="currentColor"/>',
  approval: '<circle cx="8" cy="5" r="3.2" fill="currentColor"/><path d="M2 15c0-4 2.6-6 6-6s6 2 6 6z" fill="currentColor"/>',
  unrest: '<path d="M8 1c1 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3-1-3 0-6 1-8z" fill="currentColor"/>',
  opinion: '<circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M1.7 8h12.6M8 1.7c-3 3.5-3 9 0 12.6M8 1.7c3 3.5 3 9 0 12.6" stroke="currentColor" stroke-width="1.2" fill="none"/>',
  jobs: '<rect x="2" y="5" width="12" height="9" fill="currentColor"/><path d="M5.5 5V3h5v2" stroke="currentColor" stroke-width="1.6" fill="none"/>',
};
const fxName = { capital: "Political capital", treasury: "Treasury", stability: "Stability", approval: "Approval", unrest: "Unrest", opinion: "Opinion", jobs: "Jobs" };
function chips(list) {
  return `<div class="fx">${list.map(([k, v, label]) => {
    const good = k === "unrest" ? v < 0 : v > 0;
    const val = k === "treasury" ? `${v > 0 ? "+" : "-"}$${Math.abs(v).toFixed(2)}B` : `${v > 0 ? "+" : ""}${v}${["unrest", "approval", "jobs"].includes(k) ? "%" : ""}`;
    return `<span class="chip ${good ? "good" : "bad"}"><svg viewBox="0 0 16 16">${fxIcon[k]}</svg>${esc(label || fxName[k])} ${esc(val)}</span>`;
  }).join("")}</div>`;
}

function spawnEvent() {
  const pickNext = eventBook.find((x) => !x.used);
  if (!pickNext) return;
  pickNext.used = true;
  const live = { ...pickNext, id: Math.random().toString(36).slice(2), xy: projection(pickNext.at) };
  ui.events.push(live);
  addStory({ h: live.headline, deck: live.deck, kind: live.kind, place: live.where, big: true });
  live.slip = dispatch({ title: live.title, text: live.where, stamp: live.urgent ? "Urgent" : "Report", onOpen: () => openEvent(live) });
  if (live.urgent) setSpeed(0); // urgent news pauses the clock, like a real aide walking in
  dockBadges();
  schedule();
}
function resolveEvent(live, i) {
  const target = live.state ? stateStats(live.state) : countries.find((c) => c.name === live.country);
  live.options[i][2](target || {});
  ui.events = ui.events.filter((x) => x !== live);
  if (live.slip) live.slip.remove();
  order(`${live.title}: ${live.options[i][0]}`);
  addStory({ h: followUp(live, i), deck: live.options[i][1], kind: live.kind, place: live.where });
  closeDossier();
  dockBadges();
  renderStats();
  schedule();
  if (ui.card) showCard(ui.card.kind, ui.card.ref);
}
function openEvent(live) {
  hideCard();
  openDossier("event", live);
  // frame the place in the open strip above the folder
  flyToWorld(live.xy, Math.max(cam.k, 5.6), 0.3);
}
// event markers drawn on the map itself (a pulsing diamond where it happened)
uiDrawWorld = (k) => {
  if (typeof drawCity === "function") drawCity(k);
  const t = performance.now() / 500;
  for (const e of ui.events) {
    const [x, y] = e.xy, r = (7 + Math.sin(t) * 1.5) / k;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = e.urgent ? "rgba(190,55,40,.9)" : "rgba(214,173,85,.9)";
    ctx.strokeStyle = "rgba(15,12,10,.9)"; ctx.lineWidth = 1.5 / k;
    ctx.fillRect(-r, -r, r * 2, r * 2); ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, (14 + (t % 1) * 0) / k, 0, 7);
    ctx.strokeStyle = e.urgent ? `rgba(190,55,40,${0.35 + 0.25 * Math.sin(t)})` : "rgba(214,173,85,.35)";
    ctx.lineWidth = 2 / k; ctx.stroke();
  }
  if (ui.hull) {
    const [x, y] = ui.hull.xy;
    ctx.beginPath(); ctx.arc(x, y, 9 / k, 0, 7); ctx.fillStyle = "rgba(90,140,200,.9)"; ctx.fill();
    ctx.lineWidth = 1.5 / k; ctx.strokeStyle = "#0e1217"; ctx.stroke();
  }
  if (ui.events.length || ui.hull) schedule();
};

// ---------- clicking the map ----------
function nearestScreen([wx, wy]) {
  const lap = WORLD_W * cam.k, base = wx * cam.k + cam.x;
  const n = Math.round((vw / 2 - base) / lap);
  return [base + n * lap, wy * cam.k + cam.y];
}
function hitMarker(x, y) {
  for (const e of ui.events) { const [sx, sy] = nearestScreen(e.xy); if (Math.hypot(sx - x, sy - y) < 14) return e; }
  return null;
}
function hitCity(x, y) {
  if (cam.k < 5.5 && mode.id !== "cities") return null;
  for (const c of cities) { const [sx, sy] = nearestScreen(c.xy); if (Math.hypot(sx - x, sy - y) < 9) return c; }
  return null;
}
uiClick = (x, y) => {
  if (cityOn() && cityClick(x, y)) return;
  const ev = hitMarker(x, y);
  if (ev) return openEvent(ev);
  const city = hitCity(x, y);
  if (city) return showCard("city", city);
  const p = provinceAt(x, y);
  if (!p) return hideCard();
  if (p.kind === "county") showCard("state", p.state);
  else showCard("country", p);
};
uiHover = (x, y) => (cityOn() ? cityHover(x, y) : !!(hitMarker(x, y) || hitCity(x, y) || provinceAt(x, y)));

// ---------- the field card (paper pinned to the place you clicked) ----------
const meter = (label, v, text) =>
  `<div class="meter"><span>${esc(label)}</span><div class="track"><div class="fill" style="width:${Math.round(clamp01(v) * 100)}%"></div></div><b>${esc(text)}</b></div>`;
function act(id, label, note, disabled) {
  return `<button class="act" data-act="${id}"${disabled ? " disabled" : ""}>${esc(label)}<small>${esc(note)}</small></button>`;
}
function showCard(kind, ref) {
  const card = $("card");
  let html = "", anchor;
  if (kind === "state") {
    const s = stateStats(ref);
    anchor = s.anchor;
    const hot = s.unrest > 0.45;
    html = `<span class="stamp ${hot ? "" : "black"}">${hot ? "Unrest" : "State file"}</span>
      <h3 style="margin-top:8px">${esc(s.name)}</h3>
      <div class="sub type">${esc(s.governor)} (${esc(s.party[0])}), ${s.list.length} counties</div>
      ${meter("Approval", s.approval, pct(s.approval))}
      ${meter("Unemployment", s.unemp, Math.round(5 + s.unemp * 30) + "%")}
      ${meter("Revolt risk", s.unrest, pct(s.unrest))}
      ${meter("Crime", s.crime, pct(s.crime))}
      <div class="acts">
        ${act("funds", "Federal funds", "$0.03B, jobs up")}
        ${act("visit", "Presidential visit", "-8 capital, approval up")}
        ${act("guard", "Send the Guard", "unrest down, anger up")}
        ${act("curfew", "Curfew", "crime down, approval down")}
        ${act("perimeter", "Set perimeter", hot ? "lock the state down" : "needs revolt risk over 45%", !hot)}
        ${act("file", "Open state file", "governor, laws, budget")}
      </div>`;
  } else if (kind === "country") {
    const c = ref;
    anchor = projection([c.lon, c.lat]);
    const mood = c.opinion > 30 ? ["Friendly", "blue"] : c.opinion < -20 ? ["Hostile", ""] : ["Neutral", "black"];
    html = `<span class="stamp ${mood[1]}">${mood[0]}</span>
      <h3 style="margin-top:8px">${esc(niceNames[c.name] || c.name)}</h3>
      <div class="sub type">AI nation. Embassy open.</div>
      ${meter("Opinion of us", (c.opinion + 100) / 200, (c.opinion > 0 ? "+" : "") + c.opinion)}
      ${meter("Our spy network", c.intel / 100, c.intel + "%")}
      <div class="acts">
        ${act("improve", "Improve relations", "-5 capital, +6 opinion")}
        ${act("trade", "Trade deal", "+$0.01B a month")}
        ${act("hull", "Send Sec. Hull", ui.hull ? "already abroad" : "a trip, with some risk", !!ui.hull)}
        ${act("sanction", "Sanction", "-15 opinion")}
        ${act("spies", "Grow spy network", "-6 capital")}
        ${act("dfile", "Diplomacy file", "treaties, history")}
      </div>`;
  } else if (kind === "city") {
    anchor = ref.xy;
    html = `<span class="stamp black">City</span>
      <h3 style="margin-top:8px">${esc(ref.name)}</h3>
      <div class="sub type">Population ${ref.pop.toFixed(2)} million (1940)</div>
      <div class="acts">
        ${act("enter", "Enter the city", "or just keep zooming in")}
        ${act("police", "Fund city police", "$0.01B, crime down")}
      </div>`;
  }
  ui.card = { kind, ref, anchor };
  card.innerHTML = `<button class="x" aria-label="Close">×</button>` + html;
  card.hidden = false; $("pin").hidden = false;
  card.querySelector(".x").onclick = hideCard;
  card.querySelectorAll(".act").forEach((b) => (b.onclick = () => doAct(b.dataset.act)));
  placeCard();
}
function hideCard() { ui.card = null; $("card").hidden = true; $("pin").hidden = true; }
function placeCard() {
  if (!ui.card) return;
  const [x, y] = nearestScreen(ui.card.anchor), card = $("card");
  const w = card.offsetWidth, h = card.offsetHeight;
  let left = x + 26, top = y - 22;
  if (left + w > vw - 290) left = x - w - 26; // keep clear of the dispatch column
  left = Math.max(8, Math.min(vw - w - 8, left));
  top = Math.max(66, Math.min(vh - h - 90, top));
  card.style.transform = `translate(${left}px,${top}px)`;
  $("pin").style.transform = `translate(${x}px,${y}px) rotate(45deg)`;
}
uiAfterDraw = placeCard;

function doAct(id) {
  const c = ui.card;
  if (!c) return;
  if (c.kind === "state") {
    const s = stateStats(c.ref);
    if (id === "funds") { ui.treasury -= 0.03; touch(s.list, "unemp", -0.07); order(`Federal funds sent to ${s.name}`); }
    if (id === "visit") { ui.capital -= 8; touchApproval(s.list, 0.07); order(`The President will visit ${s.name}`); }
    if (id === "guard") { touch(s.list, "unrest", -0.15); touchApproval(s.list, -0.06); order(`National Guard sent into ${s.name}`); }
    if (id === "curfew") { touch(s.list, "crime", -0.1); touchApproval(s.list, -0.04); order(`Curfew declared in ${s.name}`); }
    if (id === "perimeter") { touch(s.list, "unrest", -0.05); ui.stability -= 3; perimeters.push({ name: s.name, xy: s.anchor }); order(`Perimeter set around ${s.name}. Checkpoints going up.`); }
    if (id === "file") return openDossier("state", s.name);
  }
  if (c.kind === "country") {
    const k = c.ref, nm = niceNames[k.name] || k.name;
    if (id === "improve") { ui.capital -= 5; k.opinion = Math.min(100, k.opinion + 6); order(`Ambassador told to warm things up with ${nm}`); }
    if (id === "trade") { ui.treasury += 0.01; k.opinion = Math.min(100, k.opinion + 3); order(`Trade talks opened with ${nm}`); }
    if (id === "sanction") { k.opinion = Math.max(-100, k.opinion - 15); order(`Sanctions placed on ${nm}`); }
    if (id === "spies") { ui.capital -= 6; k.intel = Math.min(100, k.intel + 8); order(`More agents sent into ${nm}`); }
    if (id === "hull") {
      ui.hull = { country: k, xy: projection([k.lon, k.lat]), days: 12 };
      order(`Secretary Hull sails for ${nm}. Back in 12 days.`);
    }
    if (id === "dfile") return openDossier("diplomacy", k);
  }
  if (c.kind === "city" && id === "enter") { hideCard(); return enterCity(c.ref); }
  if (c.kind === "city" && id === "police") { ui.treasury -= 0.01; order(`More police for ${c.ref.name}`); }
  renderStats(); schedule(); showCard(c.kind, c.ref);
}
// perimeters drawn as dashed rings (reuses the look from the unrest map)
const perimeters = [];
const baseIcons = new Map();
for (const m of modes) baseIcons.set(m.id, m.icons);
for (const m of modes) {
  const own = baseIcons.get(m.id);
  m.icons = (k) => {
    if (own) own(k);
    for (const p of perimeters) {
      const [x, y] = p.xy;
      ctx.setLineDash([6 / k, 4 / k]); ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = 2.2 / k;
      ctx.beginPath(); ctx.arc(x, y, 26 / Math.sqrt(k), 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }
  };
}

// ---------- the file folder (events, state files, foreign files) ----------
// cabinet, congress, court and the other overviews live in panels.js now
function dockBadges() { if (typeof railBadges === "function") railBadges(); }
const cabinet = [
  ["CH", "Cordell Hull", "Secretary of State", 0.8], ["HM", "Henry Morgenthau Jr.", "Treasury", 0.85], ["GD", "George Dern", "War", 0.6],
  ["HC", "Homer Cummings", "Attorney General", 0.7], ["JF", "James Farley", "Postmaster General", 0.75], ["CS", "Claude Swanson", "Navy", 0.65],
  ["HI", "Harold Ickes", "Interior", 0.7], ["HW", "Henry A. Wallace", "Agriculture", 0.8], ["DR", "Daniel Roper", "Commerce", 0.6], ["FP", "Frances Perkins", "Labor", 0.9],
];
const justices = [
  ["Charles Evans Hughes", "Chief Justice", "swing"], ["Owen Roberts", "", "swing"], ["Louis Brandeis", "", "liberal"], ["Harlan F. Stone", "", "liberal"],
  ["Benjamin Cardozo", "", "liberal"], ["Willis Van Devanter", "", "conservative"], ["James McReynolds", "", "conservative"], ["George Sutherland", "", "conservative"], ["Pierce Butler", "", "conservative"],
];
const laws = [["Social Security Act", true], ["Wagner Act (union rights)", true], ["Neutrality Act", true], ["Minimum wage", false], ["Rural electrification", false], ["Death penalty (federal)", true]];
const initials = (n) => n.split(" ").filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("");

function folderHtml(tab, ref) {
  if (tab === "event") {
    const [vn, vr, vq] = ref.voice;
    return `<div class="scene">${sceneSvg(ref.kind)}<div class="cap"><span class="stamp" style="color:#f6eedc;border-color:#f6eedc;mix-blend-mode:normal">${ref.urgent ? "Urgent" : "Report"}</span><h2>${esc(ref.title)}</h2><small>${esc(ref.where)}, ${esc(dateText(ui.day))}</small></div></div>
      <p>${esc(ref.text)}</p>
      <div class="voice"><div class="portrait">${faceSvg(vn)}</div><div><blockquote>"${esc(vq)}"</blockquote><cite>${esc(vn)}, ${esc(vr)}</cite></div></div>
      <div class="h">Why did this happen?<small>each step caused the next</small></div>
      <div class="chain">${ref.why.map((w, i) => `${i ? "<i>→</i>" : ""}<span>${esc(w)}</span>`).join("")}<i>→</i><span><b>${esc(ref.title)}</b></span></div>
      <div class="h">What do you do?<small>press 1 to ${ref.options.length}</small></div>
      <div class="choices">${ref.options.map((o, i) => `<button class="choice" data-opt="${i}"><span class="n">${i + 1}</span><span><b>${esc(o[0])}</b><small class="type" style="color:#4d4333;font-size:15px">${esc(o[1])}</small>${chips(o[3] || [])}</span></button>`).join("")}</div>`;
  }
  if (tab === "cabinet") {
    return `<h2>The Cabinet</h2><p class="lede">Click a secretary to give them priorities. Loyalty shown on the right.</p><div class="rows">${cabinet
      .map(([i, n, r, l]) => `<div class="row"><div class="face">${i}</div><div><b>${esc(n)}</b><small>${esc(r)}</small></div><b>${pct(l)} loyal</b></div>`).join("")}</div>`;
  }
  if (tab === "congress") {
    const seats = (d, r, o) => `<div class="seats"><i style="width:${(d / (d + r + o)) * 100}%;background:#2f4f7a"></i><i style="width:${(r / (d + r + o)) * 100}%;background:#a3352a"></i><i style="width:${(o / (d + r + o)) * 100}%;background:#6b5f4a"></i></div>`;
    return `<h2>74th Congress</h2><p class="lede">Senate 69 D, 25 R, 2 other. House 322 D, 103 R, 10 other.</p>
      <b class="cond">Senate</b>${seats(69, 25, 2)}<b class="cond">House</b>${seats(322, 103, 10)}
      <div class="rows" style="margin-top:12px"><div class="row"><div class="face">HR</div><div><b>Revenue Act of 1936</b><small>Whip count: 51 yes, 38 no, 7 undecided in the Senate</small></div><span class="stamp blue">Floor vote</span></div></div>
      <div class="choices"><button class="act" data-cong="vote">Call the vote<small>51 of 96 needed</small></button><button class="act" data-cong="whip">Work the undecided<small>-12 capital, trade a dam in Montana</small></button></div>`;
  }
  if (tab === "court") {
    return `<h2>The Supreme Court</h2><p class="lede">Four conservatives, three liberals, two swing votes.</p><div class="rows">${justices
      .map(([n, r, lean]) => `<div class="row"><div class="face">${initials(n)}</div><div><b>${esc(n)}</b><small>${esc(r || "Associate Justice")}</small></div><span class="stamp ${lean === "liberal" ? "blue" : lean === "swing" ? "black" : ""}">${lean}</span></div>`).join("")}</div>`;
  }
  if (tab === "laws") {
    return `<h2>Laws in force</h2><p class="lede">Changing a law sends a bill to Congress. Make your own in the policy builder.</p><div class="rows">${laws
      .map(([n, on]) => `<div class="row"><div class="face">§</div><div><b>${esc(n)}</b><small>${on ? "In force" : "Not passed"}</small></div><span class="stamp ${on ? "blue" : "black"}">${on ? "Active" : "None"}</span></div>`).join("")}</div>
      <div class="choices"><button class="act" disabled>Open the policy builder<small>write a custom law, like No Pets</small></button></div>`;
  }
  if (tab === "intel") {
    const top = [...countries].sort((a, b) => b.intel - a.intel).slice(0, 6);
    return `<h2>Bureau of Investigation</h2><p class="lede">Spy networks abroad. Click a country on the map to grow one.</p><div class="rows">${top
      .map((c) => `<div class="row"><div class="face">${initials(niceNames[c.name] || c.name) || "?"}</div><div><b>${esc(niceNames[c.name] || c.name)}</b><small>Network reach</small></div><b>${c.intel}%</b></div>`).join("")}</div>`;
  }
  if (tab === "military") {
    const n = (t) => bases.filter((b) => b.type === t).length;
    return `<h2>War and Navy Departments</h2><p class="lede">${bases.length} bases. Switch the map to Military (key 8) to see them.</p>
      <div class="rows"><div class="row"><div class="face">A</div><div><b>Army bases</b><small>Training and housing</small></div><b>${n("army")}</b></div>
      <div class="row"><div class="face">AC</div><div><b>Air Corps fields</b><small>Range and air power</small></div><b>${n("air")}</b></div>
      <div class="row"><div class="face">N</div><div><b>Naval bases</b><small>Fleet home ports</small></div><b>${n("naval")}</b></div></div>`;
  }
  if (tab === "state") {
    const s = stateStats(ref);
    return `<h2>${esc(s.name)}</h2><p class="lede type">${esc(s.governor)}, ${esc(s.party)}. ${s.list.length} counties.</p>
      ${meter("Approval", s.approval, pct(s.approval))}${meter("Unemployment", s.unemp, Math.round(5 + s.unemp * 30) + "%")}${meter("Revolt risk", s.unrest, pct(s.unrest))}
      <div class="rows" style="margin-top:10px">${groups.map((g, i) => {
        const v = s.list.reduce((t, c) => t + c.approval[i], 0) / s.list.length;
        return `<div class="row"><div class="face">${initials(g)}</div><div><b>${esc(g)}</b><small>Approval</small></div><b>${pct(v)}</b></div>`;
      }).join("")}</div>`;
  }
  if (tab === "diplomacy") {
    const c = ref, nm = niceNames[c.name] || c.name;
    return `<h2>${esc(nm)}</h2><p class="lede">Opinion ${c.opinion > 0 ? "+" : ""}${c.opinion}. Spy reach ${c.intel}%.</p>
      <div class="rows"><div class="row"><div class="face">T</div><div><b>Treaties</b><small>None signed yet</small></div><span class="stamp black">Empty</span></div>
      <div class="row"><div class="face">M</div><div><b>They remember</b><small>${c.opinion < 0 ? "US tariffs in 1930" : "US aid after the war"}</small></div><span class="stamp ${c.opinion < 0 ? "" : "blue"}">${c.opinion < 0 ? "Grudge" : "Goodwill"}</span></div></div>`;
  }
  return "";
}
function openDossier(tab, ref) {
  if (typeof PANELS !== "undefined" && PANELS[tab]) return openPanel(tab);
  ui.tab = tab; ui.tabRef = ref;
  const labels = { event: "Dispatch", state: "State file", diplomacy: "Foreign file" };
  const shown = [tab];
  $("tabs").innerHTML = shown.map((t) => `<button role="tab" data-tab="${t}" aria-selected="${t === tab}">${labels[t] || t}</button>`).join("");
  $("tabs").onclick = (e) => { const b = e.target.closest("button"); if (b && b.dataset.tab !== tab) openDossier(b.dataset.tab, b.dataset.tab === ui.tab ? ref : undefined); };
  $("folder").innerHTML = `<button class="close">Close (esc)</button>` + folderHtml(tab, ref);
  $("folder").querySelector(".close").onclick = closeDossier;
  $("folder").querySelectorAll("[data-opt]").forEach((b) => (b.onclick = () => resolveEvent(ref, +b.dataset.opt)));
  $("folder").querySelectorAll("[data-cong]").forEach((b) => (b.onclick = () => {
    if (b.dataset.cong === "whip") { ui.capital -= 12; order("Senate whips are working the undecided"); }
    else { order("Revenue Act passes the Senate, 53 to 43"); ui.treasury += 0.12; dockBadges(); }
    renderStats();
  }));
  $("dossier").classList.add("open");
}
function closeDossier() {
  $("dossier").classList.remove("open");
}
function flyToWorld([wx, wy], k, yShare = 0.5) {
  cam.k = k; cam.x = vw / 2 - wx * k; cam.y = vh * yShare - wy * k; schedule(true);
}
uiKeyGrab = (e) => {
  // while an event is open, number keys pick a choice instead of switching map modes
  if (ui.tab === "event" && $("dossier").classList.contains("open") && /^[1-9]$/.test(e.key)) {
    const i = +e.key - 1;
    if (ui.tabRef && ui.tabRef.options[i]) { resolveEvent(ui.tabRef, i); return true; }
  }
  return false;
};
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("news").classList.contains("open")) { closeNews(); return; }
  if (e.key === "Escape" && $("nation").classList.contains("open")) { toggleNation(false); return; }
  if (e.key === "Escape") { if ($("dossier").classList.contains("open")) closeDossier(); else hideCard(); }
  if (e.key === " " && e.target === document.body) { e.preventDefault(); setSpeed(ui.speed ? 0 : 1); }
});

// ---------- the news: stories pile up as things happen, and the look changes with the era ----------
ui.stories = [
  { h: "King George V dies at Sandringham", deck: "Britain mourns. Edward VIII takes the throne.", kind: "court", place: "London", day: -0.5 },
  { h: "Veterans' bonus bill heads to the President", deck: "Congress wants checks paid now, not in 1945.", kind: "bank", place: "Washington", day: -1 },
  { h: "Italian columns push deeper into Ethiopia", deck: "League of Nations sanctions show little bite.", kind: "war", place: "Addis Ababa", day: -2 },
  { h: "Dust storms return to the southern plains", deck: "Weather bureau warns of a dry spring.", kind: "dust", place: "Amarillo", day: -3 },
];
function followUp(live, i) {
  const pick = live.options[i][0].replace(/\.$/, "");
  return `${live.title.split(" in ")[0]}: White House says "${pick}"`;
}
function addStory(st) {
  ui.stories.unshift({ ...st, day: ui.day, fresh: true });
  ui.stories = ui.stories.slice(0, 14);
  renderWire();
  if ($("news").classList.contains("open")) renderNews(true);
}
function renderWire() {
  const items = ui.stories.slice(0, 8).map((x) => `<span>${esc(x.h)}</span>`).join("");
  $("roll").innerHTML = items + items; // twice, so the loop is seamless
}
ui.era = "1936";
const eraName = { 1936: "The Washington Ledger", 1950: "Evening News Bulletin", 2001: "NewsWire.net", 2026: "Pulse, live" };
function ago(day) { const d = ui.day - day; return d < 1 ? "Just now" : d < 2 ? "Yesterday" : `${Math.round(d)} days ago`; }
function renderNews(stop) {
  const st = ui.stories, lead = st.find((x) => x.big) || st[0], rest = st.filter((x) => x !== lead);
  const delay = (i) => `style="animation-delay:${i * 0.35}s"`;
  let html = "";
  if (ui.era === "1936") {
    html = `<div class="paperN"><div class="mast appear">${eraName[1936]}</div>
      <div class="dateline appear" ${delay(1)}><span>${esc(dateText(ui.day))}</span><span>Late city edition</span><span>Three cents</span></div>
      <div class="lead"><div><h1 class="appear" ${delay(2)}>${esc(lead.h)}</h1><p class="appear" ${delay(3)}>${esc(lead.deck)} Our correspondents in ${esc(lead.place)} report the story is still developing tonight.</p></div>
        <figure class="photo appear" ${delay(3)} style="margin:0">${sceneSvg(lead.kind)}<figcaption>Scene in ${esc(lead.place)}. Staff photograph.</figcaption></figure></div>
      <div class="cols">${rest.slice(0, 3).map((x, i) => `<div class="col appear" ${delay(4 + i)}><h3>${esc(x.h)}</h3><p>${esc(x.deck)}</p></div>`).join("")}</div>
      ${stop && st[0].fresh ? `<div class="stop appear" ${delay(7)}><small>Stop the press</small>${esc(st[0].h)}</div>` : ""}</div>`;
  } else if (ui.era === "1950") {
    html = `<div class="tv"><div class="crt"><div class="card appear"><small>News bulletin</small><h1>${esc(lead.h)}</h1></div>
      <div class="teletype" id="tele"></div><div class="lower appear" ${delay(2)}>${esc(lead.place)}: ${esc(lead.deck)}</div></div></div>`;
  } else if (ui.era === "2001") {
    html = `<div class="web"><div class="win"><div class="title">NewsWire.net, Top Stories</div><div class="addr">Address: http://www.newswire.net/top/</div>
      <div class="portal"><div class="logo appear">News<i>Wire</i></div><div class="breaking appear" ${delay(1)}>BREAKING: ${esc(lead.h)}</div>
      <ul>${st.slice(0, 8).map((x, i) => `<li class="appear" ${delay(2 + i * 0.6)}><a>${esc(x.h)}</a><br>${esc(x.deck)} <span class="t">${esc(ago(x.day))}</span></li>`).join("")}</ul></div></div></div>`;
  } else {
    html = `<div class="feed"><div class="top2">Pulse <span class="live">LIVE</span></div>${st.slice(0, 8).map((x, i) => `<div class="post appear" ${delay(i * 0.7)}><small>${esc(x.place)} · ${esc(ago(x.day))}</small><b>${esc(x.h)}</b><p>${esc(x.deck)}</p></div>`).join("")}</div>`;
  }
  $("newsStage").innerHTML = html;
  $("newsName").textContent = eraName[ui.era];
  $("news").querySelectorAll("[data-era]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.era === ui.era));
  if (ui.era === "1950") typeLines(rest.slice(0, 4).map((x) => `+++ ${x.h.toUpperCase()}`));
  for (const x of st) x.fresh = false;
}
// 1950s teletype: lines print a letter at a time
let teleTimer = 0;
function typeLines(lines) {
  clearInterval(teleTimer);
  const el = $("tele"); if (!el) return;
  let li = 0, ci = 0, out = "";
  teleTimer = setInterval(() => {
    if (li >= lines.length) return clearInterval(teleTimer);
    out += lines[li][ci++] || "";
    if (ci > lines[li].length) { out += "\n"; li++; ci = 0; }
    el.textContent = out; el.style.whiteSpace = "pre-wrap";
  }, 28);
}
function openNews() { setSpeed(0); $("news").classList.add("open"); renderNews(false); }
function closeNews() { $("news").classList.remove("open"); clearInterval(teleTimer); }
$("wire").onclick = openNews;
$("newsClose").onclick = closeNews;
$("news").querySelectorAll("[data-era]").forEach((b) => (b.onclick = () => { ui.era = b.dataset.era; renderNews(false); }));

// ---------- the nation view: click the flag, like in hoi4 ----------
const spiritIcon = {
  depression: '<svg viewBox="0 0 24 24"><path d="M3 5l6 6 4-4 8 10M15 17h6v-6"/></svg>',
  newdeal: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6"/></svg>',
  isolation: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4-3.5 7.5-8 9-4.5-1.5-8-5-8-9V6z"/><path d="M4 12h16"/></svg>',
  dust: '<svg viewBox="0 0 24 24"><path d="M3 8h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 18h8"/></svg>',
};
function renderNation() {
  const n = nationStats(), toElection = Math.max(0, 307 - ui.day);
  $("nation").innerHTML = `<div class="bigflag">${flagSvg().replace('class="flag"', 'style="width:100%;height:100%;display:block"')}</div>
    <span class="stamp blue">Nation file</span><h2 style="margin-top:8px">United States of America</h2>
    <div class="gov">Constitutional republic. Ruling party: Democratic. Next election in ${toElection} days.</div>
    <div class="leader"><div class="portrait">${faceSvg("Franklin D. Roosevelt")}</div><div><b>Franklin D. Roosevelt</b><small>President since March 1933. Trait: Fireside speaker, people trust him on the radio.</small></div></div>
    <div class="h">Party popularity<small>if the election were today</small></div>
    <div class="pop"><i style="width:57%;background:#2f4f7a">Dem 57%</i><i style="width:36%;background:#a3352a">Rep 36%</i><i style="width:7%;background:#6b5f4a"></i></div>
    <div class="h">National spirit<small>what shapes the country right now</small></div>
    <div class="spirits">
      <div class="spirit"><div class="ic">${spiritIcon.depression}</div><div><b>The Great Depression</b><small>Unemployment ${n.unemp.toFixed(1)}%. Factories run at half speed.</small></div></div>
      <div class="spirit"><div class="ic">${spiritIcon.newdeal}</div><div><b>The New Deal</b><small>Public works +, but the Court is hostile.</small></div></div>
      <div class="spirit"><div class="ic">${spiritIcon.isolation}</div><div><b>Isolationism</b><small>Declaring war is very hard.</small></div></div>
      <div class="spirit"><div class="ic">${spiritIcon.dust}</div><div><b>The Dust Bowl</b><small>Plains farms lose output each month.</small></div></div>
    </div>
    <div class="h">At a glance</div>
    ${meter("Approval", n.approval, pct(n.approval))}${meter("Stability", ui.stability / 100, ui.stability + "%")}${meter("Unemployment", n.unemp / 30, n.unemp.toFixed(1) + "%")}
    <div class="quick"><button class="act" data-go="cabinet">Cabinet</button><button class="act" data-go="congress">Congress</button><button class="act" data-go="court">Court</button></div>`;
  $("nation").querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => openDossier(b.dataset.go)));
}
function toggleNation(open = !$("nation").classList.contains("open")) {
  if (open) { renderNation(); hideCard(); }
  $("nation").classList.toggle("open", open);
  $("flagBtn").setAttribute("aria-expanded", open);
}
$("flagSlot").innerHTML = flagSvg();
$("flagBtn").onclick = () => toggleNation();

// ---------- the clock ----------
function tick(now) {
  const dt = Math.min(250, now - (ui.last || now));
  ui.last = now;
  if (ui.speed) {
    ui.acc += dt * [0, 1, 2, 4, 8, 16][ui.speed];
    while (ui.acc > 900) {
      ui.acc -= 900; ui.day++;
      ui.treasury += 0.002; ui.capital += 0.4;
      if (ui.hull && --ui.hull.days <= 0) {
        const c = ui.hull.country, nm = niceNames[c.name] || c.name;
        const risky = c.opinion < -20 && Math.random() < 0.35;
        if (risky) { dispatch({ title: `Shots fired near Hull's car in ${nm}`, text: "The Secretary is unhurt. The host government apologizes.", stamp: "Urgent" }); c.opinion -= 5; ui.stability -= 2; }
        else { c.opinion = Math.min(100, c.opinion + 12); dispatch({ title: `Hull's visit to ${nm} a success`, text: "Opinion of the United States improved." }); }
        ui.hull = null;
        if (ui.card) showCard(ui.card.kind, ui.card.ref);
      }
      if (ui.day >= ui.nextEvent) { spawnEvent(); ui.nextEvent = ui.day + 9; }
      if (ui.day % 3 === 0) renderStats();
    }
  }
  requestAnimationFrame(tick);
}
uiStart = () => {
  renderStats(); setSpeed(1); dockBadges(); renderWire();
  dispatch({ title: "Welcome, Mr. President", text: "Click any state, city or country on the map to act on it. News lands here.", stamp: "Report" });
  requestAnimationFrame(tick);
};
