// full screen things drawn on top of the map: event cards, scenes, the
// newspaper, the city view, the dev menu. modules add theirs here.

import type { ComponentType } from "react";
import { EventOverlay } from "../modules/events/ui";
import { NewsTicker, NewspaperOverlay } from "../modules/news/ui";

export const overlays: ComponentType[] = [NewsTicker, NewspaperOverlay, EventOverlay];
