// full screen things drawn on top of the map: event cards, scenes, the
// newspaper, the city view, the dev menu. modules add theirs here.

import type { ComponentType } from "react";
import { EventOverlay } from "../modules/events/ui";
import { NewsTicker, NewspaperOverlay } from "../modules/news/ui";
import { CityViewOverlay } from "../modules/cities/ui";
import { Advisor } from "./Advisor";
import { SiegeOverlay } from "../modules/unrest/ui";
import { DevMenu } from "./DevMenu";

export const overlays: ComponentType[] = [NewsTicker, Advisor, CityViewOverlay, SiegeOverlay, NewspaperOverlay, EventOverlay, DevMenu];
