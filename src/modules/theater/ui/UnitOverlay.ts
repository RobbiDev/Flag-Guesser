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
// every figure glides (motion.ts): from where it was drawn toward where the sim has it, so marching,
// taking ground and falling back are motion, not jumps; a figure still gliding plays "move". while
// anything moves or fights the overlay draws every frame, otherwise about 12 a second.
// battles (robby asked, 10x better): attackers push up toward the county they hit; both sides fire
// (muzzle flashes and tracers), shells arc over and burst on the defenders with smoke and dust.
// while the game is paused move and attack hold their frame (idle keeps going). game speed doesn't
// speed the clips up.

import { drawUnitAnim, preloadUnit, clipDone, CLIPS, type Clip } from "../../../render/units/unitAnim";
import { drawUnit, stillSprite, type Era } from "../../../render/units/unitArt";
import type { ProvinceMap } from "../../../render/ProvinceMap";
import type { XY } from "../../../render/geo";
import { Glide } from "./motion";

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
  divisions: string[]; // the first is the lead: the figure keeps its identity by it
  strike?: { to: XY; ours: boolean }; // attacking: where its fire lands
  stance?: "hold" | "fortify" | "advance"; // ours on a front: a small mark by the bars
}

// how big a unit is on screen, in css pixels, at every zoom
export const UNIT_PX = 72;
const FRAME_MS = 83; // about 12 frames a second: the clips run at 8 to 10
const FADE_MS = 700;
const LINGER_MS = 1500; // a battle's fire goes on this long after the fight (some are over in a day)

// on or off (the pause menu's settings). off draws the still sprites like before
export function unitAnimEnabled(): boolean {
  try { return localStorage.getItem("mandate.unitAnim") !== "off"; } catch { return true; }
}
export function setUnitAnimEnabled(on: boolean) {
  try { localStorage.setItem("mandate.unitAnim", on ? "on" : "off"); } catch { /* not important */ }
}

interface Anim { clip: Clip; startedAt: number; faceLeft: boolean }
// a bit of battle: in map units where it's anchored, screen pixels for the rest
interface Fx { kind: "flash" | "tracer" | "shell" | "boom" | "smoke" | "dust" | "scorch"; a: XY; b: XY; ox: number; oy: number; t0: number; life: number; seed: number; ours: boolean }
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
  private glide = new Glide();
  private drawn = new Map<string, XY>(); // where each figure was last drawn on screen, for clicks
  private fx: Fx[] = [];
  private nextShot = new Map<string, number>();
  private nextShell = new Map<string, number>();
  private recent = new Map<string, { strike: NonNullable<UnitMark["strike"]>; until: number }>();
  private busy = false; // something gliding or fighting: draw every frame
  // what the overlay shows: the marks, whether they're on (far out they're off), the era, paused, and
  // every division still alive (so a missing one is a death, not a move)
  constructor(private map: ProvinceMap, private source: () => { marks: UnitMark[]; on: boolean; era: Era; paused: boolean; alive: Set<string> }) {
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText = "position:fixed;pointer-events:none;z-index:1";
    map.canvas.after(this.canvas);
    const loop = (now: number) => {
      if (!this.live) return;
      if (!document.hidden && (this.busy || now - this.drawnAt >= FRAME_MS)) this.draw(now);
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
      const [sx, sy] = this.drawn.get(m.key) ?? this.map.nearestScreen(m.at);
      const dx = x - sx, dy = y - (sy - UNIT_PX * 0.3);
      if (Math.abs(dx) > UNIT_PX * 0.42 || Math.abs(dy) > UNIT_PX * 0.5) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  // draw now (the map calls this after it draws, so the troops never lag the camera)
  draw(now = performance.now()) {
    const dt = Math.min(100, now - this.drawnAt);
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
    if (!on) { this.dying = []; this.fx = []; this.busy = false; return; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const anim = unitAnimEnabled(), k = this.map.cam.k;
    let busy = false;
    // every figure where it's drawn now (gliding toward where the sim has it), back to front
    const list = marks.map((m) => {
      const gl = this.glide.step(m.divisions, m.at, dt, k, now);
      busy ||= gl.moving || m.clip !== "idle";
      return { m, at: gl.at, moving: gl.moving, s: this.map.nearestScreen(gl.at) };
    }).sort((a, b) => a.s[1] - b.s[1]);
    this.drawn.clear();
    for (const { m, s } of list) this.drawn.set(m.key, s);
    // the battle: new shots and shells while the clock runs
    // a fight can be over in a game day: its fire carries on a moment longer, so every battle reads
    // (shots leave from where the figure is drawn, mid-glide or not)
    if (!paused) for (const { m, s, at } of list) {
      if (m.clip === "attack") {
        if (m.strike) this.recent.set(m.key, { strike: m.strike, until: now + LINGER_MS });
        this.fire({ ...m, at }, s, now);
      } else {
        const r = this.recent.get(m.key);
        if (r && r.until > now) this.fire({ ...m, at, strike: r.strike }, s, now);
      }
    }
    for (const [key, r] of this.recent) if (r.until < now) this.recent.delete(key);
    this.fx = this.fx.filter((f) => now - f.t0 < f.life);
    busy ||= this.fx.some((f) => f.kind !== "scorch") || this.recent.size > 0;
    // smoke and bursts lie on the ground, under the troops
    for (const f of this.fx) if (f.kind === "scorch") this.drawFx(g, f, now);
    for (const f of this.fx) if (f.kind === "smoke" || f.kind === "boom" || f.kind === "dust") this.drawFx(g, f, now);
    for (const { m, s, at, moving } of list) {
      // gliding: it walks there, facing the way it goes
      const clip: UnitMark["clip"] = m.clip === "idle" && moving ? "move" : m.clip;
      const st = this.stateOf(m, s, clip, moving && m.clip === "idle" ? m.at : m.toward);
      for (const id of m.divisions) this.last.set(id, { mark: { ...m, at }, faceLeft: st.faceLeft });
      if (s[0] < -UNIT_PX || s[1] < -UNIT_PX || s[0] > box.width + UNIT_PX || s[1] > box.height + UNIT_PX * 1.5) continue;
      if (m.selected) {
        g.beginPath(); g.ellipse(s[0], s[1], UNIT_PX * 0.42, UNIT_PX * 0.16, 0, 0, Math.PI * 2);
        g.fillStyle = "rgba(255,213,106,.25)"; g.fill(); g.strokeStyle = "#ffd56a"; g.lineWidth = 2; g.stroke();
      }
      // idle runs on the real clock, offset per stack; move and attack on the game's (they hold when
      // paused), except a glide, which walks on the real clock so it never slides frozen
      const t = st.clip === "idle" ? now + (hashOf(m.key) % 997) : moving && m.clip === "idle" ? now - st.startedAt : this.clock - st.startedAt;
      this.unit(g, m.unit, era, m.color, st.clip, t, s[0], s[1], st.faceLeft, anim);
      this.badge(g, m, s[0], s[1]);
    }
    // gunfire and shells over everything
    for (const f of this.fx) if (f.kind === "flash" || f.kind === "tracer" || f.kind === "shell") this.drawFx(g, f, now);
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
    this.busy = busy || this.dying.length > 0;
  }

  // a fighting figure fires: muzzle flashes and tracers every fraction of a second, a shell now and
  // then (attackers lob them onto the county they hit; defenders shoot back at the attacker)
  private fire(m: UnitMark, s: XY, now: number) {
    const target = m.strike?.to ?? m.toward;
    if (!target) return;
    const [tx] = this.map.nearestScreen(target);
    const dir = tx < s[0] ? -1 : 1;
    const muzzle: [number, number] = [dir * UNIT_PX * 0.32, -UNIT_PX * 0.22];
    const ours = m.strike?.ours ?? m.color === "#3f74b0";
    const rnd = () => Math.random();
    const heavy = m.unit !== "infantry" || m.count > 2; // tanks and guns lob more shells
    if (now >= (this.nextShot.get(m.key) ?? 0)) {
      this.nextShot.set(m.key, now + (m.strike ? 160 : 260) + rnd() * 420 / Math.min(3, m.count));
      const jx = (rnd() - 0.5) * 30, jy = (rnd() - 0.5) * 16;
      this.fx.push({ kind: "flash", a: m.at, b: m.at, ox: muzzle[0], oy: muzzle[1], t0: now, life: 90, seed: rnd(), ours });
      this.fx.push({ kind: "tracer", a: m.at, b: target, ox: jx, oy: jy - UNIT_PX * 0.2, t0: now, life: 170, seed: rnd(), ours });
    }
    if (m.strike && now >= (this.nextShell.get(m.key) ?? 0)) {
      this.nextShell.set(m.key, now + (heavy ? 650 : 1200) + rnd() * 900);
      this.fx.push({ kind: "shell", a: m.at, b: target, ox: (rnd() - 0.5) * 44, oy: (rnd() - 0.5) * 22, t0: now, life: 620 + rnd() * 200, seed: rnd(), ours });
    }
  }

  private drawFx(g: CanvasRenderingContext2D, f: Fx, now: number) {
    const p = Math.max(0, Math.min(1, (now - f.t0) / f.life));
    const [ax, ay] = this.map.nearestScreen(f.a);
    const [bx0, by0] = this.map.nearestScreen(f.b);
    const bx = bx0 + f.ox, by = by0 + f.oy;
    g.save();
    if (f.kind === "flash") {
      const x = ax + f.ox, y = ay + f.oy, r = 8 + 8 * (1 - p);
      const gr = g.createRadialGradient(x, y, 0, x, y, r * 1.8);
      gr.addColorStop(0, `rgba(255,250,220,${1 - p})`); gr.addColorStop(0.4, `rgba(255,200,90,${0.8 * (1 - p)})`); gr.addColorStop(1, "rgba(255,120,30,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 1.8, 0, Math.PI * 2); g.fill();
    } else if (f.kind === "tracer") {
      // a short bright dash racing from the muzzle to the other side
      const sx = ax + Math.sign(bx - ax || 1) * UNIT_PX * 0.32, sy = ay - UNIT_PX * 0.22;
      const hx = sx + (bx - sx) * p, hy = sy + (by - sy) * p;
      const tl = Math.max(0, p - 0.3), txx = sx + (bx - sx) * tl, tyy = sy + (by - sy) * tl;
      const col = f.ours ? "255,236,160" : "255,170,120";
      g.lineCap = "round";
      g.shadowColor = `rgba(${col},.9)`; g.shadowBlur = 6;
      g.strokeStyle = `rgba(${col},${1 - p * 0.5})`; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(txx, tyy); g.lineTo(hx, hy); g.stroke();
      g.shadowBlur = 0;
      // and it kicks up a spark where it hits
      if (p > 0.85) { g.fillStyle = `rgba(255,220,150,${(1 - p) * 5})`; g.beginPath(); g.arc(bx, by, 3, 0, Math.PI * 2); g.fill(); }
    } else if (f.kind === "shell") {
      // an arc up and over; it bursts where it lands
      const sx = ax, sy = ay - UNIT_PX * 0.35;
      const h = 46 + f.seed * 30;
      const x = sx + (bx - sx) * p, y = sy + (by - sy) * p - h * 4 * p * (1 - p);
      const q = Math.max(0, p - 0.06), x2 = sx + (bx - sx) * q, y2 = sy + (by - sy) * q - h * 4 * q * (1 - q);
      g.strokeStyle = "rgba(235,228,210,.7)"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x2, y2); g.lineTo(x, y); g.stroke();
      g.fillStyle = "#1c1a17"; g.strokeStyle = "rgba(255,210,140,.8)"; g.lineWidth = 1;
      g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); g.stroke();
      if (p >= 0.97 && !(f as Fx & { done?: boolean }).done) {
        (f as Fx & { done?: boolean }).done = true;
        const t0 = now;
        this.fx.push({ kind: "boom", a: f.b, b: f.b, ox: f.ox, oy: f.oy, t0, life: 420, seed: f.seed, ours: f.ours });
        this.fx.push({ kind: "smoke", a: f.b, b: f.b, ox: f.ox + (f.seed - 0.5) * 8, oy: f.oy, t0, life: 1700 + f.seed * 900, seed: f.seed, ours: f.ours });
        this.fx.push({ kind: "dust", a: f.b, b: f.b, ox: f.ox, oy: f.oy, t0, life: 700, seed: f.seed, ours: f.ours });
        this.fx.push({ kind: "scorch", a: f.b, b: f.b, ox: f.ox, oy: f.oy + 4, t0, life: 5000, seed: f.seed, ours: f.ours });
      }
    } else if (f.kind === "boom") {
      const r = 10 + 30 * Math.sqrt(p);
      const gr = g.createRadialGradient(bx, by, 0, bx, by, r);
      gr.addColorStop(0, `rgba(255,245,200,${1 - p})`); gr.addColorStop(0.35, `rgba(255,150,40,${0.9 * (1 - p)})`); gr.addColorStop(0.8, `rgba(170,40,10,${0.5 * (1 - p)})`); gr.addColorStop(1, "rgba(80,20,10,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(bx, by, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(255,230,180,${0.6 * (1 - p)})`; g.lineWidth = 1.5;
      g.beginPath(); g.arc(bx, by, r * 1.15, 0, Math.PI * 2); g.stroke();
    } else if (f.kind === "smoke") {
      // a dark puff that rises, grows and thins out, drifting a little
      for (let i = 0; i < 3; i++) {
        const sp = f.seed * 7 + i * 2.1;
        const x = bx + Math.sin(sp) * 7 * p + (i - 1) * 6, y = by - 6 - 22 * p - i * 4 * p;
        const r = 9 + 26 * p + i * 3;
        g.fillStyle = `rgba(${40 + i * 14},${38 + i * 12},${36 + i * 10},${0.55 * (1 - p) * (1 - i * 0.2)})`;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    } else if (f.kind === "scorch") {
      // a burnt mark on the ground that fades over a few seconds: the battlefield shows where it was hit
      g.fillStyle = `rgba(28,22,16,${0.32 * (1 - p)})`;
      g.beginPath(); g.ellipse(bx, by, 12 + f.seed * 6, 5 + f.seed * 2, 0, 0, Math.PI * 2); g.fill();
    } else if (f.kind === "dust") {
      // dirt thrown up from the burst
      g.fillStyle = `rgba(92,70,44,${0.9 * (1 - p)})`;
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * (0.15 + 0.7 * ((f.seed * 13 + i * 0.37) % 1)), v = 24 + ((f.seed * 31 + i * 7) % 1) * 30;
        const x = bx + Math.cos(a) * v * p, y = by + Math.sin(a) * v * p + 40 * p * p;
        g.fillRect(x - 1.8, y - 1.8, 3.6, 3.6);
      }
    }
    g.restore();
  }

  // the clip a stack plays and where it faces; a new clip starts from its first frame
  private stateOf(m: UnitMark, s: XY, clip: UnitMark["clip"], toward: XY | null): Anim {
    let a = this.anims.get(m.key);
    let faceLeft = a?.faceLeft ?? true;
    if (toward) { const [tx] = this.map.nearestScreen(toward); if (Math.abs(tx - s[0]) > 2) faceLeft = tx < s[0]; }
    if (!a || a.clip !== clip) { a = { clip, startedAt: clip === "move" && m.clip === "idle" ? performance.now() : this.clock, faceLeft }; this.anims.set(m.key, a); }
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
