// unit sprites: loading, country tinting, and sizing to a county
// each unit has <era folder>/<id>.png (lit sprite, team parts in grey) and <id>_mask.png (alpha = where team color goes)
// two eras share the same ids, so swapping era is just swapping the folder

export type Era = "ww2" | "modern";
const ERA_DIR: Record<Era, string> = { ww2: "png/", modern: "png_modern/" };
// these only exist in the modern set. before the modern era fall back to something close
export const MODERN_ONLY: Record<string, string> = { rocket_artillery: "artillery", drone: "fighter", transport_helicopter: "helicopter" };

const cache = new Map<string, HTMLCanvasElement>();

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
}

// builds a tinted copy of a unit for one country color, cached so it only happens once per (unit, color)
export async function unitSprite(id: string, color: string, era: Era = "ww2", root = `${import.meta.env.BASE_URL}units/`): Promise<HTMLCanvasElement> {
  if (era === "ww2" && MODERN_ONLY[id]) id = MODERN_ONLY[id];
  const key = era + id + color, base = root + ERA_DIR[era];
  if (cache.has(key)) return cache.get(key)!;
  const [img, mask] = await Promise.all([load(`${base}${id}.png`), load(`${base}${id}_mask.png`)]);
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d")!;
  // 1. team layer: sprite multiplied by the color, cut to the mask
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "multiply"; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = "destination-in"; g.drawImage(mask, 0, 0);
  // 2. put the untinted sprite underneath so guns, skin, tracks keep their colors
  g.globalCompositeOperation = "destination-over"; g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-over";
  cache.set(key, c);
  return c;
}

// sizing: one unit covers about one county, like civ tiles / hoi4 provinces
export interface CountyBox { w: number; h: number } // county bbox in screen px at the current zoom
const MIN_PX = 22, MAX_PX = 150;
const TYPE_SCALE = { land: 1.0, air: 1.1, sea: 0.9 } as const;

export function unitSize(county: CountyBox, type: keyof typeof TYPE_SCALE): number {
  // smaller side so skinny counties dont spill into neighbors. 1.7 because the sprite has padding + shadow
  const px = Math.min(county.w, county.h) * 1.7 * TYPE_SCALE[type];
  return Math.max(MIN_PX, Math.min(MAX_PX, px));
}

// draw centered on the county label point, nudged up so the baked shadow lands on the center
export function drawUnit(ctx: CanvasRenderingContext2D, sprite: CanvasImageSource, cx: number, cy: number, size: number) {
  ctx.drawImage(sprite, cx - size / 2, cy - size * 0.58, size, size);
}

// the still sprite right now if it's ready (starts loading it if not), for drawing in a frame
const pending = new Set<string>();
export function stillSprite(id: string, color: string, era: Era = "ww2"): HTMLCanvasElement | null {
  const key = era + (era === "ww2" && MODERN_ONLY[id] ? MODERN_ONLY[id] : id) + color;
  const hit = cache.get(key);
  if (hit) return hit;
  if (!pending.has(key)) { pending.add(key); unitSprite(id, color, era).catch(() => undefined); }
  return null;
}
