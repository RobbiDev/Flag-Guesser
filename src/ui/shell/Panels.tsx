// the panel strip under the top bar and the panel slot on the left. one open at a time; esc closes it.

import { useGameStore } from "../store";
import { Icon, PanelHead } from "../kit";
import { panels } from "../registry";
import { NationView } from "../../modules/executive/ui";
import { GamePanel } from "../GamePanel";

// the strip under the top bar, hoi style: the government buttons, then every overview
export function PanelBar() {
  const game = useGameStore((s) => s.game)!;
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const list = panels.filter((p) => p.available?.(game) ?? true);
  const button = (p: (typeof panels)[number]) => {
    const badge = p.badge?.(game) ?? 0;
    return (
      <button key={p.id} data-name={p.name} aria-label={p.name} aria-pressed={openPanel === p.id} onClick={() => setOpenPanel(openPanel === p.id ? null : p.id)}>
        <Icon name={p.icon} />
        {badge > 0 && <span className="badge">{badge}</span>}
      </button>
    );
  };
  return (
    <nav id="panelbar" aria-label="Panels">
      <div className="pb-group gov">{list.filter((p) => p.slot === "top").map(button)}</div>
      <div className="pb-group">{list.filter((p) => p.slot === "rail").map(button)}</div>
    </nav>
  );
}

export function PanelSlots() {
  const game = useGameStore((s) => s.game)!;
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const def = panels.find((p) => p.id === openPanel);
  const open = openPanel === "nation" || openPanel === "game" || !!def;
  const close = () => setOpenPanel(null);
  return (
    <section id="nation" className={`paper ${open ? "open" : ""} ${def ? "wide" : ""}`} aria-label="Panel">
      {openPanel === "nation" && <NationView />}
      {openPanel === "game" && (
        <>
          <PanelHead title="Save and load" lede="Save slots live in this browser. Export a file to keep one safe." onClose={close} />
          <GamePanel />
        </>
      )}
      {def && (
        <>
          <PanelHead title={def.name} lede={def.lede(game)} onClose={close} />
          <def.component key={def.id} />
        </>
      )}
    </section>
  );
}
