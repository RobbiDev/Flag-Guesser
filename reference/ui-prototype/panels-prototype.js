// ---------- hoi-style layout: cabinet, congress, court up top, every other overview as an icon on the right ----------
// the top three open on the left (like hoi4's political screens), the rail ones open beside the rail.
// all panels share the same paper look and the same few components, so new ones stay consistent.

const ico = {
  cabinet: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20c0-4 3-6 6-6s6 2 6 6M10 20c0-4 3-6 6-6s6 2 6 6"/>',
  congress: '<path d="M3 20h18M5 20v-8M9 20v-8M15 20v-8M19 20v-8M3 12h18L12 4z"/>',
  court: '<path d="M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6zM8 21h8"/>',
  people: '<circle cx="12" cy="7" r="3"/><circle cx="5" cy="10" r="2"/><circle cx="19" cy="10" r="2"/><path d="M6 21c0-4 3-7 6-7s6 3 6 7M1 19c0-3 2-5 4-5M23 19c0-3-2-5-4-5"/>',
  laws: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/>',
  budget: '<path d="M3 7h18v12H3zM3 11h18"/><circle cx="16" cy="15" r="1.5"/>',
  works: '<path d="M3 21h18M5 21V11l5-4v14M10 9l5-3v15M15 21V13h4v8"/>',
  research: '<path d="M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7.5 15h9"/>',
  world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  military: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
  intel: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  control: '<rect x="4" y="10" width="16" height="11" rx="1"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  vote: '<path d="M4 10h16v11H4zM9 10V4h6v6M9 15l2 2 4-4"/>',
  events: '<path d="M6 3h12v18l-6-4-6 4z"/><path d="M9 8h6M9 12h4"/>',
};
const svgI = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ico[k]}</svg>`;
const TOP = [["cabinet", "Cabinet"], ["congress", "Congress"], ["court", "Court"]];
const RAIL = [["people", "The people"], ["laws", "Laws"], ["budget", "Budget"], ["works", "Public works"], ["research", "Research"], ["world", "The world"], ["military", "Military"], ["intel", "Intelligence"], ["control", "Police and control"], ["vote", "Elections"], ["events", "Event log"]];
const PANELS = Object.fromEntries([...TOP, ...RAIL].map(([id, n]) => [id, n]));
let openTab = null;

$("govbar").innerHTML = TOP.map(([id, n]) => `<button data-p="${id}" aria-pressed="false" title="${n}">${svgI(id)}<span>${n}</span></button>`).join("");
$("rail").innerHTML = RAIL.map(([id, n]) => `<button data-p="${id}" data-name="${n}" aria-label="${n}" aria-pressed="false">${svgI(id)}</button>`).join("");
const onPick = (e) => { const b = e.target.closest("[data-p]"); if (b) openTab === b.dataset.p ? closePanel() : openPanel(b.dataset.p); };
$("govbar").onclick = onPick; $("rail").onclick = onPick;

function railBadges() {
  document.querySelectorAll("#govbar .badge, #rail .badge").forEach((x) => x.remove());
  const put = (id, n) => { if (!n) return; const b = document.querySelector(`[data-p=${id}]`); if (b) b.insertAdjacentHTML("beforeend", `<span class="badge">${n}</span>`); };
  put("congress", ui.billDone ? 0 : 1);
  put("events", ui.events.length);
  put("court", ui.events.some((e) => e.kind === "court") ? 1 : 0);
}

function openPanel(id) {
  const left = TOP.some(([t]) => t === id);
  closePanel(true);
  openTab = id;
  const host = left ? $("nation") : $("panel");
  host.innerHTML = `<div class="phead"><div><span class="stamp black">${left ? "Government" : "Overview"}</span><h2>${esc(PANELS[id])}</h2>${lede[id] ? `<p>${esc(lede[id]())}</p>` : ""}</div><button class="pclose">Close</button></div>` + (render[id] ? render[id]() : "");
  host.querySelector(".pclose").onclick = () => closePanel();
  host.classList.add("open");
  document.body.classList.toggle("panel-open", !left);
  document.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.p === id));
  if (wire[id]) wire[id](host);
  hideCard();
}
function closePanel(quiet) {
  $("panel").classList.remove("open"); $("nation").classList.remove("open");
  document.body.classList.remove("panel-open");
  $("flagBtn").setAttribute("aria-expanded", "false");
  document.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", "false"));
  if (!quiet) openTab = null;
}
// the flag still opens the nation view in the same left slot
$("flagBtn").onclick = () => {
  const open = $("nation").classList.contains("open") && !openTab;
  closePanel();
  if (!open) toggleNation(true);
};
window.addEventListener("keydown", (e) => { if (e.key === "Escape" && openTab) closePanel(); });

// ---------- shared bits ----------
const groupIcon = [
  '<path d="M4 21V9l4 3V9l4 3V9l4 3V5h4v16z"/>', // workers: factory
  '<path d="M3 21h18M6 21v-6l6-5 6 5v6M10 21v-4h4v4M19 8l2-2M17 5l1-3"/>', // farmers: barn
  '<path d="M4 8h16v12H4zM9 8V5h6v3M4 13h16"/>', // business: briefcase
  '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5"/>', // middle class: house
  '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5"/>', // students: cap
  '<path d="M12 3l2.5 5 5.5.8-4 3.9 1 5.5L12 15.5 7 18.2l1-5.5-4-3.9 5.5-.8z"/>', // veterans: star
  '<circle cx="12" cy="7" r="4"/><path d="M5 21c0-5 3-8 7-8s7 3 7 8M9 21l1-4M15 21l-1-4"/>', // retirees
  '<path d="M4 20h16M7 20V10h10v10M9 10V6h6v4"/><path d="M12 13v3"/>', // unemployed: closed shop
];
const peopleGroups = [
  ["Industrial workers", 22.4, ["jobs", "union rights", "wages"], 0.1], ["Farmers", 29.3, ["crop prices", "credit", "power lines"], 0.1],
  ["Business owners", 7.0, ["low taxes", "order", "free markets"], 0.1], ["Middle class", 24.9, ["safety", "stable prices", "fair taxes"], 0.1],
  ["Students and youth", 16.4, ["jobs", "freedom", "peace"], 0.1], ["Veterans and military", 6.8, ["the bonus", "a strong army", "respect"], 0.1],
  ["Retirees", 11.0, ["pensions", "safety", "cheap food"], 0.1], ["Unemployed", 9.7, ["work", "relief", "food"], 0.18],
];
const fireSvg = '<svg viewBox="0 0 16 16"><path d="M8 1c1 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3-1-3 0-6 1-8z" fill="currentColor"/></svg>';
const personSvg = (on) => `<svg viewBox="0 0 9 13"><circle cx="4.5" cy="2.6" r="2.3" fill="${on ? "#2a231a" : "rgba(42,35,26,.2)"}"/><path d="M0 13c0-4 2-6 4.5-6S9 9 9 13z" fill="${on ? "#2a231a" : "rgba(42,35,26,.2)"}"/></svg>`;
function approvalOf(g) { const v = counties.reduce((t, c) => t + c.approval[g % 4], 0) / counties.length; return clamp01(v + [0, 0.15, -0.3, -0.08, 0, -0.06, 0.03, 0.05][g]); }
function arcGauge(v, label) {
  // a half-circle gauge, like an instrument on a desk
  const a = Math.PI * (1 - clamp01(v)), x = 75 + Math.cos(a) * 58, y = 78 - Math.sin(a) * 58;
  return `<svg viewBox="0 0 150 86"><path d="M17 78a58 58 0 0 1 116 0" fill="none" stroke="rgba(42,35,26,.18)" stroke-width="12"/>
    <path d="M17 78a58 58 0 0 1 ${x - 17} ${y - 78}" fill="none" stroke="#2a231a" stroke-width="12"/>
    <text x="75" y="70" text-anchor="middle" font-family="Inter" font-weight="700" font-size="24" fill="#2a231a">${Math.round(v * 100)}%</text>
    <text x="75" y="84" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" font-size="11" letter-spacing="1" fill="#4d4333">${label}</text></svg>`;
}
const kv = (rows) => `<div class="kv">${rows.map(([k, v]) => `<span>${esc(k)}</span><b>${esc(v)}</b>`).join("")}</div>`;
const bar3 = (label, v, text, color = "#2a231a") => `<div class="bar3"><span>${esc(label)}</span><div class="t"><i style="width:${Math.round(clamp01(v) * 100)}%;background:${color}"></i></div><b>${esc(text)}</b></div>`;
const h = (t, s = "") => `<div class="h">${esc(t)}<small>${esc(s)}</small></div>`;

// ---------- what each panel says and shows ----------
const lede = {
  people: () => "Eight groups decide whether you keep your job. Each one wants different things.",
  cabinet: () => "Your secretaries run the departments. Loyal ones carry out orders, ambitious ones plot.",
  congress: () => "The 74th Congress. Your party holds both chambers, but not every Democrat is yours.",
  court: () => "Nine justices, appointed for life. Four of them think the New Deal is unconstitutional.",
  budget: () => "Where the money comes from and where it goes, per year.",
  laws: () => "Laws in force. Changing one sends a bill to Congress.",
  works: () => "Big projects take years, need Congress to fund them, and put people to work.",
  research: () => "Interwar era. Pick what your scientists and engineers work on.",
  world: () => "How the major powers see you right now.",
  military: () => "A small peacetime army, a big navy, and an air corps that needs planes.",
  intel: () => "The Bureau and military intelligence. Small, underfunded, and eager.",
  control: () => "Police, curfews and the tools a government uses when things get out of hand.",
  vote: () => "The next election and how each state leans today.",
  events: () => "Everything that has happened, newest first.",
};
const render = {
  people() {
    const n = nationStats();
    return `<div class="big">${arcGauge(n.approval, "NATIONAL APPROVAL")}${kv([["Stability", ui.stability + "%"], ["Unemployment", n.unemp.toFixed(1) + "%"], ["Most upset", "Business owners"], ["Most loyal", "Farmers"]])}</div>
    ${h("Groups", "approval, size and what they want")}
    ${peopleGroups.map(([name, mil, wants, rad], g) => {
      const v = approvalOf(g), trend = g % 3 === 0 ? ["up", "▲ 1.2"] : g % 3 === 1 ? ["down", "▼ 0.8"] : ["", "steady"];
      return `<div class="card2"><div class="grp2"><div class="ic"><svg viewBox="0 0 24 24">${groupIcon[g]}</svg></div>
        <div><b>${esc(name)}</b><small>${mil.toFixed(1)} million people</small><div class="peeps">${Array.from({ length: 15 }, (_, i) => personSvg(i < Math.round(mil / 2))).join("")}</div></div>
        <div class="score">${Math.round(v * 100)}%<i class="${trend[0]}">${trend[1]}</i></div></div>
        <div class="gauge"><i style="left:calc(${Math.round(v * 100)}% - 2px)"></i></div>
        <div class="row2">${wants.map((w) => `<span class="want">${esc(w)}</span>`).join("")}<span class="rad">${fireSvg}${Math.round(rad * 100)}% radical</span></div></div>`;
    }).join("")}`;
  },
  cabinet() {
    return `<div class="grid2">${cabinet.map(([, n, role, loyal], i) => `<div class="sec"><div class="portrait">${faceSvg(n)}</div><div><b>${esc(n)}</b><small>${esc(role)}</small>
      <small style="margin-top:4px">Loyalty</small><div class="pips">${[0, 1, 2, 3, 4].map((p) => `<i class="${p < Math.round(loyal * 5) ? "on" : ""}"></i>`).join("")}</div>
      <small style="margin-top:3px">Skill</small><div class="pips">${[0, 1, 2, 3, 4].map((p) => `<i class="${p < 2 + ((i * 7) % 3) ? "on" : ""}"></i>`).join("")}</div></div></div>`).join("")}</div>
      ${h("Vice President")}<div class="sec"><div class="portrait">${faceSvg("John Nance Garner")}</div><div><b>John Nance Garner</b><small>Presides over the Senate. Grumbles about the New Deal in private.</small></div></div>`;
  },
  congress() {
    const hemi = (seats, rows, total) => {
      // parliament chart: seats placed on rings, filled left to right by party
      const pts = [];
      for (let r = 0; r < rows; r++) {
        const rad = 40 + r * (90 / rows), n = Math.round((total / rows) * (rad / (40 + 45)));
        for (let k = 0; k < n; k++) pts.push({ a: Math.PI - (Math.PI * (k + 0.5)) / n, rad });
      }
      pts.sort((p, q) => q.a - p.a);
      const used = pts.slice(0, total);
      let i = 0;
      const dots = seats.flatMap(([count, color]) => Array.from({ length: count }, () => {
        const p = used[i++]; if (!p) return "";
        return `<circle cx="${(150 + Math.cos(p.a) * p.rad).toFixed(1)}" cy="${(140 - Math.sin(p.a) * p.rad).toFixed(1)}" r="${total > 200 ? 2.6 : 4.2}" fill="${color}"/>`;
      }));
      return `<svg class="hemi" viewBox="0 0 300 150">${dots.join("")}<text x="150" y="132" text-anchor="middle" font-family="Inter" font-weight="700" font-size="20" fill="#2a231a">${total}</text></svg>`;
    };
    const party = [["#2f4f7a", "Democrats"], ["#a3352a", "Republicans"], ["#6b5f4a", "Progressive and Farmer-Labor"]];
    return `${h("Senate", "69 D, 25 R, 2 other")}${hemi([[69, party[0][0]], [25, party[1][0]], [2, party[2][0]]], 4, 96)}
      ${h("House", "322 D, 103 R, 10 other")}${hemi([[322, party[0][0]], [103, party[1][0]], [10, party[2][0]]], 9, 435)}
      <div class="legend3">${party.map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join("")}</div>
      ${h("On the floor", "Senate")}
      <div class="card2"><div class="lawc"><div><b>Revenue Act of 1936</b><small>Taxes profits companies keep instead of paying out.</small></div><span class="stamp blue">${ui.billDone ? "Passed" : "Vote"}</span></div>
      <div class="whip"><i style="width:${51 / 96 * 100}%;background:#2f5a2c">51 yes</i><i style="width:${7 / 96 * 100}%;background:#8a7a52">7</i><i style="width:${38 / 96 * 100}%;background:#7a2a20">38 no</i></div>
      <small style="font:13.5px Inter;color:#4d4333">49 needed. 7 undecided: 4 Southern Democrats, 3 Progressives.</small>
      <div class="acts"><button class="act" data-c="whip">Work the undecided<small>-12 capital</small></button><button class="act" data-c="vote"${ui.billDone ? " disabled" : ""}>Call the vote<small>51 of 96 likely</small></button></div></div>
      ${h("Leaders")}${kv([["Speaker of the House", "Joseph W. Byrns"], ["Senate Majority Leader", "Joseph T. Robinson"], ["House Majority Leader", "William B. Bankhead"]])}`;
  },
  court() {
    const leanC = { conservative: "#a3352a", swing: "#8a7a52", liberal: "#2f4f7a" };
    return `<div class="bench">${justices.map(([n, r, lean]) => `<div><div class="portrait" style="border-color:${leanC[lean]}">${faceSvg(n)}</div><small>${esc(n.split(" ").slice(-1)[0])}</small></div>`).join("")}</div>
      <div class="balance"><i style="width:44.4%;background:#a3352a"></i><i style="width:22.2%;background:#8a7a52"></i><i style="width:33.3%;background:#2f4f7a"></i></div>
      <div class="legend3"><span><i style="background:#a3352a"></i>4 conservative</span><span><i style="background:#8a7a52"></i>2 swing</span><span><i style="background:#2f4f7a"></i>3 liberal</span></div>
      ${h("Cases coming up")}
      <div class="card2"><div class="lawc"><div><b>Carter v. Carter Coal Co.</b><small>Challenges the coal industry rules. Likely to lose, 5 to 4.</small></div><span class="stamp">At risk</span></div></div>
      <div class="card2"><div class="lawc"><div><b>Social Security Act</b><small>No case yet. Lawyers are looking for one.</small></div><span class="stamp black">Watch</span></div></div>
      ${h("What you can do")}<div class="acts"><button class="act" disabled>Wait for a retirement<small>Van Devanter is 76</small></button><button class="act" disabled>Pack the Court<small>needs a bill, huge fight</small></button></div>`;
  },
  budget() {
    const inc = [["Income tax", 1.4], ["Customs and tariffs", 0.39], ["Excise taxes", 1.6], ["Other", 0.6]];
    const out = [["Relief and public works", 3.0], ["Military", 0.9], ["Veterans", 0.6], ["Interest on debt", 0.75], ["Everything else", 3.4]];
    const ti = inc.reduce((t, x) => t + x[1], 0), to = out.reduce((t, x) => t + x[1], 0);
    return `<div class="big">${arcGauge(ti / to, "PAID BY TAXES")}${kv([["Income", `$${ti.toFixed(2)}B`], ["Spending", `$${to.toFixed(2)}B`], ["Deficit", `$${(to - ti).toFixed(2)}B`], ["Treasury", `$${ui.treasury.toFixed(2)}B`]])}</div>
      ${h("Money in", "per year")}${inc.map(([n, v]) => bar3(n, v / 3.5, `$${v.toFixed(2)}B`, "#2f5a2c")).join("")}
      ${h("Money out", "per year")}${out.map(([n, v]) => bar3(n, v / 3.5, `$${v.toFixed(2)}B`, "#7a2a20")).join("")}`;
  },
  laws() {
    const list = [["Social Security Act", "Pensions and unemployment insurance.", true], ["Wagner Act", "Workers can form unions.", true], ["Neutrality Act", "No arms sales to countries at war.", true], ["Minimum wage", "No federal floor on pay yet.", false], ["Rural electrification", "Power lines for farms.", false], ["Federal death penalty", "On the books for federal crimes.", true]];
    return list.map(([n, d, on]) => `<div class="card2"><div class="lawc"><div><b>${esc(n)}</b><small>${esc(d)}</small></div><span class="stamp ${on ? "blue" : "black"}">${on ? "In force" : "Not passed"}</span></div></div>`).join("")
      + `<div class="acts" style="grid-template-columns:1fr"><button class="act" disabled>Write a new law<small>the policy builder, any law you can think of</small></button></div>`;
  },
  works() {
    const list = [["Tennessee Valley dams", 0.45, "Power for 7 states"], ["Hoover Dam power plant", 0.8, "Nearly done"], ["Rural roads program", 0.3, "Thousands of jobs"], ["Golden Gate Bridge", 0.55, "Opens next year"]];
    return list.map(([n, p, d]) => `<div class="card2">${bar3(n, p, Math.round(p * 100) + "%", "#8a6a2a")}<small style="font:13.5px Inter;color:#4d4333">${esc(d)}</small></div>`).join("");
  },
  research() {
    const list = [["Radar", 0.2, "Military"], ["Monoplane fighters", 0.55, "Military"], ["Hybrid corn", 0.7, "Industry"], ["Unemployment insurance systems", 0.35, "Society"]];
    return list.map(([n, p, branch]) => `<div class="card2">${bar3(n, p, Math.round(p * 100) + "%", "#2f4f7a")}<small style="font:13.5px Inter;color:#4d4333">${esc(branch)}</small></div>`).join("");
  },
  world() {
    const names = ["United Kingdom", "France", "Germany", "Japan", "Italy", "Russia", "Canada", "Mexico", "China"];
    return names.map((nm) => { const c = countries.find((x) => x.name === nm); if (!c) return ""; return bar3(niceNames[nm] || nm, (c.opinion + 100) / 200, (c.opinion > 0 ? "+" : "") + c.opinion, c.opinion >= 0 ? "#2f4f7a" : "#7a2a20"); }).join("")
      + `<p class="type" style="font-size:15px;color:#4d4333">Click any country on the map to act on it.</p>`;
  },
  military() {
    const n = (t) => bases.filter((b) => b.type === t).length;
    return `${kv([["Army", "138,000 soldiers"], ["Navy", "15 battleships, 3 carriers"], ["Air Corps", "1,800 planes"], ["Bases", `${n("army")} army, ${n("air")} air, ${n("naval")} naval`]])}
      ${h("Readiness")}${bar3("Army", 0.35, "35%", "#7a2a20")}${bar3("Navy", 0.7, "70%", "#2f4f7a")}${bar3("Air Corps", 0.3, "30%", "#8a6a2a")}
      <p class="type" style="font-size:15px;color:#4d4333">Switch the map to Army (key 8) to see every base.</p>`;
  },
  intel() {
    const top = [...countries].sort((a, b) => b.intel - a.intel).slice(0, 7);
    return top.map((c) => bar3(niceNames[c.name] || c.name, c.intel / 100, c.intel + "%", "#3f5a5a")).join("") + `${h("At home")}${kv([["Bureau director", "J. Edgar Hoover"], ["Known foreign agents", "14"], ["Moles found", "0"]])}`;
  },
  control() {
    return `${kv([["Federal police", "Small, 600 agents"], ["National Guard", "190,000"], ["Curfews in force", "None"], ["Perimeters", String(perimeters.length)]])}
      ${h("Tools", "the harder ones cost stability")}<div class="acts"><button class="act" disabled>Martial law<small>pick a state on the map</small></button><button class="act" disabled>Emergency powers<small>rule by decree</small></button><button class="act" disabled>Press controls<small>world opinion drops</small></button><button class="act" disabled>Secret police<small>only after emergency powers</small></button></div>`;
  },
  vote() {
    return `${kv([["Next election", "Nov 3, 1936"], ["Days left", String(Math.max(0, 307 - ui.day))], ["Your opponent", "Alf Landon (R)"]])}
      ${h("If it were today", "electoral votes")}<div class="whip"><i style="width:${472 / 531 * 100}%;background:#2f4f7a">D 472</i><i style="width:${59 / 531 * 100}%;background:#a3352a">R 59</i></div>
      <p class="type" style="font-size:15px;color:#4d4333">Switch the map to Votes (key 0) to see every state.</p>`;
  },
  events() {
    return ui.stories.map((s) => `<div class="card2"><div class="lawc"><div><b>${esc(s.h)}</b><small>${esc(s.place)}, ${esc(dateText(Math.max(0, Math.round(s.day))))}</small></div></div></div>`).join("");
  },
};
const wire = {
  congress(host) {
    host.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => {
      if (b.dataset.c === "whip") { ui.capital -= 12; order("Senate whips are working the undecided"); }
      else { ui.billDone = true; ui.treasury += 0.12; order("Revenue Act passes the Senate, 53 to 43"); addStory({ h: "Senate passes Revenue Act, 53 to 43", deck: "Tax on kept profits heads to the House.", kind: "court", place: "Washington" }); }
      renderStats(); railBadges(); openPanel("congress");
    }));
  },
};
