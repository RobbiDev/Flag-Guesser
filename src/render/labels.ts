// country names that follow the country's shape, like a paper strategy map.
// find the deepest point inside the country, find the direction it is longest in, measure how far you
// can go that way and stay inside, then lay the letters along a gentle curve on that line.
// big or awkward countries use hand-placed lines (labelPins) instead.

import { project, type LonLat, type XY } from "./geo";
import { biggestRing, ringAreaPx, type RegionData } from "./ProvinceMap";

export interface CountryLabel {
  size: number;
  box: [number, number, number, number]; // world-space bounds, to skip labels off screen
  home: boolean;
  chars: Array<{ ch: string; x: number; y: number; rot: number }>;
}

// 1938 region names as they should read on the map. "" hides the label.
const niceNames: Record<string, string> = {
  USSR: "Soviet Union", "Chinese warlords": "China", "Empire of Japan": "Japan", Denmark: "Greenland",
  "Tanzania, United Republic of": "Tanganyika", "Union of South Africa": "South Africa", "Emirate of Bin Shal'an": "",
  "Mesopotamia (GB)": "Iraq", Botswana: "Bechuanaland", "Dominion of Newfoundland": "Newfoundland", "Oman (British Raj)": "",
  "Yemen (UK)": "Aden", Malaysia: "Malaya", "Congo (France)": "", Hejaz: "", Hail: "", "French Cameroons": "Cameroun",
  "Rio De Oro": "", "Walbis Bay": "", "Gold Coast": "Gold Coast", "Italian Somaliland": "Somaliland", "Cochin China": "",
  Antarctica: "",
};
export const displayRegionName = (name: string) => niceNames[name] ?? name.replace(/\s*\(.*\)\s*$/, "");

// hand-placed lines, by display name: start and end [lon, lat], and how much the line arches
const labelPins: Record<string, { from: LonLat; to: LonLat; bow: number }> = {
  Canada: { from: [-119, 56], to: [-77, 52.5], bow: 0.06 },
  Mexico: { from: [-108.5, 28.8], to: [-97.5, 19.6], bow: 0.03 },
  Greenland: { from: [-49, 72.5], to: [-30, 72], bow: 0.05 },
  "Soviet Union": { from: [45, 60], to: [135, 63], bow: 0.06 },
  Brazil: { from: [-64, -5], to: [-41, -12], bow: 0.03 },
  China: { from: [102, 35], to: [118, 30], bow: 0.03 },
  Australia: { from: [119, -24], to: [147, -26], bow: 0.03 },
  Argentina: { from: [-68, -32], to: [-64, -42], bow: 0.02 },
  Chile: { from: [-70.5, -22], to: [-72.5, -40], bow: 0.0 },
  Norway: { from: [9, 61], to: [18, 68], bow: 0.02 },
  Japan: { from: [131, 33], to: [141, 39], bow: 0.03 },
  "Dutch East Indies": { from: [100, -1], to: [118, -3], bow: 0.02 },
};

const det = (m: number[][]) =>
  m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);

export function buildCountryLabels(regions: RegionData[], countryName: (owner: string) => string): CountryLabel[] {
  const ref = document.createElement("canvas").getContext("2d")!;
  const raster = document.createElement("canvas");
  const rctx = raster.getContext("2d", { willReadFrequently: true })!;
  ref.font = `800 100px "Archivo", "Arial Black", sans-serif`;
  const labels: CountryLabel[] = [];
  for (const region of regions) {
    const rings = region.polygons.map((flat) => { const out: LonLat[] = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; });
    if (!rings.length) continue;
    const area = rings.reduce((t, r) => t + ringAreaPx(r), 0);
    const home = region.owner === "USA" && region.name === "United States";
    if (area < 250 && !home) continue;
    // a region named like its owner uses the game's name for that country
    const own = countryName(region.owner);
    const name = home ? "United States" : region.name === own ? own : displayRegionName(region.name);
    if (!name) continue;
    // the name goes on the biggest piece (the lower 48, not alaska; greenland, not denmark)
    const ring = biggestRing(rings).map(project);

    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const R = 72, cell = Math.max(x1 - x0, y1 - y0) / (R - 4) || 1;
    const gw = Math.ceil((x1 - x0) / cell) + 4, gh = Math.ceil((y1 - y0) / cell) + 4;
    raster.width = gw;
    raster.height = gh;
    rctx.clearRect(0, 0, gw, gh);
    rctx.beginPath();
    ring.forEach(([x, y], i) => { const qx = (x - x0) / cell + 2, qy = (y - y0) / cell + 2; if (i) rctx.lineTo(qx, qy); else rctx.moveTo(qx, qy); });
    rctx.fill();
    const px = rctx.getImageData(0, 0, gw, gh).data;
    const dist = new Float32Array(gw * gh);
    for (let i = 0; i < gw * gh; i++) dist[i] = px[i * 4 + 3] > 127 ? 1e9 : 0;
    // two-pass chamfer distance transform
    const D1 = 1, D2 = 1.414;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      if (!dist[i]) continue;
      let v = dist[i];
      if (x > 0) v = Math.min(v, dist[i - 1] + D1);
      if (y > 0) { v = Math.min(v, dist[i - gw] + D1); if (x > 0) v = Math.min(v, dist[i - gw - 1] + D2); if (x < gw - 1) v = Math.min(v, dist[i - gw + 1] + D2); }
      dist[i] = v;
    }
    for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) {
      const i = y * gw + x;
      if (!dist[i]) continue;
      let v = dist[i];
      if (x < gw - 1) v = Math.min(v, dist[i + 1] + D1);
      if (y < gh - 1) { v = Math.min(v, dist[i + gw] + D1); if (x < gw - 1) v = Math.min(v, dist[i + gw + 1] + D2); if (x > 0) v = Math.min(v, dist[i + gw - 1] + D2); }
      dist[i] = v;
    }
    const edgeAt = (wx: number, wy: number) => {
      const gx = Math.round((wx - x0) / cell + 2), gy = Math.round((wy - y0) / cell + 2);
      if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) return 0;
      return dist[gy * gw + gx] * cell;
    };
    let deepest = 0;
    for (let i = 0; i < dist.length; i++) deepest = Math.max(deepest, dist[i]);
    deepest *= cell;
    if (deepest < 3) continue;
    const text = name.toUpperCase();
    const widths = [...text].map((ch) => ref.measureText(ch).width / 100);
    const gap = 0.04;
    const unit = widths.reduce((t, w) => t + w, 0) + gap * (text.length - 1);
    let ax = 0, ay = 0, A = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const cr = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      A += cr; ax += (ring[j][0] + ring[i][0]) * cr; ay += (ring[j][1] + ring[i][1]) * cr;
    }
    const gx = ax / (3 * A || 1), gy = ay / (3 * A || 1);
    const half = Math.hypot(x1 - x0, y1 - y0) / 2 || 1, step = cell;
    type Best = { score: number; size: number; ang: number; len: number; cx: number; cy: number; bow?: number; pinned?: boolean };
    let best: Best | null = null;
    const pin = labelPins[name];
    if (pin) {
      const [sx0, sy0] = project(pin.from), [sx1, sy1] = project(pin.to);
      const len = Math.hypot(sx1 - sx0, sy1 - sy0);
      best = { score: 1, size: (len * 0.95) / unit, ang: Math.atan2(sy1 - sy0, sx1 - sx0), len, cx: (sx0 + sx1) / 2, cy: (sy0 + sy1) / 2, bow: pin.bow, pinned: true };
    }
    const angles = [0, -0.1, 0.1, -0.2, 0.2, -0.3, 0.3];
    for (let cy0 = 0; cy0 < gh && !pin; cy0 += 2) for (let cx0 = 0; cx0 < gw; cx0 += 2) {
      const clearCells = dist[cy0 * gw + cx0];
      if (clearCells * cell < deepest * 0.3) continue;
      const pxx = (cx0 - 2) * cell + x0, pyy = (cy0 - 2) * cell + y0, clear = clearCells * cell;
      for (const ang of angles) {
        const ux = Math.cos(ang), uy = Math.sin(ang), keep = clear * 0.45;
        const reach = (dir: number) => {
          let t = 0;
          while (t < half * 2 && edgeAt(pxx + ux * (t + step) * dir, pyy + uy * (t + step) * dir) >= keep) t += step;
          return t;
        };
        const back = reach(-1), fwd = reach(1);
        const size = Math.min(((back + fwd) * 0.86) / unit, clear * 1.25);
        const central = 1 - 0.3 * (Math.hypot(pxx - gx, pyy - gy) / half);
        const score = size * central * (1 - 0.9 * Math.abs(ang));
        if (!best || score > best.score) best = { score, size, ang, len: back + fwd, cx: pxx + ux * ((fwd - back) / 2), cy: pyy + uy * ((fwd - back) / 2) };
      }
    }
    if (!best || best.size < 2) continue;
    const { size, ang, cx, cy, len, pinned, bow = 0 } = best;
    const ux = Math.cos(ang), uy = Math.sin(ang), nx = uy, ny = -ux;
    const letters = widths.reduce((t, w) => t + w, 0) * size;
    const want = len * (pinned ? 0.95 : 0.8);
    const spread = text.length > 1 ? Math.min(size * 1.1, Math.max(gap * size, (want - letters) / (text.length - 1))) : 0;
    const total = letters + spread * (text.length - 1);
    const room = (x: number, y: number, dx: number, dy: number) => { let t = 0; while (t < len && edgeAt(x + dx * (t + cell), y + dy * (t + cell)) > 0) t += cell; return t; };
    const samples: XY[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = -total / 2 + (total * i) / 8, bx = cx + ux * t, by = cy + uy * t;
      if (edgeAt(bx, by) <= 0) continue;
      const upR = room(bx, by, nx, ny), down = room(bx, by, -nx, -ny);
      samples.push([t, (upR - down) / 2]);
    }
    let S0 = 0, S1 = 0, S2 = 0, S3 = 0, S4 = 0, Y0 = 0, Y1 = 0, Y2 = 0;
    for (const [t, o] of samples) { S0++; S1 += t; S2 += t * t; S3 += t ** 3; S4 += t ** 4; Y0 += o; Y1 += o * t; Y2 += o * t * t; }
    const M = [[S4, S3, S2], [S3, S2, S1], [S2, S1, S0]], D = samples.length >= 3 ? det(M) || 1 : 0;
    let qa = D ? det([[Y2, S3, S2], [Y1, S2, S1], [Y0, S1, S0]]) / D : 0;
    let qb = D ? det([[S4, Y2, S2], [S3, Y1, S1], [S2, Y0, S0]]) / D : 0;
    let qc = D ? det([[S4, S3, Y2], [S3, S2, Y1], [S2, S1, Y0]]) / D : 0;
    const halfT = total / 2 || 1, maxBow = total * 0.08;
    if (Math.abs(qa * halfT * halfT) > maxBow) qa = (Math.sign(qa) * maxBow) / (halfT * halfT);
    qb = Math.max(-0.08, Math.min(0.08, qb));
    qc = Math.max(-size * 0.6, Math.min(size * 0.6, qc));
    if (pinned) { qa = (-4 * bow) / (total || 1); qb = 0; qc = bow * total; }
    const curve = (t: number) => qa * t * t + qb * t + qc, slope = (t: number) => 2 * qa * t + qb;
    const chars: CountryLabel["chars"] = [];
    let at = -total / 2;
    [...text].forEach((ch, i) => {
      const w = widths[i] * size, mid = at + w / 2, o = curve(mid);
      chars.push({ ch, x: cx + ux * mid + nx * o, y: cy + uy * mid + ny * o, rot: ang - Math.atan(slope(mid)) });
      at += w + spread;
    });
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of chars) { box[0] = Math.min(box[0], c.x - size); box[1] = Math.min(box[1], c.y - size); box[2] = Math.max(box[2], c.x + size); box[3] = Math.max(box[3], c.y + size); }
    labels.push({ size, chars, home, box });
  }
  return labels;
}
