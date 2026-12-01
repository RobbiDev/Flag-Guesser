// the inspector for a province (zoomed in far enough to see province lines): its town, what
// stands on it, its spots (one building per hex), annexing it into a city next door, and quick
// ways to build or look at its state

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
    const annexed = tilesApi.homeOf(game, i) !== i;
    const place = city.name ? `${annexed ? "Part of " : ""}${city.name}, ${city.level ? tilesApi.levelNames[city.level].toLowerCase() : "a town going up"}` : "Open land";
    return { title: g.name[i], sub: `${territoryApi.getStateName(game, stateId)}. ${place}.${tilesApi.coastal(game, i) ? " On the water." : ""}`, stamp: "Province", stampTone: "black" };
  },
  meters: (game, id) => {
    const i = Number(id), slots = tilesApi.slots(game, i), used = tilesApi.used(game, i);
    const g = theaterApi.graph(game);
    const st = g ? tilesApi.stateSlots(game, territoryApi.resolve(game, g.state[i])) : { used: 0, total: 3 };
    return [
      { label: "Spots used", value: used / Math.max(1, slots), text: tilesApi.hexCount(game, i) ? `${used} of ${slots}` : "Too small" },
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
      // too small, or just next door: a city next to it can take it in
      ...tilesApi.annexers(game, i).map((into) => {
        const by = tilesApi.city(game, into).name;
        return { id: `annex${into}`, label: `Annex into ${by}`, hint: `$${tilesApi.annex.cost}M, ${tilesApi.annex.weeks} weeks. Its spots become ${by}'s, and city buildings can go up here`, order: { type: "tiles/annex", county: i, into }, orderText: `${by} annexing ${g.name[i]}` };
      }),
      { id: "state", label: `Open ${territoryApi.getStateName(game, stateId)}`, hint: "the state this province is in", ui: "state" as const, panel: stateId },
    ];
  },
};
