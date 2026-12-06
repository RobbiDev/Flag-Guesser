// the peace conference, drawn on the map (robby asked, like hoi4). a panel on the left holds the
// treaty; the beaten country's land is picked on the map itself. clicking a province takes it (or
// makes it a military zone, with the other brush), and the map shows it at once as it will be: taken
// land turns into us ground with the border moved around it, a zone is hatched, a puppet gets a pale
// wash of our color. the panel is a budget (the war score, split by what it's spent on), the land
// picked as a short ledger, what happens to the rest of the country, the treaties, and the treaty in
// one plain sentence above the Sign button. military zones stay hatched on the map after the war.

import { useEffect, useState } from "react";
import { theaterApi } from "../index";
import { diplomacyApi } from "../../diplomacy";
import { militaryApi } from "../../military";
import type { MapLayer, ProvinceMap } from "../../../render/ProvinceMap";
import { mapHandle } from "../../../ui/shell/MapStage";
import { useGameStore } from "../../../ui/store";
import type { GameState } from "../../../core";
import { colorOf } from "./WarLayer";
import { applyTool, closePeaceConference as close, current, openPeaceConference, TERMS, usePeaceUi, type Rest } from "./peaceUi";

// a province of theirs still on the table (not handed over in an earlier peace)
function onTable(game: GameState, enemy: string, p: number) {
  const g = theaterApi.graph(game);
  return !!g && p >= 0 && p < g.count && g.owner[p] === enemy && !theaterApi.getCeded(game)[p] && !theaterApi.getZones(game)[p];
}

const provinceAt = (map: ProvinceMap, x: number, y: number): number | null => {
  const p = map.provinceAt(x, y);
  return p && (p.kind === "county" || p.kind === "foreign") ? p.index : null;
};

// a hatch in a color, for military zones
const hatches = new Map<string, CanvasPattern>();
function hatch(ctx: CanvasRenderingContext2D, color: string) {
  let p = hatches.get(color);
  if (!p) {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const g = c.getContext("2d")!;
    g.strokeStyle = color; g.lineWidth = 4;
    g.beginPath();
    for (let i = -16; i <= 32; i += 8) { g.moveTo(i, 0); g.lineTo(i + 16, 16); }
    g.stroke();
    p = ctx.createPattern(c, "repeat")!;
    hatches.set(color, p);
  }
  return p;
}

let hover: number | null = null;
const shown = new Set<string>();

const layer: MapLayer = {
  drawWorld(map, ctx, k) {
    const game = useGameStore.getState().game;
    if (!game) return;
    const ours = colorOf("USA");
    const fillPath = (p: number, style: string | CanvasPattern, alpha: number) => {
      const path = map.pathOf(p), box = map.boxOf(p);
      if (!path || (box && !map.inView(box))) return null;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = style;
      ctx.fill(path);
      ctx.globalAlpha = 1;
      return path;
    };
    const zoneStyle = (p: number) => {
      const pat = hatch(ctx, ours);
      pat.setTransform(new DOMMatrix().scale(1 / k));
      fillPath(p, ours, 0.18);
      const path = fillPath(p, pat, 0.9);
      const edge = path && (map.outlineOf(p) ?? path);
      if (!edge) return;
      ctx.save();
      ctx.setLineDash([6 / k, 4 / k]); ctx.strokeStyle = ours; ctx.lineWidth = 2 / k;
      ctx.stroke(edge);
      ctx.restore();
    };
    // our puppets on the political map: a pale wash of our color over their own (still their own
    // country, run by us)
    if (useGameStore.getState().mapMode === "political") {
      const g = theaterApi.graph(game);
      const now = current(game);
      for (const t of diplomacyApi.getTreaties(game)) {
        if (t.kind !== "puppet" || t.a !== "USA" || !g || now?.enemy === t.b) continue;
        for (const p of g.byOwner.get(t.b) ?? []) if (onTable(game, t.b, p)) fillPath(p, "#a9c7e8", 0.4);
      }
    }
    // military zones from earlier peaces, always
    for (const p of Object.keys(theaterApi.getZones(game)).map(Number)) zoneStyle(p);

    const now = current(game);
    if (!now) return;
    const g = theaterApi.graph(game)!;
    const take = new Set(now.deal.take), zones = new Set(now.deal.zones);
    const annex = now.ui.rest === "annex";
    for (const p of g.byOwner.get(now.enemy) ?? []) {
      if (!onTable(game, now.enemy, p)) continue;
      if (annex || take.has(p)) {
        // being taken: the map already draws it as our land (see MapStage's holders); a bright
        // edge marks it as part of this treaty
        const edge = map.outlineOf(p) ?? map.pathOf(p), box = map.boxOf(p);
        if (edge && (!box || map.inView(box))) {
          ctx.save();
          ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2 / k;
          ctx.shadowColor = "rgba(255,255,255,.7)"; ctx.shadowBlur = 6;
          ctx.stroke(edge);
          ctx.restore();
        }
      }
      else if (zones.has(p)) zoneStyle(p);
      else if (now.ui.rest === "puppet") fillPath(p, "#a9c7e8", 0.4); // a puppet: a pale wash of our color
    }
    // the province under the cursor
    if (hover !== null && onTable(game, now.enemy, hover) && !annex) {
      const path = map.outlineOf(hover) ?? map.pathOf(hover);
      if (path) {
        ctx.save();
        ctx.shadowColor = "rgba(255,213,106,.9)"; ctx.shadowBlur = 8;
        ctx.strokeStyle = "#ffd56a"; ctx.lineWidth = 2.5 / k;
        ctx.stroke(path);
        ctx.restore();
      }
    }
  },
  // click a province of theirs: the tool in hand (take it, make it a military zone, give it back)
  hit(map, x, y) {
    const game = useGameStore.getState().game;
    const now = game && current(game);
    if (!game || !now) return false;
    const p = provinceAt(map, x, y);
    if (p !== null && onTable(game, now.enemy, p) && now.ui.rest !== "annex") applyTool(p);
    return true; // the conference has the map
  },
  rightClick(map, x, y) {
    const game = useGameStore.getState().game;
    const now = game && current(game);
    if (!game || !now) return false;
    const p = provinceAt(map, x, y);
    if (p !== null) now.ui.set({ take: now.ui.take.filter((q) => q !== p), zones: now.ui.zones.filter((q) => q !== p) });
    map.schedule();
    return true;
  },
  hover(map, x, y) {
    const game = useGameStore.getState().game;
    const now = game && current(game);
    if (!game || !now) { if (hover !== null) { hover = null; map.schedule(); } return null; }
    const p = provinceAt(map, x, y);
    if (p !== hover) { hover = p; map.schedule(); }
    if (p === null) return null;
    const g = theaterApi.graph(game)!;
    if (!onTable(game, now.enemy, p)) {
      const z = theaterApi.getZones(game)[p];
      return z ? `<b>${g.name[p]}</b><span>Our military zone</span>` : null;
    }
    if (now.ui.rest === "annex") return `<b>${g.name[p]}</b><span>Annexing all of ${diplomacyApi.getCountryName(game, now.enemy)}: it comes with it</span>`;
    const isTaken = now.ui.take.includes(p), isZone = now.ui.zones.includes(p);
    const state = isTaken ? "Ours" : isZone ? "Military zone" : "Stays theirs";
    const tool = now.ui.tool;
    const does = (tool === "zone" ? isZone : isTaken) ? "Click to give it back"
      : tool === "zone" ? `Click to make it a military zone: ${theaterApi.zoneCost(game, p)} war score`
      : `Click to take it: ${theaterApi.provinceCost(game, p)} war score`;
    const held = theaterApi.controller(game, p) === "USA" ? "Our troops hold it" : "Their troops hold it";
    return `<b>${g.name[p]}: ${state}</b><span>${held}</span><em>${does}</em>`;
  },
};

export function PeaceConference() {
  const game = useGameStore((s) => s.game)!;
  const ui = usePeaceUi();
  const order = useGameStore((s) => s.order);
  const leftBusy = useGameStore((s) => !!s.card || (!!s.openPanel && s.openPanel !== "game"));
  const [showAll, setShowAll] = useState(false);
  // the map layer goes first, so while the conference is open its clicks win
  useEffect(() => {
    let added: ProvinceMap | null = null;
    const attach = () => {
      const m = mapHandle.map;
      if (!m || added === m) return;
      m.layers.unshift(layer);
      added = m;
    };
    attach();
    const t = setInterval(attach, 500);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && usePeaceUi.getState().warId) { close(); e.stopImmediatePropagation(); } };
    // the clock stays stopped while the conference is open (robby asked): play, a speed key or a save
    // loading can't start it until you sign or close it
    const hold = () => {
      const st = useGameStore.getState();
      if (!usePeaceUi.getState().warId || st.paused) return;
      st.setPaused(true);
      st.showToast("Sign the peace or close the conference first");
    };
    const unsubGame = useGameStore.subscribe((s, prev) => { if (s.paused !== prev.paused) hold(); });
    const unsubPeace = usePeaceUi.subscribe((s, prev) => { if (s.warId && !prev.warId) useGameStore.getState().setPaused(true); });
    window.addEventListener("keydown", onKey, true);
    return () => { clearInterval(t); unsubGame(); unsubPeace(); window.removeEventListener("keydown", onKey, true); if (added) added.layers = added.layers.filter((l) => l !== layer); };
  }, []);
  // they surrendered: the conference opens by itself (once per war)
  const surrendered = diplomacyApi.getWarsOf(game, "USA").filter((w) => w.capitulated).map((w) => w.id).join(",");
  useEffect(() => {
    for (const id of surrendered.split(",").filter(Boolean)) {
      if (shown.has(id)) continue;
      shown.add(id);
      openPeaceConference(id);
    }
  }, [surrendered]);
  // the war ended some other way: the conference goes
  const now = ui.warId ? current(game) : null;
  useEffect(() => { if (ui.warId && !now) close(); }, [ui.warId, now]);
  if (!now || leftBusy) return null;

  const g = theaterApi.graph(game)!;
  const { deal, enemy, war } = now;
  const name = diplomacyApi.getCountryName(game, enemy);
  const score = Math.max(0, Math.round(deal.score));
  const annex = ui.rest === "annex";
  const cost = (p: number) => theaterApi.provinceCost(game, p), zcost = (p: number) => theaterApi.zoneCost(game, p);
  // where the war score goes: land, the rest of the country, treaties
  const landCost = deal.take.reduce((t, p) => t + cost(p), 0) + deal.zones.reduce((t, p) => t + zcost(p), 0);
  const restCost = ui.rest === "puppet" ? militaryApi.demands.puppet.cost : annex ? militaryApi.demands.annex.cost : 0;
  const termCost = annex ? 0 : ui.terms.reduce((t, d) => t + militaryApi.demands[d].cost, 0);
  const spent = landCost + restCost + termCost, left = score - spent;
  const over = deal.cost > deal.score, nothing = deal.cost < 0;
  const pct = (n: number) => `${Math.min(100, (n / Math.max(1, Math.max(score, spent))) * 100)}%`;
  const held = (g.byOwner.get(enemy) ?? []).filter((p) => onTable(game, enemy, p) && theaterApi.controller(game, p) === "USA");
  const redraw = () => mapHandle.map?.schedule();
  const drop = (p: number) => { ui.set({ take: ui.take.filter((q) => q !== p), zones: ui.zones.filter((q) => q !== p) }); redraw(); };
  const flip = (p: number) => { // ours <-> military zone
    if (ui.take.includes(p)) ui.set({ take: ui.take.filter((q) => q !== p), zones: [...ui.zones, p] });
    else ui.set({ zones: ui.zones.filter((q) => q !== p), take: [...ui.take, p] });
    redraw();
  };
  const sign = () => {
    order({ type: "theater/peace", warId: war.id, take: deal.take, zones: deal.zones, demands: deal.demands }, `Peace with ${name} signed`);
    close();
  };
  const land = [...deal.take.map((p) => ({ p, zone: false })), ...deal.zones.map((p) => ({ p, zone: true }))];
  const rows = showAll ? land : land.slice(0, 6);
  const rests: Array<{ id: Rest; label: string; cost: number; hint: string }> = [
    { id: "return", label: "Give it back", cost: 0, hint: `Stays ${name}'s, as it was` },
    { id: "puppet", label: "Puppet", cost: militaryApi.demands.puppet.cost, hint: "Their country, our government. Allied, our troops cross, our bases go up" },
    { id: "annex", label: "Annex it all", cost: militaryApi.demands.annex.cost, hint: `All of ${name} becomes American` },
  ];
  // the treaty in a plain sentence or two
  const list = (ps: number[]) => { const n = ps.map((p) => g.name[p]); return n.length <= 3 ? n.join(n.length === 2 ? " and " : ", ").replace(/, ([^,]*)$/, " and $1") : `${n.slice(0, 2).join(", ")} and ${n.length - 2} more`; };
  const lines: string[] = [];
  if (annex) lines.push(`All of ${name} becomes American.`);
  else {
    if (deal.take.length) lines.push(`${list(deal.take)} become${deal.take.length === 1 ? "s" : ""} American.`);
    if (deal.zones.length) lines.push(`${list(deal.zones)} become${deal.zones.length === 1 ? "s a military zone" : " military zones"}.`);
    if (ui.rest === "puppet") lines.push(`${deal.take.length || deal.zones.length ? "The rest of " : ""}${name} becomes our puppet.`);
    else if (deal.take.length || deal.zones.length) lines.push(`The rest stays ${name}'s.`);
    if (ui.terms.length) lines.push(`They sign: ${ui.terms.map((d) => militaryApi.demands[d].label.toLowerCase()).join(", ")}.`);
  }
  if (!lines.length) lines.push(`A white peace: everything goes back to ${name}.`);

  return (
    <aside id="peacepanel" className="paper" aria-label="Peace conference">
      <header className="pc-head">
        <div>
          <span className="pc-stamp">{war.capitulated ? "Surrendered" : "Peace talks"}</span>
          <h2>{name}</h2>
        </div>
        <button className="pc-later" onClick={close} title="Close without signing (Esc)">Later</button>
      </header>

      {/* the budget: what's left, and where the rest went */}
      <div className={`pc-budget ${over ? "over" : ""}`}>
        <div className="pc-left"><b>{left}</b><span>{over ? "over" : "war score left"}</span></div>
        <div className="pc-meter">
          <i>
            <b className="land" style={{ width: pct(landCost) }} />
            <b className="rest" style={{ width: pct(restCost) }} />
            <b className="terms" style={{ width: pct(termCost) }} />
          </i>
          <div className="pc-key">
            <span className="land">Land <b>{landCost}</b></span>
            <span className="rest">Country <b>{restCost}</b></span>
            <span className="terms">Treaties <b>{termCost}</b></span>
            <span className="of">of {score}</span>
          </div>
        </div>
      </div>

      <div className="pc-body">
        <section className="pc-step">
          <h3><b>1</b>Take land</h3>
          {annex ? <p className="pc-note">Annexing all of {name}: every province comes with it.</p> : (
            <>
              <p className="pc-hint">Click {name}'s provinces on the map. Click one again to give it back.</p>
              <div className="pc-brush" role="radiogroup" aria-label="What a click on the map does">
                <button role="radio" aria-checked={ui.tool !== "zone"} className={ui.tool !== "zone" ? "on" : ""} onClick={() => ui.set({ tool: "take" })}><i className="sw take" />Click takes it</button>
                <button role="radio" aria-checked={ui.tool === "zone"} className={ui.tool === "zone" ? "on" : ""} onClick={() => ui.set({ tool: "zone" })}><i className="sw zone" />Click makes a military zone</button>
              </div>
              {land.length === 0 ? (
                <div className="pc-empty">
                  <b>Nothing taken yet</b>
                  <span>The map shows each province cut out of {name} as you pick it.</span>
                </div>
              ) : (
                <ul className="pc-land">
                  {rows.map(({ p, zone }) => (
                    <li key={p}>
                      <i className={`sw ${zone ? "zone" : "take"}`} />
                      <b>{g.name[p]}</b>
                      <button className="kind" title={zone ? "Still theirs, our troops run it. Click to take it outright" : "Ours for good. Click to make it a military zone instead (half the cost)"} onClick={() => flip(p)}>{zone ? "Military zone" : "Ours"}</button>
                      <em>{zone ? zcost(p) : cost(p)}</em>
                      <button className="x" title="Give it back" aria-label={`Give ${g.name[p]} back`} onClick={() => drop(p)}>×</button>
                    </li>
                  ))}
                  {land.length > 6 && <li className="more"><button onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `and ${land.length - 6} more`}</button></li>}
                </ul>
              )}
              <div className="pc-acts">
                {held.some((p) => !ui.take.includes(p)) && <button onClick={() => { ui.set({ take: [...new Set([...ui.take, ...held])], zones: ui.zones.filter((p) => !held.includes(p)) }); redraw(); }}>Take all {held.length} our troops hold</button>}
                {land.length > 0 && <button onClick={() => { ui.set({ take: [], zones: [] }); redraw(); }}>Give it all back</button>}
              </div>
            </>
          )}
        </section>

        <section className="pc-step">
          <h3><b>2</b>{land.length && !annex ? `The rest of ${name}` : `${name} itself`}</h3>
          <div className="pc-rest" role="radiogroup">
            {rests.map((r) => (
              <button key={r.id} role="radio" aria-checked={ui.rest === r.id} className={ui.rest === r.id ? "on" : ""} onClick={() => { ui.set({ rest: r.id }); redraw(); }}>
                <i className="dot" />
                <span><b>{r.label}</b><small>{r.hint}</small></span>
                <em>{r.cost || "free"}</em>
              </button>
            ))}
          </div>
        </section>

        {!annex && (
          <section className="pc-step">
            <h3><b>3</b>Make them sign</h3>
            <div className="pc-terms">
              {TERMS.map((d) => {
                const info = militaryApi.demands[d], on = ui.terms.includes(d);
                return (
                  <button key={d} className={on ? "on" : ""} aria-pressed={on} title={info.hint} onClick={() => ui.set({ terms: on ? ui.terms.filter((x) => x !== d) : [...ui.terms, d] })}>
                    <i className="box" /><b>{info.label}</b><em>{info.cost}</em>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <footer className={`pc-foot ${over ? "over" : ""}`}>
        <p className="pc-treaty">{over ? `That's ${spent - score} more war score than we have. Give something back.` : lines.join(" ")}</p>
        <button className="pc-sign" disabled={over} onClick={sign}>{nothing ? "Make peace" : "Sign the treaty"}</button>
      </footer>
    </aside>
  );
}
