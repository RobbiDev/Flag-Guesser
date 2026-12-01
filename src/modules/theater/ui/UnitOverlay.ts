// the troops on the map, animated (robby's art pack 6). they live on a canvas of their own above the
// map, so they animate (about 12 frames a second) without the map repainting, and they stay the same
// size on screen at every zoom. each stack stands on a hex of its county; a marching one hops hex by
// hex toward the next county. far out (the Map View and State Level) the map's counters show instead.
//
// the state machine, per stack:
//   idle    by default, on a running clock with an offset per stack so they're not in step
//   move    while any of its divisions is marching; faces the way it's going
//   attack  while it's in a battle; faces the enemy
//   die     when a division is gone for good: plays once where it last stood, holds the last frame and
//           fades out over 0.7s (on the real clock, so a pause doesn't leave it hanging)
// while the game is paused move and attack hold their frame (idle keeps going). game speed doesn't
// speed the clips up.

import { drawUnitAnim, preloadUnit, clipDone, CLIPS, type Clip } from "../../../render/units/unitAnim";
import { drawUnit, stillSprite, type Era } from "../../../render/units/unitArt";
import type { ProvinceMap } from "../../../render/ProvinceMap";
import type { XY } from "../../../render/geo";

export interface UnitMark {
  key: string; // the stack: province and owner
  unit: string; // the art pack's unit id
  color: string; // the owner's color
  at: XY; // where it stands, map units (a hex middle)
  toward: XY | null; // what it faces (the next county, or the enemy)
  clip: "idle" | "move" | "attack";
  count: number;
  strength: number; // 0 to 1
  org: number; // 0 to 1
  selected: boolean;
  divisions: string[];
  stance?: "hold" | "fortify" | "advance"; // ours on a front: a small mark by the bars
}

// how big a unit is on screen, in css pixels, at every zoom
export const UNIT_PX = 72;
const FRAME_MS = 83; // about 12 frames a second: the clips run at 8 to 10
const FADE_MS = 700;

// on or off (the pause menu's settings). off draws the still sprites like before
export function unitAnimEnabled(): boolean {
  try { return localStorage.getItem("mandate.unitAnim") !== "off"; } catch { return true; }
}
export function setUnitAnimEnabled(on: boolean) {
  try { localStorage.setItem("mandate.unitAnim", on ? "on" : "off"); } catch { /* not important */ }
}

interface Anim { clip: Clip; startedAt: number; faceLeft: boolean }
interface Dying { unit: string; color: string; at: XY; faceLeft: boolean; startedAt: number }

const hashOf = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return Math.abs(h); };

export class UnitOverlay {
  private canvas = document.createElement("canvas");
  private ctx = this.canvas.getContext("2d")!;
  private anims = new Map<string, Anim>();
  private last = new Map<string, { mark: UnitMark; faceLeft: boolean }>(); // by division id, for deaths
  private dying: Dying[] = [];
  private frame = 0;
  private drawnAt = 0;
  private clock = 0; // runs only while the game does (move and attack use it)
  private clockAt = performance.now();
  private live = true;
  private seeded = false;
  // what the overlay shows: the marks, whether they're on (far out they're off), the era, paused, and
  // every division still alive (so a missing one is a death, not a move)
  constructor(private map: ProvinceMap, private source: () => { marks: UnitMark[]; on: boolean; era: Era; paused: boolean; alive: Set<string> }) {
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText = "position:fixed;pointer-events:none;z-index:1";
    map.canvas.after(this.canvas);
    const loop = (now: number) => {
      if (!this.live) return;
      if (!document.hidden && now - this.drawnAt >= FRAME_MS) this.draw(now);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  destroy() {
    this.live = false;
    cancelAnimationFrame(this.frame);
    this.canvas.remove();
  }

  // the stack under a screen point (css pixels), or null
  markAt(x: number, y: number): UnitMark | null {
    const { marks, on } = this.source();
    if (!on) return null;
    let best: UnitMark | null = null, bd = Infinity;
    for (const m of marks) {
      const [sx, sy] = this.map.nearestScreen(m.at);
      const dx = x - sx, dy = y - (sy - UNIT_PX * 0.3);
      if (Math.abs(dx) > UNIT_PX * 0.42 || Math.abs(dy) > UNIT_PX * 0.5) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  // draw now (the map calls this after it draws, so the troops never lag the camera)
  draw(now = performance.now()) {
    this.drawnAt = now;
    const { marks, on, era, paused, alive } = this.source();
    if (!paused) this.clock += now - this.clockAt;
    this.clockAt = now;
    // size and place the canvas over the map
    const box = this.map.canvas.getBoundingClientRect(), dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(box.width * dpr)), H = Math.max(1, Math.round(box.height * dpr));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; Object.assign(this.canvas.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` }); }
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    // deaths: a division seen before that's no longer anywhere
    if (this.seeded) for (const [id, seen] of this.last) if (!alive.has(id)) this.dying.push({ unit: seen.mark.unit, color: seen.mark.color, at: seen.mark.at, faceLeft: seen.faceLeft, startedAt: now });
    this.last.clear();
    this.seeded = true;
    if (!on) { this.dying = []; return; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const anim = unitAnimEnabled();
    // back to front
    const list = marks.map((m) => ({ m, s: this.map.nearestScreen(m.at) })).sort((a, b) => a.s[1] - b.s[1]);
    for (const { m, s } of list) {
      const st = this.stateOf(m, s);
      for (const id of m.divisions) this.last.set(id, { mark: m, faceLeft: st.faceLeft });
      if (s[0] < -UNIT_PX || s[1] < -UNIT_PX || s[0] > box.width + UNIT_PX || s[1] > box.height + UNIT_PX * 1.5) continue;
      if (m.selected) {
        g.beginPath(); g.ellipse(s[0], s[1], UNIT_PX * 0.42, UNIT_PX * 0.16, 0, 0, Math.PI * 2);
        g.fillStyle = "rgba(255,213,106,.25)"; g.fill(); g.strokeStyle = "#ffd56a"; g.lineWidth = 2; g.stroke();
      }
      // idle runs on the real clock, offset per stack; move and attack on the game's (they hold when paused)
      const t = st.clip === "idle" ? now + (hashOf(m.key) % 997) : this.clock - st.startedAt;
      this.unit(g, m.unit, era, m.color, st.clip, t, s[0], s[1], st.faceLeft, anim);
      this.badge(g, m, s[0], s[1]);
    }
    // the dead: the die clip once, then a fade
    this.dying = this.dying.filter((d) => {
      const t = now - d.startedAt, done = clipDone("die", t);
      const fade = done ? 1 - (t - (CLIPS.die.frames / CLIPS.die.fps) * 1000) / FADE_MS : 1;
      if (fade <= 0) return false;
      const [x, y] = this.map.nearestScreen(d.at);
      g.globalAlpha = Math.max(0, fade);
      this.unit(g, d.unit, era, d.color, "die", t, x, y, d.faceLeft, true);
      g.globalAlpha = 1;
      return true;
    });
  }

  // the clip a stack plays and where it faces; a new clip starts from its first frame
  private stateOf(m: UnitMark, s: XY): Anim {
    let a = this.anims.get(m.key);
    let faceLeft = a?.faceLeft ?? true;
    if (m.toward) { const [tx] = this.map.nearestScreen(m.toward); if (Math.abs(tx - s[0]) > 2) faceLeft = tx < s[0]; }
    if (!a || a.clip !== m.clip) { a = { clip: m.clip, startedAt: this.clock, faceLeft }; this.anims.set(m.key, a); }
    a.faceLeft = faceLeft;
    return a;
  }

  private unit(g: CanvasRenderingContext2D, id: string, era: Era, color: string, clip: Clip, t: number, x: number, y: number, faceLeft: boolean, anim: boolean) {
    if (anim && drawUnitAnim(g, id, era, color, clip, t, x, y, UNIT_PX, faceLeft)) return;
    if (anim) preloadUnit(id, era);
    // still sprite (animations off, or the sheet still loading)
    const s = stillSprite(id, color, era);
    if (!s) return;
    if (faceLeft) drawUnit(g, s, x, y, UNIT_PX);
    else { g.save(); g.translate(x, 0); g.scale(-1, 1); drawUnit(g, s, 0, y, UNIT_PX); g.restore(); }
  }

  // hold: a shield, fortify: a wall, advance: a chevron
  private stanceMark(g: CanvasRenderingContext2D, stance: NonNullable<UnitMark["stance"]>, x: number, y: number) {
    g.save();
    g.fillStyle = "rgba(8,10,14,.85)";
    g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#ffd56a"; g.fillStyle = "#ffd56a"; g.lineWidth = 1.6; g.lineJoin = "round";
    g.beginPath();
    if (stance === "advance") { g.moveTo(x - 3, y - 3.5); g.lineTo(x + 1.5, y); g.lineTo(x - 3, y + 3.5); g.moveTo(x, y - 3.5); g.lineTo(x + 4.5, y); g.lineTo(x, y + 3.5); g.stroke(); }
    else if (stance === "fortify") { g.rect(x - 4, y - 1, 8, 4); g.rect(x - 4, y - 4, 2.2, 3); g.rect(x - 1.1, y - 4, 2.2, 3); g.rect(x + 1.8, y - 4, 2.2, 3); g.fill(); }
    else { g.moveTo(x - 3.5, y - 3.5); g.lineTo(x + 3.5, y - 3.5); g.lineTo(x + 3.5, y); g.quadraticCurveTo(x + 3.5, y + 3, x, y + 4.5); g.quadraticCurveTo(x - 3.5, y + 3, x - 3.5, y); g.closePath(); g.stroke(); }
    g.restore();
  }

  // how many divisions, and their strength (green to red) and organization (brass), under the feet
  private badge(g: CanvasRenderingContext2D, m: UnitMark, x: number, y: number) {
    const w = 34, by = y + 8;
    g.fillStyle = "rgba(8,10,14,.82)";
    g.fillRect(x - w / 2, by, w, 7);
    g.fillStyle = m.strength > 0.66 ? "#7fbf6a" : m.strength > 0.33 ? "#d8b44a" : "#d0604a";
    g.fillRect(x - w / 2 + 1, by + 1, (w - 2) * m.strength, 2.5);
    g.fillStyle = "#d6ad55";
    g.fillRect(x - w / 2 + 1, by + 3.5, (w - 2) * m.org, 2.5);
    if (m.stance) this.stanceMark(g, m.stance, x - w / 2 - 8, by + 3.5);
    if (m.count > 1) {
      g.font = '700 11px Inter, sans-serif';
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = m.color; g.beginPath(); g.arc(x + w / 2 + 6, by + 3.5, 7, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(10,12,16,.9)"; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = "#fff"; g.fillText(String(m.count), x + w / 2 + 6, by + 4);
    }
  }
}
