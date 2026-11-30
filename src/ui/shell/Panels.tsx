// the icon rail on the right and the two panel slots: government (and the nation view) on the
// left, every other overview beside the rail. one open at a time; esc closes it.

import { useGameStore } from "../store";
import { Icon, PanelHead } from "../kit";
import { panels } from "../registry";
import { NationView } from "../../modules/executive/ui";
import { GamePanel } from "../GamePanel";

export function Rail() {
  const game = useGameStore((s) => s.game)!;
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const list = panels.filter((p) => p.slot === "rail" && (p.available?.(game) ?? true));
  return (
    <nav id="rail" className="steel" aria-label="Overviews">
      {list.map((p) => {
        const badge = p.badge?.(game) ?? 0;
        return (
          <button key={p.id} data-name={p.name} aria-label={p.name} aria-pressed={openPanel === p.id} onClick={() => setOpenPanel(openPanel === p.id ? null : p.id)}>
            <Icon name={p.icon} />
            {badge > 0 && <span className="badge">{badge}</span>}
          </button>
        );
      })}
    </nav>
  );
}

export function PanelSlots() {
  const game = useGameStore((s) => s.game)!;
  const openPanel = useGameStore((s) => s.openPanel);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const def = panels.find((p) => p.id === openPanel);
  const left = openPanel === "nation" || openPanel === "game" || def?.slot === "top";
  const close = () => setOpenPanel(null);
  return (
    <>
      <section id="nation" className={`paper ${left ? "open" : ""}`} aria-label="Government">
        {openPanel === "nation" && <NationView />}
        {openPanel === "game" && (
          <>
            <PanelHead stamp="Game" title="Save and load" lede="Save slots live in this browser. Export a file to keep one safe." onClose={close} />
            <GamePanel />
          </>
        )}
        {def?.slot === "top" && (
          <>
            <PanelHead stamp="Government" title={def.name} lede={def.lede(game)} onClose={close} />
            <def.component />
          </>
        )}
      </section>
      <section id="panel" className={`paper ${def?.slot === "rail" ? "open" : ""}`} aria-label="Overview">
        {def?.slot === "rail" && (
          <>
            <PanelHead stamp="Overview" title={def.name} lede={def.lede(game)} onClose={close} />
            <def.component />
          </>
        )}
      </section>
    </>
  );
}
