// the file folder that slides up from the bottom center for a state, city or foreign file, and the
// event card in the middle of the screen. the folder is not a popup: the map keeps working above it.

import { useEffect, useRef } from "react";
import { useGameStore } from "../store";
import { fileTabs } from "../registry";
import { EventFile } from "../../modules/events/ui";
import { eventsApi } from "../../modules/events";

// events get their own card in the middle of the screen, over a blurred map
export function EventModal() {
  const file = useGameStore((s) => s.file);
  const openFile = useGameStore((s) => s.openFile);
  if (file?.kind !== "event") return null;
  const close = () => openFile(null);
  return (
    <div className="evmodal" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <section className="folder paper evcard" role="dialog" aria-label="Event">
        <button className="close" onClick={close} title="Decide later (Esc)">Later</button>
        <EventFile instanceId={file.id} onClose={close} />
      </section>
    </div>
  );
}

// important events open on their own, one at a time; the rest wait on the dispatch slips
export function useAutoOpenEvents() {
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const check = () => {
      const { game, file, openFile } = useGameStore.getState();
      if (!game) return;
      const pending = eventsApi.getPending(game);
      for (const p of pending) if (!eventsApi.getDef(p.eventId)?.important) seen.current.add(p.id);
      if (file?.kind === "event" && pending.some((p) => p.id === file.id)) return;
      const next = pending.find((p) => !seen.current.has(p.id));
      if (!next) return;
      seen.current.add(next.id);
      openFile({ kind: "event", id: next.id });
    };
    check();
    return useGameStore.subscribe((s, prev) => { if (s.game !== prev.game || s.file !== prev.file) check(); });
  }, []);
}

export function Dossier() {
  const game = useGameStore((s) => s.game)!;
  const file = useGameStore((s) => s.file);
  const openFile = useGameStore((s) => s.openFile);
  const close = () => openFile(null);
  let tabs: typeof fileTabs = [];
  let body = null;
  if (file && file.kind !== "event") {
    tabs = fileTabs.filter((t) => t.kind === file.kind && (t.available?.(game, file.id) ?? true));
    const tab = tabs.find((t) => t.id === file.tab) ?? tabs[0];
    if (tab) body = <tab.component id={file.id} />;
  }
  const current = file && file.kind !== "event" ? (tabs.find((t) => t.id === file.tab) ?? tabs[0])?.id : undefined;
  return (
    <section id="dossier" className={file && file.kind !== "event" ? "open" : ""} aria-label="File">
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === current} onClick={() => file && file.kind !== "event" && openFile({ ...file, tab: t.id })}>{t.label}</button>
        ))}
      </div>
      <div className="folder paper" style={{ position: "relative" }}>
        {file && file.kind !== "event" && <button className="close" onClick={close} style={{ top: 14 }}>Close</button>}
        {body}
      </div>
    </section>
  );
}
