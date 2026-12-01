// the inspector: click a country, state, city or (zoomed in) a province and a drawer slides in from
// the right with its flag or seal, the numbers that matter and its actions as plain buttons. an
// action that does something asks first in a small window that says what will happen; buttons that
// only open things (the full file, a panel, build mode) go straight there. modules supply the
// content through cardSources in the registry.

import { useEffect, useState } from "react";
import { project } from "../../render/geo";
import { useGameStore } from "../store";
import { Meter } from "../kit";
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
  useEffect(() => {
    document.body.classList.toggle("inspecting", !!card);
    return () => document.body.classList.remove("inspecting");
  }, [card]);

  if (!card) return null;
  const sources = cardSources.filter((s) => s.kind === card.kind);
  let header: CardHeader | null = null;
  const meters: CardMeter[] = [];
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
    if (a.ui === "file") store.openFile({ kind: card.kind as "state" | "country" | "city", id: card.id });
    if (a.ui === "panel" && a.panel) store.setOpenPanel(a.panel);
    if (a.ui === "enter_city") { enterCity(card.lon, card.lat, card.kind === "county" ? Number(card.id) : undefined); store.showCard(null); }
    if (a.ui === "state" && a.panel) store.showCard({ kind: "state", id: a.panel, lon: card.lon, lat: card.lat });
  };
  const run = (a: CardAction) => (a.order ? setConfirm(a) : go(a));
  return (
    <>
      <aside id="inspector" className="steel" aria-label={header.title}>
        <div className="in-head">
          {card.kind === "country" ? <Flag id={card.id} /> : <span className={`in-seal ${card.kind}`}>{header.stamp}</span>}
          <div className="in-title">
            <h3>{header.title}</h3>
            <span>{header.sub}</span>
          </div>
          <button className="in-x" aria-label="Close" title="Close (Esc)" onClick={() => showCard(null)}>×</button>
        </div>
        {meters.length > 0 && <div className="in-meters">{meters.slice(0, 6).map((m) => <Meter key={m.label} label={m.label} value={m.value} text={m.text} />)}</div>}
        {list.length > 0 && (
          <div className="in-acts">
            {list.map((a) => (
              <button key={a.id} className="in-act" disabled={a.disabled} title={a.disabled ? a.hint : undefined} onClick={() => run(a)}>{a.label}</button>
            ))}
          </div>
        )}
        {file && <button className="in-file" onClick={() => go(file)}>{file.label}</button>}
      </aside>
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
