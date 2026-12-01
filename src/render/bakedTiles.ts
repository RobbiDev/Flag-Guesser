// world-space layers that never change (the shallow sea along the coasts, the glow inside borders),
// painted once into square tiles at the detail the zoom needs and cached, so a frame only copies
// images. render only, never the sim.

const PX = 256;
const MAX_TILES = 360;

// paint(g, T, px) draws into a tile whose context is already in world units; T is the tile size in
// map units and px the tile's pixels per map unit, for widths that should stay a few pixels wide
export type Painter = (g: CanvasRenderingContext2D, box: [number, number, number, number], pxPerUnit: number) => void;

export class BakedTiles {
  private cache = new Map<string, HTMLCanvasElement>();
  constructor(private paint: Painter, private bounds: [number, number, number, number]) {}

  clear() {
    this.cache.clear();
  }

  private make(lv: number, ix: number, iy: number) {
    const T = 2 ** lv, cv = document.createElement("canvas");
    cv.width = cv.height = PX;
    const g = cv.getContext("2d")!;
    const s = PX / T;
    g.setTransform(s, 0, 0, s, -ix * T * s, -iy * T * s);
    this.paint(g, [ix * T, iy * T, ix * T + T, iy * T + T], s);
    this.cache.set(`${lv}:${ix}:${iy}`, cv);
    if (this.cache.size > MAX_TILES) [...this.cache.keys()].slice(0, 100).forEach((key) => this.cache.delete(key));
    return cv;
  }

  // draw what's in view into ctx (already in world transform). false = still filling in
  draw(ctx: CanvasRenderingContext2D, k: number, dpr: number, view: [number, number, number, number], budget = 2): boolean {
    const want = Math.max(1, Math.min(8, Math.round(Math.log2(PX / (k * Math.min(dpr, 1.5))))));
    const [bx0, by0, bx1, by1] = this.bounds;
    const x0 = Math.max(view[0], bx0), x1 = Math.min(view[2], bx1), y0 = Math.max(view[1], by0), y1 = Math.min(view[3], by1);
    if (x0 >= x1 || y0 >= y1) return true;
    const T = 2 ** want;
    let done = true;
    for (let iy = Math.floor(y0 / T); iy <= Math.floor(y1 / T); iy++) for (let ix = Math.floor(x0 / T); ix <= Math.floor(x1 / T); ix++) {
      let t = this.cache.get(`${want}:${ix}:${iy}`);
      if (!t && budget > 0) { budget--; t = this.make(want, ix, iy); }
      if (t) { ctx.drawImage(t, ix * T, iy * T, T + T / PX, T + T / PX); continue; }
      done = false;
      // a coarser tile as a stand-in until the sharp one is made
      for (let lv = want + 1; lv <= Math.min(8, want + 3); lv++) {
        const U = 2 ** lv, jx = Math.floor((ix * T) / U), jy = Math.floor((iy * T) / U);
        const c = this.cache.get(`${lv}:${jx}:${jy}`);
        if (!c) continue;
        const f = PX / U;
        ctx.drawImage(c, (ix * T - jx * U) * f, (iy * T - jy * U) * f, T * f, T * f, ix * T, iy * T, T + T / PX, T + T / PX);
        break;
      }
    }
    return done;
  }
}
