// the map projection and small geometry helpers. miller cylindrical, the same math as d3's geoMiller,
// in "map units": the whole world is WORLD_W units wide.

export const S = 320;
export const W0 = 2000;
export const H0 = 1100;
const TX = W0 / 2;
const TY = H0 / 2 + 120;
const RAD = Math.PI / 180;

export const WORLD_W = 2 * Math.PI * S;
export const WORLD_LEFT = TX - Math.PI * S;

export type LonLat = [number, number];
export type XY = [number, number];

export function project([lon, lat]: LonLat): XY {
  const phi = Math.max(-89, Math.min(89, lat)) * RAD;
  return [lon * RAD * S + TX, -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi)) * S + TY];
}

export function unproject([x, y]: XY): LonLat {
  const lon = (x - TX) / (RAD * S);
  const lat = (2.5 * Math.atan(Math.exp(-(y - TY) / S / 1.25)) - (5 * Math.PI) / 8) / RAD;
  return [lon, lat];
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// tiny seeded value noise, used for paper grain and small visual wobble. render only, never the sim.
export function hash(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise(x: number, y: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, s: number): number {
  return noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.15;
}

// ---------- colors ----------
const hexRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgb = (c: number[]) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

export type ColorScale = (t: number) => string;
export function scale(stops: string[]): ColorScale {
  const cs = stops.map(hexRgb);
  return (t) => {
    const u = clamp01(t) * (cs.length - 1);
    const i = Math.min(cs.length - 2, Math.floor(u)), f = u - i, a = cs[i], b = cs[i + 1];
    return rgb([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
  };
}
// lighten (amt > 0) or darken (amt < 0) a hex color
export function shade(h: string, amt: number): string {
  const c = h.startsWith("rgb") ? h.slice(4, -1).split(",").map(Number) : hexRgb(h);
  return rgb(c.map((v) => (amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
}

export const scales = {
  unrest: scale(["#3a4048", "#7a6a3e", "#b8622f", "#d8332a"]),
  approval: scale(["#b23a2e", "#c9863b", "#c9c06a", "#5e9a5a", "#2f7d4f"]),
  unemployment: scale(["#2f4a5e", "#4f7d6a", "#c9b45a", "#c9622f", "#8f1f1f"]),
  infra: scale(["#3b3428", "#6a5a3a", "#9a8f5a", "#c9c08a"]),
  crime: scale(["#2c3440", "#5a4a6a", "#8f4a7a", "#d24a6a"]),
  election: scale(["#b83a3a", "#c98a8a", "#8a9ac9", "#2f5ab8"]),
  opinion: scale(["#9a2a2a", "#b8703a", "#7a7a6a", "#5a8f9a", "#2f6fb8"]),
  intel: scale(["#2c3138", "#3f5a5a", "#4f8f7a", "#9ad8a0"]),
  terrain: scale(["#4f6a3a", "#7a8a4a", "#a08a5a", "#8a6a4a", "#c9c0b0", "#f0ece4"]),
};

export const MUTED = ["#7a8a6a", "#8f7b62", "#6c7d8f", "#9a8a70", "#7d6f86", "#86956f", "#a07c6c", "#6f8a86", "#93876a", "#7b8466"];
export const DIM_LAND = "#2a2f36";
