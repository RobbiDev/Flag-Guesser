// the panel strip under the top bar, the drawer on the left, and full-screen panels. one panel is
// open at a time; esc closes it. the "game" panel is the pause menu.

import { useGameStore } from "../store";
import { Icon, PanelHead } from "../kit";
import { panels } from "../registry";
import { NationView } from "../../modules/executive/ui";
import { PauseMenu } from "../PauseMenu";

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
      <button className="pb-menu" data-name="Menu (Esc)" aria-label="Menu" aria-pressed={openPanel === "game"} onClick={() => setOpenPanel(openPanel === "game" ? null : "game")}>
        <Icon name="menu" />
      </button>
    </nav>
  );
}

export function PanelSlots() {
  const game = useGameStore((s) => s.game)!;
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const def = panels.find((p) => p.id === openPanel);
  const close = () => setOpenPanel(null);
  if (openPanel === "game") return <PauseMenu />;
  // the big screens: over the whole map, which blurs behind them
  if (def?.size === "full") {
    return (
      <div className="fullpanel" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
        <section className={`fp-sheet paper fp-${def.id}`} aria-label={def.name}>
          <PanelHead title={def.name} lede={def.lede(game)} onClose={close} />
          <div className="fp-body"><def.component key={def.id} /></div>
        </section>
      </div>
    );
  }
  const open = openPanel === "nation" || !!def;
  return (
    <section id="nation" className={`paper ${open ? "open" : ""} ${def ? "wide" : ""}`} aria-label="Panel">
      {openPanel === "nation" && <NationView />}
      {def && (
        <>
          <PanelHead title={def.name} lede={def.lede(game)} onClose={close} />
          <def.component key={def.id} />
        </>
      )}
    </section>
  );
}
