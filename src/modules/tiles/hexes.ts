// the hexes of every us province, on the world's one hex grid (tools/map/bake-hexmap.mjs, the
// same grid the map draws). every hex is one building spot. a province's hexes are listed nearest its
// middle first. positions are in map units (src/render/geo.ts), so the sim and the map agree on where
// every spot is.

import type { GameState, Scenario } from "../../core";
import { buildScenario } from "../../scenarios";

export type XY = [number, number];
export interface HexGrid {
  r: number; // middle to corner, map units
  spots: XY[][]; // province -> hex middles, nearest to the province's middle first
}
// the grid (pointy-top, odd rows shifted half a hex) and each province's hexes as runs along rows:
// [row, first column, how many, row, first column, how many, ...]
interface RawHexes { cols: number; rows: number; hw: number; x0: number; y0: number; provinces: number[][] }

const cache = new Map<string, HexGrid | null>();

function build(raw: RawHexes): HexGrid {
  const r = raw.hw / Math.sqrt(3), rh = 1.5 * r;
  const spots = raw.provinces.map((runs) => {
    const out: XY[] = [];
    for (let i = 0; i + 2 < runs.length; i += 3) {
      const row = runs[i], y = raw.y0 + r + row * rh;
      for (let c = runs[i + 1]; c < runs[i + 1] + runs[i + 2]; c++) out.push([raw.x0 + raw.hw * (c + 0.5 + (row & 1) * 0.5), y]);
    }
    if (!out.length) return out;
    // nearest the middle of the province first
    const mx = out.reduce((t, p) => t + p[0], 0) / out.length, my = out.reduce((t, p) => t + p[1], 0) / out.length;
    return out.map((p) => ({ p, d: (p[0] - mx) ** 2 + (p[1] - my) ** 2 })).sort((a, b) => a.d - b.d || a.p[1] - b.p[1] || a.p[0] - b.p[0]).map((q) => q.p);
  });
  return { r, spots };
}

export function gridForScenario(scenario: Scenario): HexGrid | null {
  let g = cache.get(scenario.id);
  if (g === undefined) {
    const raw = (scenario.data.tiles as { hexes?: RawHexes } | undefined)?.hexes;
    g = raw ? build(raw) : null;
    cache.set(scenario.id, g);
  }
  return g;
}

export function gridOf(game: GameState): HexGrid | null {
  const hit = cache.get(game.meta.scenarioId);
  if (hit !== undefined) return hit;
  try {
    return gridForScenario(buildScenario(game.meta.scenarioId));
  } catch {
    return null;
  }
}

// lon/lat to map units: the same miller projection as src/render/geo.ts (kept here so the sim
// doesn't reach into the renderer)
export function toMap(lon: number, lat: number): XY {
  const phi = (Math.max(-89, Math.min(89, lat)) * Math.PI) / 180;
  return [(lon * Math.PI * 320) / 180 + 1000, -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi)) * 320 + 670];
}
