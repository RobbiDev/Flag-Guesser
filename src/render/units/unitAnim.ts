// animated unit sprites (robby's art pack 6). one sheet per unit: anim/<era>/<id>.webp + <id>_mask.webp
// rows are clips, columns are frames, every frame is 256x256. tinting works the same as the still sprites.
import type { Era } from "./unitArt";

export const FRAME = 256;
// a frame shows 1.4x the area of the still sprite so smoke, flashes and falling planes have room.
// draw it 1.4x bigger than the still and the unit comes out the exact same size on the map
export const PAD = 1.4;

export const CLIPS = {
  idle:   { row: 0, frames: 8,  fps: 8,  loop: true },  // always playing: rotors, bobbing, breathing
  move:   { row: 1, frames: 8,  fps: 10, loop: true },  // while travelling between counties
  attack: { row: 2, frames: 8,  fps: 10, loop: true },  // while in combat
  die:    { row: 3, frames: 10, fps: 10, loop: false }, // once, then hold the last frame and fade the unit out
} as const;
export type Clip = keyof typeof CLIPS;

const ERA_DIR: Record<Era, string> = { ww2: "anim/ww2/", modern: "anim/modern/" };
const sheets = new Map<string, { img: HTMLImageElement; mask: HTMLImageElement }>();
const loading = new Map<string, Promise<void>>();
const rows = new Map<string, HTMLCanvasElement>(); // tinted clip rows, oldest dropped first
const MAX_ROWS = 160; // about 2.6mb each, so cap it

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
}

// call this for the unit types on screen. drawing before it finishes just draws nothing
export function preloadUnit(id: string, era: Era, root = `${import.meta.env.BASE_URL}units/`): Promise<void> {
  const key = era + id;
  if (!loading.has(key)) {
    const base = root + ERA_DIR[era] + id;
    loading.set(key, Promise.all([load(base + ".webp"), load(base + "_mask.webp")]).then(([img, mask]) => { sheets.set(key, { img, mask }); }, () => undefined));
  }
  return loading.get(key)!;
}

// one clip row tinted to a country color. only built the first time that unit + color + clip is drawn
function tintedRow(id: string, era: Era, color: string, clip: Clip): HTMLCanvasElement | null {
  const key = era + id + color + clip;
  const hit = rows.get(key);
  if (hit) { rows.delete(key); rows.set(key, hit); return hit; } // move to the back so it counts as recently used
  const sheet = sheets.get(era + id);
  if (!sheet) return null;
  const { row, frames } = CLIPS[clip], w = frames * FRAME, sy = row * FRAME;
  const c = document.createElement("canvas"); c.width = w; c.height = FRAME;
  const g = c.getContext("2d")!;
  g.drawImage(sheet.img, 0, sy, w, FRAME, 0, 0, w, FRAME);
  g.globalCompositeOperation = "multiply"; g.fillStyle = color; g.fillRect(0, 0, w, FRAME);
  g.globalCompositeOperation = "destination-in"; g.drawImage(sheet.mask, 0, sy, w, FRAME, 0, 0, w, FRAME);
  g.globalCompositeOperation = "destination-over"; g.drawImage(sheet.img, 0, sy, w, FRAME, 0, 0, w, FRAME);
  rows.set(key, c);
  if (rows.size > MAX_ROWS) rows.delete(rows.keys().next().value!);
  return c;
}

// which frame to show. t is ms since the clip started (for looping clips any running clock works)
export function frameAt(clip: Clip, t: number): number {
  const { frames, fps, loop } = CLIPS[clip], f = Math.floor((t / 1000) * fps);
  return loop ? f % frames : Math.min(f, frames - 1);
}
export function clipDone(clip: Clip, t: number): boolean {
  const { frames, fps, loop } = CLIPS[clip];
  return !loop && (t / 1000) * fps >= frames;
}

// cx, cy and size are the same values you pass to drawUnit for the still sprite.
// faceLeft false mirrors the frame. the art is drawn facing down-left
export function drawUnitAnim(ctx: CanvasRenderingContext2D, id: string, era: Era, color: string, clip: Clip, t: number, cx: number, cy: number, size: number, faceLeft = true): boolean {
  const row = tintedRow(id, era, color, clip);
  if (!row) { preloadUnit(id, era); return false; }
  const f = frameAt(clip, t), s = size * PAD, y = cy - size * 0.08 - s / 2;
  if (faceLeft) ctx.drawImage(row, f * FRAME, 0, FRAME, FRAME, cx - s / 2, y, s, s);
  else { ctx.save(); ctx.translate(cx, 0); ctx.scale(-1, 1); ctx.drawImage(row, f * FRAME, 0, FRAME, FRAME, -s / 2, y, s, s); ctx.restore(); }
  return true;
}
