// where things go inside a county, on the map. the city takes its real spot, town blocks and houses
// sprawl around it on land, and buildings sit on a hex grid of spots inside the county's real shape,
// just outside the built-up area. never on water, never in the next county. render only.

import { project, unproject, type XY } from "../../../render/geo";
import type { County } from "../../../render/ProvinceMap";
import { RND } from "./art";
import type { Building } from "../index";

// made on first use, so importing this file works without a browser (tests read the registry)
let probeCtx: CanvasRenderingContext2D | null = null;
const probe = () => (probeCtx ??= document.createElement("canvas").getContext("2d")!);
const inside = (c: County, x: number, y: number) => probe().isPointInPath(c.path, x, y);

export interface Placed {
  x: number;
  y: number;
  size: number; // in map units
  key?: string; // sprawl sprite
  center?: boolean; // the city itself
  item?: Building;
}
interface Layout { sig: string; items: Placed[]; home: XY }

const radius = new Map<number, number>();
const layouts = new Map<number, Layout>();
const centers = new Map<number, XY>();

export function centerOf(c: County): XY {
  let p = centers.get(c.index);
  if (!p) { p = project([c.lon, c.lat]); centers.set(c.index, p); }
  return p;
}

// a rough "how big is this county": the average distance from the middle to the edge
function countyRadius(c: County): number {
  let r = radius.get(c.index);
  if (r !== undefined) return r;
  const [x, y] = centerOf(c);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    let d = 0.03;
    while (d < 5 && inside(c, x + Math.cos(a) * d, y + Math.sin(a) * d)) d += 0.03;
    sum += d;
  }
  r = sum / 12;
  radius.set(c.index, r);
  return r;
}

function neighborsOf(all: County[], c: County, span: number) {
  return all.filter((q) => Math.abs(q.lon - c.lon) < span && Math.abs(q.lat - c.lat) < span);
}

// lay out one county. cached until its city level or building count changes
export function layoutFor(all: County[], c: County, level: number, items: Building[], cityAt: XY | null, water: (id: string) => boolean): Layout {
  const sig = `${level}:${items.map((b) => b.id).join(",")}`;
  const cached = layouts.get(c.index);
  if (cached && cached.sig === sig) {
    // same spots, fresh building state (weeks left)
    let n = 0;
    for (const it of cached.items) if (it.item) it.item = items[n++];
    return cached;
  }
  const rad = countyRadius(c);
  const home = cityAt && inside(c, cityAt[0], cityAt[1]) ? cityAt : centerOf(c);
  const [hx, hy] = home;
  const bW = Math.max(0.12, Math.min(0.55, rad * 0.45));
  const cW = [0, 0.5, 0.6, 0.72, 0.85, 1.0][level] ?? 0;
  const sprawl = level ? cW * (1.1 + level * 0.22) : 0;
  const gap = bW * 2.3;
  const near = neighborsOf(all, c, 2.5);
  const onLand = (x: number, y: number) => near.some((q) => inside(q, x, y));
  const out: Placed[] = [];
  if (level) {
    out.push({ center: true, x: hx, y: hy, size: cW });
    // the city spreads out: town blocks close in, houses further out, only on land
    const rnd = RND(Math.round(hx * 100) + level), nb = [0, 0, 2, 4, 6, 7][level], nh = [0, 3, 4, 6, 8, 10][level];
    const ring = (n: number, r: number, key: (i: number) => string, size: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.5, rr = r * (0.9 + rnd() * 0.25);
        const x = hx + Math.cos(a) * rr, y = hy + Math.sin(a) * rr * 0.7;
        if (onLand(x, y)) out.push({ key: key(i), x, y, size });
      }
    };
    ring(nb, cW * 1.05, (i) => `blocks${level}${i % 3}`, cW * 0.62);
    ring(nh, cW * (nb ? 1.75 : 1.15), (i) => `houses${(i + level) % 4}`, cW * 0.55);
  }
  // spots on a hex grid inside the county, nearest to the middle first
  const spots: Array<{ x: number; y: number; d: number }> = [];
  for (let q = -14; q <= 14; q++) for (let r = -14; r <= 14; r++) {
    const x = hx + gap * (q + r / 2), y = hy + gap * 0.62 * r, d = Math.hypot(x - hx, (y - hy) * 1.4);
    if (d > Math.max(rad * 2.5, sprawl + gap * 3)) continue;
    if (level && d < sprawl + bW * 0.4) continue; // districts sit just outside the built-up area
    if (!inside(c, x, y)) continue;
    const roomy = inside(c, x - bW * 0.8, y) && inside(c, x + bW * 0.8, y) && inside(c, x, y + bW * 0.45);
    spots.push({ x, y, d: d + (roomy ? 0 : 50) });
  }
  spots.sort((p, q) => p.d - q.d);
  const taken = new Set<(typeof spots)[number]>();
  const shore = spots.filter((p) => !onLand(p.x + gap * 0.9, p.y) || !onLand(p.x - gap * 0.9, p.y) || !onLand(p.x, p.y + gap * 0.6) || !onLand(p.x, p.y - gap * 0.6));
  let si = 0;
  items.forEach((item, i) => {
    let spot: { x: number; y: number } | undefined;
    if (water(item.kind) && level) {
      // a harbor goes on the city's own waterfront first
      for (let r = sprawl * 0.8; r < sprawl + bW * 3 && !spot; r += bW * 0.4) for (let a = 0; a < 6.28 && !spot; a += 0.26) {
        const x = hx + Math.cos(a) * r, y = hy + Math.sin(a) * r * 0.7;
        if (onLand(x, y) && !onLand(x + Math.cos(a) * bW * 1.4, y + Math.sin(a) * bW)) spot = { x, y };
      }
    }
    if (!spot && water(item.kind)) { const s = shore.find((p) => !taken.has(p)); if (s) { taken.add(s); spot = s; } }
    if (!spot) {
      while (spots[si] && taken.has(spots[si])) si++;
      if (spots[si]) { taken.add(spots[si]); spot = spots[si]; }
    }
    if (spot) { out.push({ item, x: spot.x, y: spot.y, size: bW * 1.2 }); return; }
    // out of room: just outside the city, a bit smaller
    const a = i * 2.4;
    out.push({ item, x: hx + Math.cos(a) * (sprawl + bW), y: hy + Math.sin(a) * (sprawl + bW) * 0.7, size: bW * 0.9 });
  });
  const lay = { sig, items: out, home };
  layouts.set(c.index, lay);
  return lay;
}

// does a straight road between two points stay on land? checked once per pair and remembered
const landLine = new Map<string, boolean>();
export function overLand(all: County[], a: XY, b: XY): boolean {
  const key = `${a.join()}:${b.join()}`;
  const known = landLine.get(key);
  if (known !== undefined) return known;
  let ok = true;
  for (let i = 1; i < 20 && ok; i++) {
    const x = a[0] + (b[0] - a[0]) * (i / 20), y = a[1] + (b[1] - a[1]) * (i / 20), [lon, lat] = unproject([x, y]);
    ok = all.some((q) => Math.abs(q.lon - lon) < 1.2 && Math.abs(q.lat - lat) < 1.2 && inside(q, x, y));
  }
  landLine.set(key, ok);
  return ok;
}
