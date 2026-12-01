// painted terrain under the map, like hoi4: real looking land with mountains, deserts, forests and hill
// shading. tiles are made at the detail the zoom needs by a few web workers (the math is in
// terrainCore.ts), cut to the coastlines here and cached. the political colors then go on top
// see-through, so you see the land under them. render only, never the sim.

import { LAND_BOUNDS, terrainPixels } from "./terrainCore";

const PX = 192; // pixels per tile
const MAX_TILES = 420;
type Box = [number, number, number, number];

// how see-through the political colors are: solid zoomed out like hoi4, the land shows as you zoom in
export function politicalAlpha(k: number) {
  return k < 2.6 ? 0.78 : k > 9 ? 0.16 : 0.78 - ((k - 2.6) / 6.4) * 0.62;
}

interface Job { key: string; lv: number; ix: number; iy: number }

// the workers are shared by every terrain (a new one is made when the coastlines change)
const pool: { workers: Worker[]; idle: Worker[]; ok: boolean } = { workers: [], idle: [], ok: typeof Worker !== "undefined" };
function workers(): Worker[] {
  if (!pool.ok || pool.workers.length) return pool.idle;
  const count = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  try {
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL("./terrain.worker.ts", import.meta.url), { type: "module" });
      pool.workers.push(w);
      pool.idle.push(w);
    }
  } catch {
    pool.ok = false;
  }
  return pool.idle;
}

export class Terrain {
  private cache = new Map<string, HTMLCanvasElement>();
  private pending = new Set<string>();
  private queue: Job[] = [];
  private nextId = 1;
  private jobs = new Map<number, Job>();
  private dead = false;
  constructor(private mask: Path2D, private onReady: () => void) {}

  // stop using the workers' answers (the map made a new terrain)
  dispose() {
    this.dead = true;
    this.queue = [];
  }

  private finish(job: Job, px: Uint8ClampedArray<ArrayBuffer>) {
    this.pending.delete(job.key);
    if (this.dead) return;
    const cv = document.createElement("canvas");
    cv.width = cv.height = PX;
    const g = cv.getContext("2d")!;
    g.putImageData(new ImageData(px, PX, PX), 0, 0);
    // cut the land to the real coastlines (counties, not the us outline, so the great lakes stay water)
    const T = 2 ** job.lv, s = PX / T;
    g.globalCompositeOperation = "destination-in";
    g.setTransform(s, 0, 0, s, -job.ix * T * s, -job.iy * T * s);
    g.fillStyle = "#000";
    g.fill(this.mask);
    this.cache.set(job.key, cv);
    if (this.cache.size > MAX_TILES) [...this.cache.keys()].slice(0, 120).forEach((key) => this.cache.delete(key));
    this.onReady();
  }

  private pump() {
    const idle = workers();
    if (!pool.ok) {
      // no workers (an old browser): one tile a frame on the main thread
      const job = this.queue.shift();
      if (job) { this.pending.add(job.key); this.finish(job, terrainPixels(job.lv, job.ix, job.iy, PX)); }
      return;
    }
    while (idle.length && this.queue.length) {
      const job = this.queue.shift()!, w = idle.pop()!, id = this.nextId++;
      this.pending.add(job.key);
      this.jobs.set(id, job);
      w.onmessage = (e: MessageEvent<{ id: number; px: Uint8ClampedArray<ArrayBuffer> }>) => {
        idle.push(w);
        const done = this.jobs.get(e.data.id);
        this.jobs.delete(e.data.id);
        if (done) this.finish(done, e.data.px);
        this.pump();
      };
      w.postMessage({ id, lv: job.lv, ix: job.ix, iy: job.iy, n: PX });
    }
  }

  // draws the tiles in view into ctx (already in world transform), asking the workers for what's
  // missing. false = more tiles still to come
  draw(ctx: CanvasRenderingContext2D, k: number, dpr: number, view: Box): boolean {
    const want = Math.max(1, Math.min(7, Math.round(Math.log2(PX / (k * Math.min(dpr, 1.5))))));
    const B = LAND_BOUNDS;
    const x0 = Math.max(view[0], B.x0), x1 = Math.min(view[2], B.x1), y0 = Math.max(view[1], B.y0), y1 = Math.min(view[3], B.y1);
    if (x0 >= x1 || y0 >= y1) return true;
    const T = 2 ** want, top = Math.min(7, want + 3);
    const coarse: Job[] = [], sharp: Array<Job & { d: number }> = [];
    const ask = (list: Job[], lv: number, ix: number, iy: number) => {
      const key = `${lv}:${ix}:${iy}`;
      if (!this.cache.has(key) && !this.pending.has(key) && !list.some((j) => j.key === key)) list.push({ key, lv, ix, iy });
    };
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let done = true;
    for (let iy = Math.floor(y0 / T); iy <= Math.floor(y1 / T); iy++) for (let ix = Math.floor(x0 / T); ix <= Math.floor(x1 / T); ix++) {
      const t = this.cache.get(`${want}:${ix}:${iy}`);
      if (t) { ctx.drawImage(t, ix * T, iy * T, T + T / PX, T + T / PX); continue; }
      done = false;
      if (!this.pending.has(`${want}:${ix}:${iy}`)) sharp.push({ key: `${want}:${ix}:${iy}`, lv: want, ix, iy, d: Math.hypot((ix + 0.5) * T - cx, (iy + 0.5) * T - cy) });
      // a coarser tile as a stand-in until the sharp one comes back
      let shown = false;
      for (let lv = want + 1; lv <= top && !shown; lv++) {
        const U = 2 ** lv, jx = Math.floor((ix * T) / U), jy = Math.floor((iy * T) / U);
        const c = this.cache.get(`${lv}:${jx}:${jy}`);
        if (!c) { if (lv === top) ask(coarse, lv, jx, jy); continue; }
        const f = PX / U;
        ctx.drawImage(c, (ix * T - jx * U) * f, (iy * T - jy * U) * f, T * f, T * f, ix * T, iy * T, T + T / PX, T + T / PX);
        shown = true;
      }
    }
    // coarse stand-ins first, then the sharp tiles from the middle of the screen out
    sharp.sort((a, b) => a.d - b.d);
    this.queue = [...coarse, ...sharp];
    this.pump();
    return done;
  }
}
