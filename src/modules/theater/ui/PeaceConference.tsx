// the peace conference, drawn on the map (robby asked, like hoi4): the left drawer holds the terms,
// and the beaten country's provinces are clicked on the map. click one to take it, again to make it
// a military zone (still theirs, run by our troops), a third time to leave it to them. then what
// happens to the rest of the country (give it back, a puppet, or annex it all) and the treaties on
// top (reparations, resource rights, bases, access, demilitarize). everything costs war score; sign
// when it adds up. military zones stay on the map after the war, hatched in our color.

import { useEffect } from "react";
import { theaterApi } from "../index";
import { diplomacyApi } from "../../diplomacy";
import { militaryApi } from "../../military";
import { ZOOM_LEVELS, type MapLayer, type ProvinceMap } from "../../../render/ProvinceMap";
import { mapHandle } from "../../../ui/shell/MapStage";
import { useGameStore } from "../../../ui/store";
import type { GameState } from "../../../core";
import { colorOf } from "./WarLayer";
import { applyTool, closePeaceConference as close, current, openPeaceConference, TERMS, usePeaceUi, type Rest, type Tool } from "./peaceUi";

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
        // ours: solid, with a hard edge
        const path = fillPath(p, ours, map.cam.k >= ZOOM_LEVELS.county ? 0.5 : 0.72);
        const edge = path && (map.outlineOf(p) ?? path);
        if (edge) { ctx.strokeStyle = "#dbe8f7"; ctx.lineWidth = 1.6 / k; ctx.stroke(edge); }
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
    const does = tool === "take" ? (isTaken ? "Click to give it back" : `Click to take it: ${theaterApi.provinceCost(game, p)} war score`)
      : tool === "zone" ? (isZone ? "Click to give it back" : `Click to make it a military zone: ${theaterApi.zoneCost(game, p)} war score`)
      : isTaken || isZone ? "Click to give it back" : "Already theirs";
    const held = theaterApi.controller(game, p) === "USA" ? "Our troops hold it" : "Their troops hold it";
    return `<b>${g.name[p]}: ${state}</b><span>${held}</span><em>${does}</em>`;
  },
};

export function PeaceConference() {
  const game = useGameStore((s) => s.game)!;
  const ui = usePeaceUi();
  const order = useGameStore((s) => s.order);
  const leftBusy = useGameStore((s) => !!s.card || (!!s.openPanel && s.openPanel !== "game"));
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
  const spent = Math.max(0, deal.cost);
  const over = deal.cost > deal.score;
  const annex = ui.rest === "annex";
  const held = (g.byOwner.get(enemy) ?? []).filter((p) => onTable(game, enemy, p) && theaterApi.controller(game, p) === "USA");
  const sum = (list: number[], f: (p: number) => number) => list.reduce((t, p) => t + f(p), 0);
  const sign = () => {
    order({ type: "theater/peace", warId: war.id, take: deal.take, zones: deal.zones, demands: deal.demands }, `Peace with ${name} signed`);
    close();
  };
  const tools: Array<{ id: Tool; label: string; hint: string }> = [
    { id: "take", label: "Take", hint: "Ours for good" },
    { id: "zone", label: "Military zone", hint: "Theirs, our troops run it" },
    { id: "leave", label: "Give back", hint: "Stays theirs" },
  ];
  const rests: Array<{ id: Rest; label: string; cost: number }> = [
    { id: "return", label: "Give back", cost: 0 },
    { id: "puppet", label: "Puppet", cost: militaryApi.demands.puppet.cost },
    { id: "annex", label: "Annex all", cost: militaryApi.demands.annex.cost },
  ];
  const restHint = annex ? `All of ${name} becomes ours.` : ui.rest === "puppet" ? "Still its own country, run by our friends: allied with us, our troops cross, our bases go up. Shown in pale blue." : "The rest stays theirs, as it was.";
  const chipList = (list: number[], cost: (p: number) => number, kind: "take" | "zones") => list.length ? (
    <div className="pc-chips">
      {list.map((p) => <button key={p} title="Give it back" onClick={() => { ui.set({ [kind]: ui[kind].filter((q) => q !== p) }); mapHandle.map?.schedule(); }}>{g.name[p]} <small>{cost(p)}</small><i>×</i></button>)}
    </div>
  ) : null;

  return (
    <aside id="peacepanel" className="paper" aria-label="Peace conference">
      <header className="pc-head">
        <div>
          <span className="pc-stamp">{war.capitulated ? "Surrendered" : "Peace talks"}</span>
          <h2>{name}</h2>
        </div>
        <button className="pc-later" onClick={close} title="Close without signing (Esc)">Later</button>
      </header>

      <div className="pc-body">
        <section className="pc-step">
          <h3><b>1</b>Their land<small>pick a tool, then click provinces on the map</small></h3>
          <div className={`pc-tools ${annex ? "off" : ""}`} role="radiogroup">
            {tools.map((t) => (
              <button key={t.id} role="radio" aria-checked={ui.tool === t.id} className={`${t.id} ${ui.tool === t.id ? "on" : ""}`} disabled={annex} onClick={() => ui.set({ tool: t.id })}>
                <i className={`sw ${t.id}`} /><b>{t.label}</b><small>{t.hint}</small>
              </button>
            ))}
          </div>
          {annex ? <p className="pc-note">Annexing all of {name}: every province comes with it.</p> : (
            <>
              <div className="pc-row"><span>Taking</span><b>{deal.take.length ? `${deal.take.length} province${deal.take.length === 1 ? "" : "s"}` : "none"}</b><em>{sum(deal.take, (p) => theaterApi.provinceCost(game, p))}</em></div>
              {chipList(deal.take, (p) => theaterApi.provinceCost(game, p), "take")}
              <div className="pc-row"><span>Military zones</span><b>{deal.zones.length || "none"}</b><em>{sum(deal.zones, (p) => theaterApi.zoneCost(game, p))}</em></div>
              {chipList(deal.zones, (p) => theaterApi.zoneCost(game, p), "zones")}
              <div className="pc-acts">
                {held.length > 0 && <button onClick={() => { ui.set({ take: [...new Set([...ui.take, ...held])], zones: ui.zones.filter((p) => !held.includes(p)) }); mapHandle.map?.schedule(); }}>Take all our troops hold ({held.length})</button>}
                {(deal.take.length > 0 || deal.zones.length > 0) && <button onClick={() => { ui.set({ take: [], zones: [] }); mapHandle.map?.schedule(); }}>Clear</button>}
              </div>
            </>
          )}
        </section>

        <section className="pc-step">
          <h3><b>2</b>The rest of {name}</h3>
          <div className="pc-seg" role="radiogroup">
            {rests.map((r) => (
              <button key={r.id} role="radio" aria-checked={ui.rest === r.id} className={ui.rest === r.id ? "on" : ""} onClick={() => { ui.set({ rest: r.id }); mapHandle.map?.schedule(); }}>
                <b>{r.label}</b><small>{r.cost ? r.cost : "free"}</small>
              </button>
            ))}
          </div>
          <p className="pc-note">{restHint}</p>
        </section>

        {!annex && (
          <section className="pc-step">
            <h3><b>3</b>Treaties<small>one sided, they sign them</small></h3>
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
        <div className="pc-score">
          <span><b>{spent}</b> of {score} war score</span>
          <i><b style={{ width: `${Math.min(100, (spent / Math.max(1, score)) * 100)}%` }} /></i>
          <small>{over ? `${spent - score} more than we have: drop something` : deal.cost < 0 ? "Nothing asked: a white peace" : `${score - spent} left over`}</small>
        </div>
        <button className="pc-sign" disabled={over} onClick={sign}>{deal.cost < 0 ? "Make peace" : "Sign"}</button>
      </footer>
    </aside>
  );
}
