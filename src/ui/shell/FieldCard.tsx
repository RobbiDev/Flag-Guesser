// the inspector: click a country, state, city or (zoomed in) a province and the left drawer slides in
// with its flag or seal, the numbers that matter and its actions as plain buttons. its file (the
// tabs modules add through fileTabs) sits in the same drawer as folder tabs next to "Overview". an
// action that does something asks first in a small window that says what will happen; buttons that
// only open things (a panel, build mode) go straight there. modules supply the content through
// cardSources and fileTabs in the registry.

import { useEffect, useRef, useState } from "react";
import { project } from "../../render/geo";
import { useGameStore, type FieldCard as Card } from "../store";
import { Bar3, H, PanelHead, Portrait } from "../kit";
import { cardSources, fileTabs } from "../registry";
import type { CardAction, CardHeader, CardMeter } from "../contrib";
import { mapHandle } from "./MapStage";
import { Flag } from "../flags";
import { Drawer } from "./Drawer";

// "build here" on a city or province: the tiles module plugs build mode in; without it, just fly in close
export const buildHook: { enter: ((lon: number, lat: number, county?: number) => void) | null } = { enter: null };
export function enterCity(lon: number, lat: number, county?: number) {
  if (buildHook.enter) buildHook.enter(lon, lat, county);
  else mapHandle.map?.flyToWorld(project([lon, lat]), 70);
}

export function FieldCard() {
  const game = useGameStore((s) => s.game)!;
  const live = useGameStore((s) => s.card);
  const showCard = useGameStore((s) => s.showCard);
  const [confirm, setConfirm] = useState<CardAction | null>(null);
  // keep the last place while the drawer slides out, so it doesn't go blank on the way
  const last = useRef<Card | null>(null);
  if (live) last.current = live;
  const card = live ?? last.current;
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
  // the file is the drawer's other tabs now, so "open the file" buttons go
  const list = actions.filter((a) => a.ui !== "file");
  const files = fileTabs.filter((t) => t.kind === card.kind && (t.available?.(game, card.id) ?? true));
  const tabs = [{ id: "overview", label: "Overview" }, ...files.map((t) => ({ id: t.id, label: t.label }))];
  const fileTab = card.tab === "__file" ? files[0] : files.find((t) => t.id === card.tab);
  const tab = fileTab?.id ?? "overview";
  const go = (a: CardAction) => {
    const store = useGameStore.getState();
    if (a.ui === "panel" && a.panel) store.setOpenPanel(a.panel);
    if (a.ui === "enter_city") { enterCity(card.lon, card.lat, card.kind === "county" ? Number(card.id) : undefined); store.showCard(null); }
    if (a.ui === "state" && a.panel) store.showCard({ kind: "state", id: a.panel, lon: card.lon, lat: card.lat });
  };
  const run = (a: CardAction) => (a.order ? setConfirm(a) : go(a));
  const close = () => showCard(null);
  return (
    <>
      <Drawer id="inspector" open={!!live} label={header.title} tabs={tabs} tab={tab}
        onTab={(id) => showCard({ ...card, tab: id === "overview" ? undefined : id })}>
        {fileTab ? (
          <div className="ud-file">
            <button className="ud-close" onClick={close} aria-label="Close">Close</button>
            <fileTab.component id={card.id} />
          </div>
        ) : (
          <>
            <PanelHead title={header.title} onClose={close} />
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
          </>
        )}
      </Drawer>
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
