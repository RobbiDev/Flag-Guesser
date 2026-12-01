// how the events module plugs into the ui: the event folder, the log, and the badge

import type { GameState } from "../../../core";
import { eventsApi } from "../index";

export { EventFile, eventChoiceOrders, effectChips } from "./EventFile";
export { EventLogPanel } from "./EventLog";
export const eventsBadge = (game: GameState) => eventsApi.getPending(game).length;
export { SceneSvg, sceneKindFor, type SceneKind } from "./Scene";
export { eventAlerts } from "./alerts";
