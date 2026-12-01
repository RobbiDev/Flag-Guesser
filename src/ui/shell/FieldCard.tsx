// the inspector: click a country, state, city or (zoomed in) a province and the left drawer slides in
// (the same one as the nation view) with its flag or seal, the numbers that matter and its actions as plain buttons. an
// action that does something asks first in a small window that says what will happen; buttons that
// only open things (the full file, a panel, build mode) go straight there. modules supply the
// content through cardSources in the registry.

import { useEffect, useState } from "react";
import { project } from "../../render/geo";
import { useGameStore } from "../store";
import { Bar3, H, PanelHead, Portrait } from "../kit";
import { cardSources } from "../registry";
import type { CardAction, CardHeader, CardMeter } from "../contrib";
import { mapHandle } from "./MapStage";
import { Flag } from "../flags";

// "build here" on a city or province: the tiles module plugs build mode in; without it, just fly in close
export const buildHook: { enter: ((lon: number, lat: number, county?: number) => void) | null } = { enter: null };
export function enterCity(lon: number, lat: number, county?: number) {
  if (buildHook.enter) buildHook.enter(lon, lat, county);
  else mapHandle.map?.flyToWorld(project([lon, lat]), 70);
}

export function FieldCard() {
  const game = useGameStore((s) => s.game)!;
  const card = useGameStore((s) => s.card);
  const showCard = useGameStore((s) => s.showCard);
  const [confirm, setConfirm] = useState<CardAction | null>(null);
  useEffect(() => { setConfirm(null); }, [card?.kind, card?.id]);

  if (!card) return null;
  const sources = cardSources.filter((s) => s.kind === card.kind);
  let header: CardHeader | null = null;
  const meters: CardMeter[] = [];
  const Body = sources.find((x) => x.body)?.body;
  const actions: CardAction[] = [];
  for (const s of sources) {
    header ??= s.header?.(game, card.id) ?? null;
    meters.push(...(s.meters?.(game, card.id) ?? []));
    actions.push(...(s.actions?.(game, card.id) ?? []));
  }
  if (!header) return null;
  // the full file is a button in the header; everything else is an action
  const file = actions.find((a) => a.ui === "file");
  const list = actions.filter((a) => a.ui !== "file");
  const go = (a: CardAction) => {
    const store = useGameStore.getState();
    if (a.ui === "file") store.openFile({ kind: card.kind, id: card.id });
    if (a.ui === "panel" && a.panel) store.setOpenPanel(a.panel);
    if (a.ui === "enter_city") { enterCity(card.lon, card.lat, card.kind === "county" ? Number(card.id) : undefined); store.showCard(null); }
    if (a.ui === "state" && a.panel) store.showCard({ kind: "state", id: a.panel, lon: card.lon, lat: card.lat });
  };
  const run = (a: CardAction) => (a.order ? setConfirm(a) : go(a));
  return (
    <>
      {/* the same paper drawer as the nation view (the flag in the top bar), for whatever you clicked */}
      <section id="inspector" className="paper drawer open" aria-label={header.title}>
        <PanelHead title={header.title} onClose={() => showCard(null)} />
        {card.kind === "country" && <Flag id={card.id} className="bigflag" />}
        <p className="gov">{header.sub}</p>
        {/* plain facts, label and value, so the data is easy to find */}
        {card.kind === "country" && (
          <dl className="facts">
            <div><dt>Stance toward us</dt><dd className={`tone-${header.stampTone}`}>{header.stamp}</dd></div>
          </dl>
        )}
        {header.leader && (
          <div className="leader">
            <Portrait name={header.leader} />
            <div><b>{header.leader}</b><small>{card.kind === "country" ? "Head of government" : ""}</small></div>
          </div>
        )}
        {meters.length > 0 && (
          <>
            <H>At a glance</H>
            {meters.slice(0, 6).map((m) => <Bar3 key={m.label} label={m.label} value={m.value} text={m.text} />)}
          </>
        )}
        {Body && <Body id={card.id} />}
        {list.length > 0 && (
          <>
            <H>Actions</H>
            <div className="in-acts">
              {list.map((a) => (
                <button key={a.id} className="in-act" disabled={a.disabled} title={a.disabled ? a.hint : undefined} onClick={() => run(a)}>{a.label}</button>
              ))}
            </div>
          </>
        )}
        {file && <button className="in-file" onClick={() => go(file)}>{file.label}</button>}
      </section>
      {confirm && (
        <div className="confirm" role="dialog" aria-label={confirm.label} onMouseDown={(e) => { if (e.target === e.currentTarget) setConfirm(null); }}
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setConfirm(null); } }}>
          <div className="cf-sheet steel">
            <span className="cf-where">{header.title}</span>
            <h3>{confirm.label}</h3>
            <div className="cf-what"><b>What happens</b><p>{sentence(confirm.hint)}</p></div>
            <div className="cf-btns">
              <button className="cf-yes" autoFocus onClick={() => { useGameStore.getState().order(confirm.order!, confirm.orderText ?? confirm.label); setConfirm(null); }}>Do it</button>
              <button onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// action hints are short notes ("-8 capital, approval up"): read them as a sentence
function sentence(hint: string): string {
  const t = hint.trim();
  if (!t) return "It's done right away.";
  const s = t[0].toUpperCase() + t.slice(1);
  return /[.!?]$/.test(s) ? s : `${s}.`;
}
