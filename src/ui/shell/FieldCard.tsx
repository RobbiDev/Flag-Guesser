// the paper card pinned to the place you clicked: its numbers and 4 to 6 actions, all supplied by
// the modules (see cardSources in the registry). it follows the map as you pan.

import { useEffect, useLayoutEffect, useRef } from "react";
import { project } from "../../render/geo";
import { useGameStore, type FieldCard as Card } from "../store";
import { Meter, Stamp } from "../kit";
import { cardSources } from "../registry";
import type { CardAction, CardHeader, CardMeter } from "../contrib";
import { mapHandle } from "./MapStage";

// "build here" on a city: the tiles module plugs build mode in; without it, just fly in close
export const buildHook: { enter: ((lon: number, lat: number) => void) | null } = { enter: null };
export function enterCity(lon: number, lat: number) {
  if (buildHook.enter) buildHook.enter(lon, lat);
  else mapHandle.map?.flyToWorld(project([lon, lat]), 70);
}

export function FieldCard() {
  const game = useGameStore((s) => s.game)!;
  const card = useGameStore((s) => s.card);
  const showCard = useGameStore((s) => s.showCard);
  const cardRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const cardNow = useRef<Card | null>(card);
  cardNow.current = card;

  // keep the card next to its pin as the map moves
  const placeRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    const place = () => {
      const c = cardNow.current, el = cardRef.current, pin = pinRef.current, map = mapHandle.map;
      if (!c || !el || !pin || !map) return;
      const [x, y] = map.screenOf([c.lon, c.lat]);
      const w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
      let left = x + 26, top = y - 22;
      if (left + w > vw - 290) left = x - w - 26; // keep clear of the dispatch column
      left = Math.max(8, Math.min(vw - w - 8, left));
      top = Math.max(100, Math.min(vh - h - 12, top));
      el.style.transform = `translate(${left}px,${top}px)`;
      pin.style.transform = `translate(${x}px,${y}px) rotate(45deg)`;
    };
    placeRef.current = place;
    mapHandle.afterDraw.add(place);
    return () => { mapHandle.afterDraw.delete(place); };
  }, []);
  // a new card, or the card's contents changed size: move it, without redrawing the map
  useLayoutEffect(() => { placeRef.current(); }, [card, game]);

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
  actions.sort((a, b) => Number(a.ui === "file") - Number(b.ui === "file"));
  const run = (a: CardAction) => {
    const store = useGameStore.getState();
    if (a.order) store.order(a.order, a.orderText ?? a.label);
    if (a.ui === "file") store.openFile({ kind: card.kind, id: card.id });
    if (a.ui === "panel" && a.panel) store.setOpenPanel(a.panel);
    if (a.ui === "enter_city") { enterCity(card.lon, card.lat); store.showCard(null); }
  };
  return (
    <>
      <div id="pin" ref={pinRef} />
      <section id="card" className="paper" ref={cardRef} aria-live="polite">
        <button className="x" aria-label="Close" onClick={() => showCard(null)}>×</button>
        <Stamp tone={header.stampTone}>{header.stamp}</Stamp>
        <h3 style={{ marginTop: 8 }}>{header.title}</h3>
        <div className="sub type">{header.sub}</div>
        {meters.slice(0, 5).map((m) => <Meter key={m.label} label={m.label} value={m.value} text={m.text} />)}
        <div className="acts">
          {actions.slice(0, 6).map((a) => (
            <button key={a.id} className="act" disabled={a.disabled} onClick={() => run(a)}>{a.label}<small>{a.hint}</small></button>
          ))}
        </div>
      </section>
    </>
  );
}
