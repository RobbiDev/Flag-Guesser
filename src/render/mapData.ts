// loads the map geometry from /public/maps. geometry is render-only, the sim
// never needs polygons (it uses the neighbor lists in src/scenarios/1936/geo.json).

import type { MapRegion, MapState } from "./WorldMap";

export interface MapGeometry {
  regions: MapRegion[];
  states: MapState[];
}

let cached: Promise<MapGeometry> | null = null;

export function loadMapGeometry(): Promise<MapGeometry> {
  if (!cached) {
    const base = import.meta.env.BASE_URL;
    cached = Promise.all([
      fetch(`${base}maps/world1936.json`).then((r) => r.json()),
      fetch(`${base}maps/usstates.json`).then((r) => r.json()),
    ]).then(([world, states]) => ({ regions: world.regions, states: states.states }));
  }
  return cached;
}
