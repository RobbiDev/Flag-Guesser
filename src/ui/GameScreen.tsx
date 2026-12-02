// the in-game layout (handoff 4.2): the map is the screen. steel chrome around the edge, paper
// files dropped on top. the shell only places things; every number comes from a module's ui.

import { useEffect } from "react";
import { useGameStore } from "./store";
import { useGameLoop } from "./useGameLoop";
import { useHotkeys } from "./useHotkeys";
import { saveToSlot } from "./saves";
import { clockApi } from "../modules/clock";
import { MapStage } from "./shell/MapStage";
import { TopBar } from "./shell/TopBar";
import { PanelSlots } from "./shell/Panels";
import { Lens } from "./shell/Lens";
import { Dispatches } from "./shell/Dispatches";
import { FieldCard } from "./shell/FieldCard";
import { EventModal } from "./shell/Dossier";
import { NewsWire, NewsView } from "../modules/news/ui";
import { BuildMode } from "../modules/tiles/ui";
import { Alerts } from "./shell/Alerts";
import { SiegeOverlay } from "../modules/unrest/ui";
import { PeaceConference, WarMap } from "../modules/theater/ui";
import { EmbassyLayer } from "../modules/diplomacy/ui";
import { DevMenu } from "./DevMenu";
import { panels } from "./registry";

export function GameScreen() {
  useGameLoop();
  useHotkeys();
  const openPanel = useGameStore((s) => s.openPanel);
  const paused = useGameStore((s) => s.paused);
  const toast = useGameStore((s) => s.toast);
  const card = useGameStore((s) => s.card);
  const leftOpen = !!card || (!!openPanel && (openPanel === "nation" || panels.some((p) => p.id === openPanel && p.size !== "full")));

  // autosave on the first of every month
  const month = useGameStore((s) => (s.game ? clockApi.getDate(s.game).month : 0));
  useEffect(() => {
    const game = useGameStore.getState().game;
    if (game && game.meta.day > 0) {
      try {
        saveToSlot(game, "autosave");
      } catch {
        // storage full or blocked, not worth bothering the player
      }
    }
  }, [month]);

  return (
    <div className={`app ${leftOpen ? "left-open" : ""}`}>
      <MapStage />
      <TopBar />
      {/* the news wire runs in a thin strip under the bar (the panel keys are in the bar now) */}
      <div id="subbar">
        <NewsWire />
      </div>
      <Alerts />
      <PanelSlots />
      <Dispatches />
      <Lens />
      <FieldCard />
      <BuildMode />
      <WarMap />
      <PeaceConference />
      <EmbassyLayer />
      <NewsView />
      <EventModal />
      <SiegeOverlay />
      {paused && <div className="pause-frame" aria-hidden="true" />}
      {paused && <div className="pause-tag steel">PAUSED</div>}
      {toast && <div className="toast steel">{toast}</div>}
      <DevMenu />
    </div>
  );
}
