// the file folder that slides up from the bottom center: an event, or a state, city or foreign file.
// it is not a popup: the map keeps working above it. the tabs come from the modules (fileTabs).

import { useGameStore } from "../store";
import { fileTabs } from "../registry";
import { EventFile } from "../../modules/events/ui";

export function Dossier() {
  const game = useGameStore((s) => s.game)!;
  const file = useGameStore((s) => s.file);
  const openFile = useGameStore((s) => s.openFile);
  const close = () => openFile(null);
  let tabs: typeof fileTabs = [];
  let body = null;
  if (file?.kind === "event") {
    body = <EventFile instanceId={file.id} onClose={close} />;
  } else if (file) {
    tabs = fileTabs.filter((t) => t.kind === file.kind && (t.available?.(game, file.id) ?? true));
    const tab = tabs.find((t) => t.id === file.tab) ?? tabs[0];
    if (tab) body = <tab.component id={file.id} />;
  }
  const current = file && file.kind !== "event" ? (tabs.find((t) => t.id === file.tab) ?? tabs[0])?.id : undefined;
  return (
    <section id="dossier" className={file ? "open" : ""} aria-label="File">
      <div className="tabs" role="tablist">
        {file?.kind === "event" && <button role="tab" aria-selected>Event</button>}
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === current} onClick={() => file && file.kind !== "event" && openFile({ ...file, tab: t.id })}>{t.label}</button>
        ))}
      </div>
      <div className="folder paper" style={{ position: "relative" }}>
        {file && <button className="close" onClick={close} style={{ top: 14 }}>Close</button>}
        {body}
      </div>
    </section>
  );
}
