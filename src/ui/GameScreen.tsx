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
import { PanelBar, PanelSlots } from "./shell/Panels";
import { Lens } from "./shell/Lens";
import { Dispatches } from "./shell/Dispatches";
import { FieldCard } from "./shell/FieldCard";
import { Dossier, EventModal, useAutoOpenEvents } from "./shell/Dossier";
import { NewsWire, NewsView } from "../modules/news/ui";
import { CityEditor, useInCity } from "../modules/cities/ui";
import { SiegeOverlay } from "../modules/unrest/ui";
import { WarMap } from "../modules/theater/ui";
import { DevMenu } from "./DevMenu";
import { panels } from "./registry";

export function GameScreen() {
  useGameLoop();
  useHotkeys();
  useAutoOpenEvents();
  const openPanel = useGameStore((s) => s.openPanel);
  const paused = useGameStore((s) => s.paused);
  const toast = useGameStore((s) => s.toast);
  const inCity = useInCity();
  const leftOpen = !!openPanel && (openPanel === "nation" || openPanel === "game" || panels.some((p) => p.id === openPanel));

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
    <div className={`app ${leftOpen ? "left-open" : ""} ${inCity ? "in-city" : ""}`}>
      <MapStage />
      <TopBar />
      <div id="subbar">
        <PanelBar />
        <NewsWire />
      </div>
      <PanelSlots />
      <Dispatches />
      <Lens />
      <FieldCard />
      <Dossier />
      <CityEditor />
      <WarMap />
      <NewsView />
      <EventModal />
      <SiegeOverlay />
      {paused && <div className="pause-tag steel">PAUSED</div>}
      {toast && <div className="toast steel">{toast}</div>}
      <DevMenu />
    </div>
  );
}
