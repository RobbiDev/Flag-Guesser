// the alert tiles under the panel strip, hoi style (art pack 1's riveted tiles): each one is something that needs you (an idle
// research slot, a bill on your desk, low approval, an enemy ready to give in). hover says what,
// a click opens the place to fix it. the modules supply them (alerts in the registry).

import { useGameStore } from "../store";
import { ArtTile, ICON_ART } from "../art";
import { alerts } from "../registry";

export function Alerts() {
  const game = useGameStore((s) => s.game)!;
  const live = alerts.filter((a) => { try { return a.when(game); } catch { return false; } });
  if (!live.length) return null;
  const open = (a: (typeof alerts)[number]) => {
    const store = useGameStore.getState();
    const file = a.file?.(game);
    if (file) store.openFile(file);
    else if (a.panel) store.setOpenPanel(a.panel);
  };
  return (
    <nav id="alerts" aria-label="Needs your attention">
      {live.map((a) => (
        <button key={a.id} className={`alert ${a.tone}`} onClick={() => open(a)} aria-label={a.title(game)}>
          <ArtTile icon={a.art ?? ICON_ART[a.icon] ?? "events"} tone={a.tone === "bad" ? "problem" : "chance"} />
          <span className="al-tip"><b>{a.title(game)}</b>{a.text(game)}</span>
        </button>
      ))}
    </nav>
  );
}
