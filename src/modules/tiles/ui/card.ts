// the inspector for a province (zoomed in far enough to see province lines): its town, what
// stands on it, its slots, and quick ways to build or look at its state

import type { CardSource } from "../../../ui/contrib";
import { theaterApi } from "../../theater";
import { territoryApi } from "../../territory";
import { tilesApi } from "../index";

export const provinceCard: CardSource = {
  kind: "county",
  header: (game, id) => {
    const g = theaterApi.graph(game), i = Number(id);
    if (!g || !(i >= 0 && i < g.counties)) return null;
    const stateId = territoryApi.resolve(game, g.state[i]);
    const city = tilesApi.city(game, i);
    const place = city.name ? `${city.name}, ${city.level ? tilesApi.levelNames[city.level].toLowerCase() : "a town going up"}` : "Open land";
    return { title: g.name[i], sub: `${territoryApi.getStateName(game, stateId)}. ${place}.${tilesApi.coastal(game, i) ? " On the water." : ""}`, stamp: "Province", stampTone: "black" };
  },
  meters: (game, id) => {
    const i = Number(id), slots = tilesApi.slots(game, i), used = tilesApi.used(game, i);
    const g = theaterApi.graph(game);
    const st = g ? tilesApi.stateSlots(game, territoryApi.resolve(game, g.state[i])) : { used: 0, total: 3 };
    return [
      { label: "Slots used", value: used / Math.max(1, slots), text: `${used} of ${slots}` },
      { label: "State slots", value: st.used / Math.max(1, st.total), text: `${st.used} of ${st.total}` },
    ];
  },
  actions: (game, id) => {
    const g = theaterApi.graph(game), i = Number(id);
    if (!g) return [];
    const stateId = territoryApi.resolve(game, g.state[i]);
    const tile = tilesApi.getTile(game, i);
    const built = (tile?.items ?? []).map((b) => (b.baseId ? tilesApi.baseName(game, b.baseId) || tilesApi.builds[b.kind].name : tilesApi.builds[b.kind].name));
    return [
      { id: "build", label: built.length ? `Build here (${built.length} built)` : "Build here", hint: built.join(", ") || "Nothing built yet", ui: "enter_city" },
      ...(tilesApi.canFound(game, i) ? [{ id: "found", label: "Found a town", hint: `$${tilesApi.foundTown.cost}M, ready in ${tilesApi.foundTown.weeks} weeks. Homes, factories and services can go up once it stands`, order: { type: "tiles/found", county: i }, orderText: `New town going up in ${g.name[i]}` }] : []),
      { id: "state", label: `Open ${territoryApi.getStateName(game, stateId)}`, hint: "the state this province is in", ui: "state" as const, panel: stateId },
    ];
  },
};
