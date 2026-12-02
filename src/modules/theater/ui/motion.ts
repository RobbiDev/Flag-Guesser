// smooth movement for troops on the map (robby asked: no more teleporting). the sim moves a
// division a day at a time and drops it into a new county the moment a fight is won; the map instead
// remembers where it drew every division and glides it toward where the sim says it is now, fast at
// first and easing in, so marching, attacking, falling back and taking ground all read as motion.
// a stack is drawn where its divisions are drawn: when one splits off it slides out of the stack,
// when one joins it slides in. a very long jump (a landing across the sea, a fresh unit at a base on
// the far side of the screen) just appears.

import { WORLD_W, type XY } from "../../../render/geo";

const EASE = 5.5; // how fast it closes the gap (per second): ~0.4s to cover most of it
const MIN_PX_S = 55; // and never slower than this, on screen
const JUMP_PX = 1400; // farther than this on screen: no glide, it just appears
const FORGET_MS = 6000;

export interface Glided {
  at: XY; // where to draw it now (map units)
  moving: boolean; // still on its way
  dx: number; // which way it's going, on screen (for facing)
}

export class Glide {
  private pos = new Map<string, { at: XY; used: number }>();
  private lastSweep = 0;

  // where a group whose divisions are `ids` (the first is its lead) is drawn now, heading for
  // `target`. dt in ms since the last frame, k = screen pixels per map unit
  step(ids: string[], target: XY, dt: number, k: number, now: number): Glided {
    let cur: XY | undefined;
    for (const id of ids) { const p = this.pos.get(id); if (p) { cur = p.at; break; } }
    if (!cur) { this.mark(ids, target, now); return { at: target, moving: false, dx: 0 }; }
    // the copy of the target nearest where it is now (the world wraps)
    const tx = target[0] + Math.round((cur[0] - target[0]) / WORLD_W) * WORLD_W, ty = target[1];
    const ddx = tx - cur[0], ddy = ty - cur[1];
    const d = Math.hypot(ddx, ddy), px = d * k;
    if (px > JUMP_PX || px < 0.4) { this.mark(ids, [tx, ty], now); return { at: [tx, ty], moving: false, dx: 0 }; }
    const t = Math.min(1, dt / 1000);
    const ease = d * (1 - Math.exp(-EASE * t)), floor = (MIN_PX_S * t) / k;
    const go = Math.min(d, Math.max(ease, floor));
    const at: XY = [cur[0] + (ddx / d) * go, cur[1] + (ddy / d) * go];
    this.mark(ids, at, now);
    return { at, moving: px > 1.5, dx: ddx };
  }

  // where it was last drawn, if anywhere
  peek(id: string): XY | undefined {
    return this.pos.get(id)?.at;
  }

  private mark(ids: string[], at: XY, now: number) {
    for (const id of ids) this.pos.set(id, { at, used: now });
    if (now - this.lastSweep > 2000) {
      this.lastSweep = now;
      for (const [id, p] of this.pos) if (now - p.used > FORGET_MS) this.pos.delete(id);
    }
  }
}
