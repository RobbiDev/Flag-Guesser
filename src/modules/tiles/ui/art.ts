// tile art: little isometric dioramas, drawn once into sprites and reused (ported from the map
// and city builder prototype, src/art.js). every tile (a city level or a building) is drawn in
// detail one time at a fixed size onto its own canvas, with lighting, shadows, windows and props.
// the map then stamps the picture at whatever size the zoom needs. smoke is the only thing drawn
// live on top so it can move. light comes from the upper left: left faces are bright, right faces
// are in shade, shadows fall right. render only, never the sim.

type G = CanvasRenderingContext2D;
type Pt = [number, number];
interface Scene {
  g: G;
  P: (x: number, y: number, z?: number) => Pt;
  U: number;
  smokes: Pt[];
  poly(pts: Pt[], fill?: string | CanvasGradient | null, stroke?: string | null, lw?: number): void;
  quad(x0: number, y0: number, x1: number, y1: number, z: number, fill?: string | CanvasGradient, stroke?: string): void;
  add(depth: number, fn: () => void): void;
  shadow(fn: () => void): void;
  boxShadow(x: number, y: number, a: number, b: number, h: number, strength?: number): void;
  flush(): void;
}
interface BldgOpts {
  wall?: string; roof?: string; floor?: number; colw?: number; lit?: number; seed?: number; store?: boolean; cornice?: boolean;
  parapet?: boolean; win?: boolean; glass?: boolean; shadow?: number; depth?: number;
  top?: ((x: number, y: number, a: number, b: number, h: number) => void) | null;
}
interface Sprite { cv: HTMLCanvasElement; smokes: Pt[]; mips: HTMLCanvasElement[] }

export const ART = { U: 46, W: 460, H: 760, AX: 230, AY: 580 }; // ground unit in px, sprite size, anchor (tile center on the ground)
const sprites = new Map<string, Sprite>();
export const RND = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // tiny seeded random
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const tint = (h: string, f: number, add = 0) => `rgb(${hexRgb(h).map((v) => Math.max(0, Math.min(255, Math.round(v * f + add)))).join(",")})`;

// one scene = one sprite. P turns ground units (x right-down, y left-down, z up) into sprite pixels
function makeScene(g: G): Scene {
  const U = ART.U, P = (x: number, y: number, z = 0): Pt => [ART.AX + (x - y) * 0.866 * U, ART.AY + (x + y) * 0.5 * U - z * U];
  const items: Array<{ depth: number; fn: () => void }> = [], shadows: Array<() => void> = [], smokes: Pt[] = [];
  const sc: Scene = {
    g, P, U, smokes,
    poly(pts, fill, stroke, lw = 1) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } },
    quad(x0, y0, x1, y1, z, fill, stroke) { sc.poly([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], fill, stroke); },
    add(depth, fn) { items.push({ depth, fn }); },
    shadow(fn) { shadows.push(fn); },
    // soft shadow of a box falling to the lower right
    boxShadow(x, y, a, b, h, strength = 0.28) {
      sc.shadow(() => {
        const L = Math.min(h * 0.5, 1.5), dx = L * 0.9, dy = -L * 0.25;
        g.save(); g.filter = "blur(2px)";
        sc.poly([P(x, y + b), P(x + a, y + b), P(x + a + dx, y + b + dy), P(x + a + dx, y + dy), P(x + a, y), P(x + a, y)], `rgba(10,14,18,${strength})`);
        sc.poly([P(x + a, y), P(x + a + dx, y + dy), P(x + a + dx, y + b + dy), P(x + a, y + b)], `rgba(10,14,18,${strength})`);
        g.restore();
      });
    },
    flush() {
      // shadows stay on the tile, they don't spill off the edge
      g.save(); g.beginPath(); g.ellipse(ART.AX, ART.AY, GROUND * 0.866 * 2 * U * 0.9, GROUND * U * 0.9, 0, 0, 7); g.clip();
      shadows.forEach((f) => f());
      g.restore();
      items.sort((p, q) => p.depth - q.depth).forEach((it) => it.fn());
    },
  };
  return sc;
}

// ---------- ground ----------
const GROUND = 2.2; // half size of a tile in ground units
function slab(sc: Scene, top: string, opts: { seed?: number; skip?: boolean; speckle?: boolean; side?: string } = {}) {
  // grass ground isn't drawn at all: the painted terrain is the grass. only paved yards and lots show
  if (hexRgb(top)[1] >= hexRgb(top)[0] || opts.skip) return;
  const { P, g } = sc, s = GROUND * 0.9, rnd = RND(opts.seed || 7);
  // dirt sides first, so the tile reads like a little diorama block
  const [x0, y0] = P(-s, -s), [x1, y1] = P(s, s);
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, tint(top, 1.12)); grad.addColorStop(1, tint(top, 0.88));
  sc.poly([P(-s, -s), P(s, -s), P(s, s), P(-s, s)], grad);
  // grass speckle
  if (opts.speckle !== false) {
    g.save(); sc.poly([P(-s, -s), P(s, -s), P(s, s), P(-s, s)]); g.clip();
    for (let i = 0; i < 260; i++) {
      const [x, y] = P(-s + rnd() * s * 2, -s + rnd() * s * 2);
      g.fillStyle = rnd() > 0.5 ? "rgba(255,250,220,.07)" : "rgba(10,20,5,.09)";
      g.fillRect(x, y, 1.6 + rnd() * 2, 1.2);
    }
    g.restore();
  }
}
// a street strip on the ground between two points along x or y
function street(sc: Scene, axis: "x" | "y", at: number, from: number, to: number, w = 0.34, opts: { walk?: string; road?: string; lines?: boolean } = {}) {
  const q = (a: number, b: number, c: number, d2: number, col: string) => (axis === "x" ? sc.quad(a, c, b, d2, 0.005, col) : sc.quad(c, a, d2, b, 0.005, col));
  q(from, to, at - w / 2 - 0.08, at + w / 2 + 0.08, opts.walk || "#9a948a"); // sidewalk
  q(from, to, at - w / 2, at + w / 2, opts.road || "#3a3a3c"); // asphalt
  if (opts.lines !== false) {
    const { g, P } = sc; g.strokeStyle = "rgba(235,215,140,.55)"; g.lineWidth = 1.1; g.setLineDash([4, 4]);
    g.beginPath();
    if (axis === "x") { g.moveTo(...P(from, at, 0.01)); g.lineTo(...P(to, at, 0.01)); } else { g.moveTo(...P(at, from, 0.01)); g.lineTo(...P(at, to, 0.01)); }
    g.stroke(); g.setLineDash([]);
  }
}

// ---------- props ----------
function tree(sc: Scene, x: number, y: number, size = 1, seed = 1) {
  const rnd = RND(seed * 31 + 5), { g, P, U } = sc, r = 0.2 * size;
  const greens = ["#4a6b3a", "#557a40", "#3f5f34", "#61814a"], col = greens[Math.floor(rnd() * 4)];
  sc.shadow(() => { const [sx, sy] = P(x + 0.18 * size, y - 0.02); g.fillStyle = "rgba(10,16,8,.3)"; g.beginPath(); g.ellipse(sx, sy, r * U * 1.1, r * U * 0.45, 0, 0, 7); g.fill(); });
  sc.add(x + y, () => {
    const [bx, by] = P(x, y, 0), [, ty] = P(x, y, 0.35 * size);
    g.fillStyle = "#4a3624"; g.fillRect(bx - 1.4, ty, 2.8, by - ty);
    const blob = (dx: number, dz: number, rr: number, f: number) => {
      const [cx, cy] = P(x, y, 0.45 * size + dz);
      const gr = g.createRadialGradient(cx - rr * U * 0.4 + dx * U, cy - rr * U * 0.5, 1, cx + dx * U, cy, rr * U);
      gr.addColorStop(0, tint(col, 1.35 * f)); gr.addColorStop(1, tint(col, 0.75 * f));
      g.fillStyle = gr; g.beginPath(); g.arc(cx + dx * U, cy, rr * U, 0, 7); g.fill();
    };
    blob(0.06, 0, r * 1.05, 0.9); blob(-0.07, 0.08, r * 0.9, 1); blob(0.02, 0.2, r * 0.75, 1.08);
  });
}
function car(sc: Scene, x: number, y: number, axis: "x" | "y", col: string) {
  const { P } = sc;
  sc.add(x + y + 0.01, () => {
    const a = axis === "x" ? 0.34 : 0.16, b = axis === "x" ? 0.16 : 0.34;
    sc.poly([P(x, y + b, 0), P(x + a, y + b, 0), P(x + a, y + b, 0.1), P(x, y + b, 0.1)], col);
    sc.poly([P(x + a, y, 0), P(x + a, y + b, 0), P(x + a, y + b, 0.1), P(x + a, y, 0.1)], tint(col, 0.7));
    sc.quad(x, y, x + a, y + b, 0.1, tint(col, 1.2));
    sc.quad(x + a * 0.25, y + b * 0.2, x + a * 0.75, y + b * 0.8, 0.16, "rgba(40,50,60,.9)");
  });
}
function fence(sc: Scene, pts: Pt[], col = "#e8e0cc") {
  const { g, P } = sc;
  sc.add(pts[0][0] + pts[0][1] - 0.5, () => {
    g.strokeStyle = col; g.lineWidth = 1;
    g.beginPath(); pts.forEach(([x, y], i) => { const p = P(x, y, 0.12); if (i) g.lineTo(...p); else g.moveTo(...p); }); g.stroke();
  });
}
function flagpole(sc: Scene, x: number, y: number, z = 0, h = 1.2) {
  const { g, P } = sc;
  sc.add(x + y + 0.05, () => {
    const [bx, by] = P(x, y, z), [, ty] = P(x, y, z + h);
    g.strokeStyle = "#cfc7b4"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, ty); g.stroke();
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? "#f3eee2" : "#b3322a"; g.fillRect(bx + 1, ty + i * 1.6, 15, 1.6); }
    g.fillStyle = "#2c3c6e"; g.fillRect(bx + 1, ty, 6.5, 6.4);
  });
}
function smokeAt(sc: Scene, x: number, y: number, z: number) { const [px, py] = sc.P(x, y, z); sc.smokes.push([px, py]); }

// ---------- buildings ----------
// a box with real windows. x,y is the back corner, a along x, b along y, h tall (ground units)
function bldg(sc: Scene, x: number, y: number, a: number, b: number, h: number, o: BldgOpts = {}) {
  const { g, P } = sc, wall = o.wall || "#a8634a", rnd = RND(o.seed || Math.round((x * 13 + y * 7 + h * 3) * 100));
  sc.boxShadow(x, y, a, b, h, o.shadow ?? 0.3);
  sc.add(o.depth ?? (x + a / 2 + y + b / 2), () => {
    const face = (pts: Pt[], base: string, f: number) => {
      const [, ty] = P(x, y, h), [, by] = P(x, y, 0);
      const gr = g.createLinearGradient(0, ty, 0, by);
      gr.addColorStop(0, tint(base, f * 1.08)); gr.addColorStop(1, tint(base, f * 0.82));
      sc.poly(pts, gr, "rgba(20,16,12,.45)", 0.8);
    };
    // left face (toward the viewer's left, the lit one) and right face (in shade)
    face([P(x, y + b, 0), P(x + a, y + b, 0), P(x + a, y + b, h), P(x, y + b, h)], wall, 1);
    face([P(x + a, y, 0), P(x + a, y + b, 0), P(x + a, y + b, h), P(x + a, y, h)], wall, 0.68);
    // windows
    if (o.win !== false && h > 0.3) {
      const fh = o.floor || 0.2, floors = Math.max(1, Math.floor((h - (o.store ? fh : 0) - 0.06) / fh));
      const glassD = o.glass ? "#3e5a72" : "#2a3038", glassL = o.glass ? "#f2dd9a" : "#e9cf86";
      const cols = (len: number) => Math.max(1, Math.round(len / (o.colw || 0.2)));
      const winRow = (side: "L" | "R", len: number, z0: number) => {
        const n = cols(len), w = len / n;
        for (let i = 0; i < n; i++) {
          const lit = rnd() < (o.lit ?? 0.12), t0 = i * w + w * 0.22, t1 = i * w + w * (o.glass ? 0.92 : 0.78);
          const z1 = z0 + fh * (o.glass ? 0.82 : 0.6);
          const pts = side === "L" ? [P(x + t0, y + b, z0), P(x + t1, y + b, z0), P(x + t1, y + b, z1), P(x + t0, y + b, z1)]
            : [P(x + a, y + t0, z0), P(x + a, y + t1, z0), P(x + a, y + t1, z1), P(x + a, y + t0, z1)];
          sc.poly(pts, lit ? glassL : side === "L" ? glassD : tint(glassD, 0.8));
          if (!lit && side === "L") sc.poly([pts[0], pts[1], [pts[1][0], (pts[1][1] + pts[2][1]) / 2], [pts[0][0], (pts[0][1] + pts[3][1]) / 2]], "rgba(255,255,255,.08)");
        }
      };
      for (let f = 0; f < floors; f++) { const z0 = (o.store ? fh : 0) + 0.05 + f * fh; winRow("L", a, z0); winRow("R", b, z0); }
      if (o.glass) { // vertical mullions on glass towers
        g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 0.6;
        for (let i = 1; i < cols(a); i++) { g.beginPath(); g.moveTo(...P(x + (a / cols(a)) * i, y + b, 0)); g.lineTo(...P(x + (a / cols(a)) * i, y + b, h)); g.stroke(); }
      }
    }
    // ground floor shops with awnings
    if (o.store) {
      const aw = ["#8a2f28", "#2f5a6a", "#6a6a2a", "#7a4a2a"][Math.floor(rnd() * 4)];
      sc.poly([P(x, y + b, 0), P(x + a, y + b, 0), P(x + a, y + b, (o.floor || 0.2) * 0.8), P(x, y + b, (o.floor || 0.2) * 0.8)], "rgba(30,26,22,.55)");
      sc.poly([P(x, y + b, 0.2), P(x + a, y + b, 0.2), P(x + a, y + b + 0.1, 0.15), P(x, y + b + 0.1, 0.15)], aw);
    }
    // roof: parapet edge and a darker inset
    const roof = o.roof || tint(wall, 1.15);
    sc.quad(x, y, x + a, y + b, h, roof, "rgba(20,16,12,.5)");
    if (a > 0.3 && b > 0.3 && o.parapet !== false) sc.quad(x + 0.05, y + 0.05, x + a - 0.05, y + b - 0.05, h, tint(roof.startsWith("#") ? roof : wall, 0.82));
    if (o.cornice) { sc.poly([P(x - 0.03, y + b + 0.03, h), P(x + a + 0.03, y + b + 0.03, h), P(x + a + 0.03, y + b + 0.03, h - 0.06), P(x - 0.03, y + b + 0.03, h - 0.06)], tint(wall, 1.3)); }
    if (o.top) o.top(x, y, a, b, h);
  });
}
// gable house with shingles, chimney, door
function house(sc: Scene, x: number, y: number, o: { seed?: number; a?: number; b?: number; h?: number; wall?: string; roof?: string } = {}) {
  const { g, P } = sc, rnd = RND(o.seed || Math.round(x * 97 + y * 31)), a = o.a || 0.55, b = o.b || 0.45, h = o.h || 0.32;
  const wall = o.wall || ["#e6dcc4", "#d9c8a4", "#c7d0d6", "#e3d2b2", "#bfae8c"][Math.floor(rnd() * 5)];
  const roof = o.roof || ["#7a3a2a", "#4a4440", "#5a3a30", "#3f4a52"][Math.floor(rnd() * 4)];
  sc.boxShadow(x, y, a, b, h + 0.2, 0.25);
  sc.add(x + a / 2 + y + b / 2, () => {
    sc.poly([P(x, y + b, 0), P(x + a, y + b, 0), P(x + a, y + b, h), P(x, y + b, h)], wall, "rgba(20,16,12,.5)", 0.7);
    sc.poly([P(x + a, y, 0), P(x + a, y + b, 0), P(x + a, y + b, h), P(x + a, y, h)], tint(wall, 0.72), "rgba(20,16,12,.5)", 0.7);
    const r = 0.28;
    // gable end on the right face, roof slopes facing left
    sc.poly([P(x + a, y, h), P(x + a, y + b, h), P(x + a, y + b / 2, h + r)], tint(wall, 0.72), "rgba(20,16,12,.5)", 0.7);
    sc.poly([P(x - 0.03, y + b + 0.04, h - 0.02), P(x + a + 0.03, y + b + 0.04, h - 0.02), P(x + a + 0.03, y + b / 2, h + r), P(x - 0.03, y + b / 2, h + r)], roof, "rgba(20,16,12,.55)", 0.7);
    sc.poly([P(x - 0.03, y - 0.04, h - 0.02), P(x + a + 0.03, y - 0.04, h - 0.02), P(x + a + 0.03, y + b / 2, h + r), P(x - 0.03, y + b / 2, h + r)], tint(roof, 0.75), "rgba(20,16,12,.55)", 0.7);
    g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 0.6;
    for (let i = 1; i < 4; i++) { const t = i / 4; g.beginPath(); g.moveTo(...P(x, y + b - (b / 2) * t, h + r * t)); g.lineTo(...P(x + a, y + b - (b / 2) * t, h + r * t)); g.stroke(); }
    // windows and a door on the front
    [0.18, 0.72].forEach((t) => sc.poly([P(x + a * t - 0.05, y + b, 0.13), P(x + a * t + 0.05, y + b, 0.13), P(x + a * t + 0.05, y + b, 0.24), P(x + a * t - 0.05, y + b, 0.24)], rnd() < 0.3 ? "#ead08a" : "#2b3038"));
    sc.poly([P(x + a * 0.45, y + b, 0), P(x + a * 0.56, y + b, 0), P(x + a * 0.56, y + b, 0.2), P(x + a * 0.45, y + b, 0.2)], "#4a3020");
    // chimney
    const cx = x + a * 0.75, cy = y + b * 0.3;
    sc.poly([P(cx, cy + 0.08, h + 0.1), P(cx + 0.08, cy + 0.08, h + 0.1), P(cx + 0.08, cy + 0.08, h + r + 0.12), P(cx, cy + 0.08, h + r + 0.12)], "#8a4a36");
    sc.poly([P(cx + 0.08, cy, h + 0.1), P(cx + 0.08, cy + 0.08, h + 0.1), P(cx + 0.08, cy + 0.08, h + r + 0.12), P(cx + 0.08, cy, h + r + 0.12)], "#6a3426");
  });
}
// upright cylinder: tanks, silos, stacks
function cyl(sc: Scene, x: number, y: number, r: number, h: number, col: string, o: { depth?: number; bands?: string; dome?: string; top?: string; hollow?: boolean } = {}) {
  const { g, P, U } = sc;
  sc.shadow(() => { g.save(); g.filter = "blur(2px)"; const [sx, sy] = P(x + h * 0.35, y - h * 0.1); const [bx, by] = P(x, y); g.fillStyle = "rgba(10,14,18,.25)"; g.beginPath(); g.moveTo(bx - r * U * 0.86, by); g.lineTo(sx, sy - r * U * 0.4); g.lineTo(sx + r * U, sy + r * U * 0.2); g.lineTo(bx + r * U * 0.86, by + r * U * 0.4); g.fill(); g.restore(); });
  sc.add(o.depth ?? x + y, () => {
    const [bx, by] = P(x, y, 0), [, ty] = P(x, y, h), rx = r * U * 0.866 * 1.15, ry = r * U * 0.5 * 1.15;
    const gr = g.createLinearGradient(bx - rx, 0, bx + rx, 0);
    gr.addColorStop(0, tint(col, 1.2)); gr.addColorStop(0.45, tint(col, 1)); gr.addColorStop(1, tint(col, 0.55));
    g.fillStyle = gr; g.beginPath(); g.moveTo(bx - rx, ty); g.lineTo(bx - rx, by); g.ellipse(bx, by, rx, ry, 0, Math.PI, 0, true); g.lineTo(bx + rx, ty); g.closePath(); g.fill();
    g.strokeStyle = "rgba(20,16,12,.5)"; g.lineWidth = 0.8; g.stroke();
    if (o.bands) { g.fillStyle = o.bands; [0.78, 0.9].forEach((t) => { const [, yy] = P(x, y, h * t); g.fillRect(bx - rx, yy - 2, rx * 2, 3.5); }); }
    if (o.dome) { g.fillStyle = tint(o.dome, 1.05); g.beginPath(); g.ellipse(bx, ty, rx, rx * 0.7, 0, Math.PI, 0); g.fill(); g.stroke(); }
    else { g.fillStyle = o.top || tint(col, 1.1); g.beginPath(); g.ellipse(bx, ty, rx, ry, 0, 0, 7); g.fill(); g.stroke(); if (o.hollow) { g.fillStyle = "#1a1612"; g.beginPath(); g.ellipse(bx, ty, rx * 0.7, ry * 0.7, 0, 0, 7); g.fill(); } }
  });
}
// wooden water tank on legs, sits on a roof
function waterTank(sc: Scene, x: number, y: number, z: number) {
  const { g, P, U } = sc;
  const [bx, by] = P(x, y, z), [, ly] = P(x, y, z + 0.18), [, ty] = P(x, y, z + 0.42), rx = 0.12 * U, ry = 0.06 * U;
  g.strokeStyle = "#3a2a1e"; g.lineWidth = 1.1; [-0.8, 0.8].forEach((f) => { g.beginPath(); g.moveTo(bx + rx * f, by); g.lineTo(bx + rx * f * 0.8, ly); g.stroke(); });
  g.fillStyle = "#7a5a3a"; g.fillRect(bx - rx, ty, rx * 2, ly - ty);
  g.fillStyle = "#5a4028"; g.fillRect(bx + rx * 0.2, ty, rx * 0.8, ly - ty);
  g.fillStyle = "#4a3a2c"; g.beginPath(); g.moveTo(bx - rx * 1.1, ty); g.lineTo(bx, ty - ry * 2.2); g.lineTo(bx + rx * 1.1, ty); g.fill();
}
const ROOF_STUFF = (sc: Scene, seed: number) => (x: number, y: number, a: number, b: number, h: number) => {
  const rnd = RND(seed);
  if (rnd() < 0.5 && a > 0.4) waterTank(sc, x + a * 0.6, y + b * 0.4, h);
  else if (a > 0.4) { sc.quad(x + a * 0.2, y + b * 0.2, x + a * 0.45, y + b * 0.45, h + 0.08, "#8a8a84"); }
};
// art deco tower: three setbacks and a spire
function decoTower(sc: Scene, x: number, y: number, s: number, h: number, col: string, seed: number) {
  const steps = [[0, 1, 0.55], [0.12, 0.76, 0.8], [0.24, 0.52, 1]];
  steps.forEach(([o, w, f], i) => bldg(sc, x + o * s, y + o * s, w * s, w * s, h * f, { wall: col, floor: 0.16, colw: 0.13, lit: 0.08, seed: seed + i, cornice: true, depth: x + y + s + i * 0.001,
    top: i === 2 ? (xx, yy, a, b, hh) => { const { g, P } = sc; const [px, py] = P(xx + a / 2, yy + b / 2, hh), [, ty] = P(xx + a / 2, yy + b / 2, hh + 1.1); g.fillStyle = tint(col, 1.2); g.beginPath(); g.moveTo(px - 4, py); g.lineTo(px, ty); g.lineTo(px + 4, py); g.fill(); g.strokeStyle = "rgba(20,16,12,.5)"; g.stroke(); } : null }));
}
function glassTower(sc: Scene, x: number, y: number, a: number, b: number, h: number, col: string, seed: number) {
  bldg(sc, x, y, a, b, h, { wall: col, glass: true, floor: 0.12, colw: 0.1, lit: 0.3, seed, parapet: false,
    top: (xx, yy, aa, bb, hh) => { const { g, P } = sc; const [px, py] = P(xx + aa / 2, yy + bb / 2, hh), [, ty] = P(xx + aa / 2, yy + bb / 2, hh + 0.7); g.strokeStyle = "#c8ccd0"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px, py); g.lineTo(px, ty); g.stroke(); g.fillStyle = "#e0453a"; g.fillRect(px - 1.2, ty - 1.2, 2.4, 2.4); } });
}
function dome(sc: Scene, x: number, y: number, z: number, r: number, col: string) {
  const { g, P, U } = sc, [cx, cy] = P(x, y, z), rx = r * U;
  const gr = g.createRadialGradient(cx - rx * 0.4, cy - rx * 0.6, 1, cx, cy - rx * 0.2, rx * 1.2);
  gr.addColorStop(0, tint(col, 1.35)); gr.addColorStop(1, tint(col, 0.65));
  g.fillStyle = tint(col, 0.6); g.fillRect(cx - rx * 0.95, cy - rx * 0.25, rx * 1.9, rx * 0.3);
  g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy - rx * 0.25, rx * 0.9, rx * 0.95, 0, Math.PI, 0); g.fill(); g.strokeStyle = "rgba(20,16,12,.5)"; g.stroke();
  g.strokeStyle = "#cfc7b4"; g.lineWidth = 1.3; g.beginPath(); g.moveTo(cx, cy - rx * 1.2); g.lineTo(cx, cy - rx * 1.6); g.stroke();
}
// columned civic front on the left face
function columns(sc: Scene, x: number, y: number, a: number, b: number, h: number, n = 5) {
  const { g, P } = sc;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const [px, py] = P(x + a * t, y + b + 0.06, 0.02), [, ty] = P(x + a * t, y + b + 0.06, h * 0.82); g.fillStyle = "#efe8d8"; g.fillRect(px - 1.6, ty, 3.2, py - ty); g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(px + 0.6, ty, 1, py - ty); }
  sc.poly([P(x - 0.02, y + b + 0.1, h * 0.82), P(x + a + 0.02, y + b + 0.1, h * 0.82), P(x + a / 2, y + b + 0.1, h * 0.82 + 0.25)], "#e6dece", "rgba(20,16,12,.5)");
}

// ---------- the tiles ----------
const BRICK = ["#a35d45", "#8f4f3c", "#b0704f", "#94583f"], STONE = ["#c4b79a", "#b5a888", "#d3c8ae"], DECO = ["#cdbf98", "#bfae86", "#d8cba8", "#b9a27a"], GLASS = ["#6f93b0", "#5f86a6", "#7ea3be", "#86a0b2"];
// a block of buildings filling a rectangle on the ground
function block(sc: Scene, x0: number, y0: number, x1: number, y1: number, kind: string, seed: number) {
  const rnd = RND(seed), w = x1 - x0, d = y1 - y0;
  const cut = (n: number, len: number) => { const out = [0]; for (let i = 1; i < n; i++) out.push((len / n) * i + (rnd() - 0.5) * 0.08); out.push(len); return out; };
  const nx = Math.max(1, Math.round(w / (kind === "tower" ? 0.6 : 0.42))), ny = Math.max(1, Math.round(d / (kind === "tower" ? 0.6 : 0.42)));
  const cx = cut(nx, w), cy = cut(ny, d);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const bx = x0 + cx[i] + 0.02, by = y0 + cy[j] + 0.02, a = cx[i + 1] - cx[i] - 0.04, b = cy[j + 1] - cy[j] - 0.04, s = seed * 17 + i * 5 + j;
    if (kind === "low") bldg(sc, bx, by, a, b, 0.28 + rnd() * 0.3, { wall: BRICK[s % 4], floor: 0.18, store: rnd() < 0.6, seed: s, cornice: true });
    if (kind === "mid") bldg(sc, bx, by, a, b, 0.5 + rnd() * 0.9, { wall: rnd() < 0.6 ? BRICK[s % 4] : STONE[s % 3], floor: 0.18, store: true, seed: s, cornice: true, top: ROOF_STUFF(sc, s) });
    if (kind === "high") bldg(sc, bx, by, a, b, 0.9 + rnd() * 1.6, { wall: rnd() < 0.5 ? STONE[s % 3] : BRICK[s % 4], floor: 0.17, store: true, seed: s, cornice: true, lit: 0.15, top: ROOF_STUFF(sc, s) });
    if (kind === "tower") { const h = 1.4 + rnd() * 1.8; if (rnd() < 0.55) decoTower(sc, bx, by, Math.min(a, b), h * 1.15, DECO[s % 4], s); else bldg(sc, bx, by, a, b, h * 0.7, { wall: STONE[s % 3], floor: 0.16, seed: s, cornice: true, top: ROOF_STUFF(sc, s) }); }
    if (kind === "glass") { const h = 1.9 + rnd() * 2.6; if (rnd() < 0.7) glassTower(sc, bx + 0.04, by + 0.04, a - 0.08, b - 0.08, h, GLASS[s % 4], s); else decoTower(sc, bx, by, Math.min(a, b), h * 0.8, DECO[s % 4], s); }
  }
}
// streets in a grid, returns the blocks between them
function grid(sc: Scene, n: number, opts: { w?: number; road?: string } = {}) {
  const s = GROUND - 0.15, lines = [];
  for (let i = 1; i < n; i++) lines.push(-s + (2 * s * i) / n);
  lines.forEach((at) => { street(sc, "x", at, -s, s, opts.w, opts); street(sc, "y", at, -s, s, opts.w, opts); });
  const edges = [-s, ...lines, s], half = (opts.w || 0.34) / 2 + 0.1, blocks = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) blocks.push([edges[i] + (i ? half : 0), edges[j] + (j ? half : 0), edges[i + 1] - (i < n - 1 ? half : 0), edges[j + 1] - (j < n - 1 ? half : 0), i, j]);
  return blocks;
}
function cityHall(sc: Scene, x: number, y: number, big: boolean) {
  const a = big ? 1.1 : 0.9, b = big ? 0.8 : 0.7, h = big ? 0.75 : 0.55;
  bldg(sc, x, y, a, b, h, { wall: "#ddd3bc", floor: 0.22, colw: 0.16, seed: 3, cornice: true, roof: "#c9bfa8",
    top: (xx, yy, aa, bb, hh) => { columns(sc, xx, yy, aa, bb, hh); dome(sc, xx + aa / 2, yy + bb / 2, hh, big ? 0.38 : 0.3, "#7f9a8a"); } });
  flagpole(sc, x + a + 0.15, y + b + 0.25, 0, 1.1);
}

function drawLevel(sc: Scene, lv: number) {
  const rnd = RND(lv * 101);
  if (lv === 1) {
    slab(sc, "#7a8f56", { seed: 11 });
    street(sc, "x", 0.15, -2.1, 2.1, 0.3, { road: "#7d6a50", walk: "#8f8a6a", lines: false });
    street(sc, "y", -0.2, -2.1, 2.1, 0.3, { road: "#7d6a50", walk: "#8f8a6a", lines: false });
    // main street shops
    bldg(sc, 0.45, -0.65, 0.5, 0.4, 0.42, { wall: "#a35d45", store: true, floor: 0.2, seed: 2, cornice: true });
    bldg(sc, -0.75, 0.5, 0.45, 0.4, 0.36, { wall: "#c9b48c", store: true, floor: 0.18, seed: 4 });
    // church with a steeple
    bldg(sc, -0.95, -0.95, 0.55, 0.38, 0.38, { wall: "#ece4d2", floor: 0.2, seed: 5, top: (x, y, _a, b, h) => { const { g, P } = sc; const [px, py] = P(x + 0.12, y + b / 2, h), [, t1] = P(x + 0.12, y + b / 2, h + 0.35), [, t2] = P(x + 0.12, y + b / 2, h + 0.85); g.fillStyle = "#ece4d2"; g.fillRect(px - 4, t1, 8, py - t1); g.fillStyle = "#4a4440"; g.beginPath(); g.moveTo(px - 5, t1); g.lineTo(px, t2); g.lineTo(px + 5, t1); g.fill(); } });
    [[0.5, 0.55], [1.2, 0.5], [1.3, -0.5], [1.4, -1.4], [0.5, -1.5], [-1.6, 0.6], [-1.6, 1.4], [-0.6, 1.3], [0.6, 1.4], [-1.7, -0.2]].forEach(([x, y], i) => house(sc, x, y, { seed: i + 3 }));
    cyl(sc, 1.55, 1.4, 0.13, 0.7, "#8a8a8a", { top: "#6a6a6a", depth: 3.2 });
    for (let i = 0; i < 14; i++) tree(sc, -2 + rnd() * 4, -2 + rnd() * 4, 0.9 + rnd() * 0.4, i);
    flagpole(sc, -0.2 + 0.25, 0.15 + 0.25);
  }
  if (lv === 2) {
    slab(sc, "#768a54", { seed: 12 });
    const blocks = grid(sc, 3, { w: 0.3 });
    blocks.forEach(([x0, y0, x1, y1, i, j], k) => {
      if (i === 1 && j === 1) { sc.quad(x0, y0, x1, y1, 0.01, "#6f8a50"); cityHall(sc, x0 + 0.05, y0 + 0.05, false); return; }
      if ((i + j) % 2 === 0) block(sc, x0, y0, x1, y1, "low", k + 20);
      else { const n = 2; for (let a = 0; a < n; a++) house(sc, x0 + 0.05 + a * ((x1 - x0) / n), y0 + 0.1, { seed: k * 3 + a }); tree(sc, x0 + 0.3, y1 - 0.15, 0.9, k); }
    });
  }
  if (lv === 3) {
    slab(sc, "#6b6a62", { seed: 13, side: "#4d463c", speckle: false });
    const blocks = grid(sc, 3, { w: 0.32 });
    blocks.forEach(([x0, y0, x1, y1, i, j], k) => {
      if (i === 1 && j === 1) { sc.quad(x0, y0, x1, y1, 0.01, "#7d9658"); cityHall(sc, x0 + 0.02, y0 + 0.02, true); tree(sc, x1 - 0.15, y1 - 0.1, 0.8, 1); return; }
      block(sc, x0, y0, x1, y1, (i + j) % 2 ? "mid" : "high", k + 40);
    });
    car(sc, -0.6, 0.62, "x", "#2a3a5a"); car(sc, 0.62, -0.2, "y", "#6a2a22");
  }
  if (lv === 4) {
    slab(sc, "#5f5f5c", { seed: 14, side: "#48423a", speckle: false });
    const blocks = grid(sc, 3, { w: 0.32 });
    blocks.forEach(([x0, y0, x1, y1, i, j], k) => {
      if (i === 1 && j === 1) { decoTower(sc, x0 + 0.02, y0 + 0.02, Math.min(x1 - x0, y1 - y0) - 0.04, 4.3, "#d6c7a0", 77); return; }
      block(sc, x0, y0, x1, y1, (i + j) % 2 ? "high" : "tower", k + 60);
    });
    car(sc, -0.55, 0.62, "x", "#1f2c44"); car(sc, 0.62, 0.9, "y", "#8a6a2a"); car(sc, 0.2, -0.62, "x", "#4a2a24");
  }
  if (lv === 5) {
    slab(sc, "#585a5e", { seed: 15, side: "#44403a", speckle: false });
    const blocks = grid(sc, 3, { w: 0.34, road: "#2e3034" });
    blocks.forEach(([x0, y0, x1, y1, i, j], k) => {
      // 1930s megacity: the tallest deco towers. glass towers come with later start dates
      if (i === 1 && j === 1) { decoTower(sc, x0 + 0.02, y0 + 0.02, Math.min(x1 - x0, y1 - y0) - 0.04, 5.4, "#d9cba6", 99); return; }
      block(sc, x0, y0, x1, y1, "tower", k + 80);
    });
    car(sc, -0.5, 0.62, "x", "#c8c0b0"); car(sc, 0.62, 0.3, "y", "#2a4a6a"); car(sc, 0.9, -0.62, "x", "#8a2a22");
  }
}

function drawBuilding(sc: Scene, id: string) {
  const rnd = RND(id.length * 977 + id.charCodeAt(0));
  const { g, P, U } = sc;
  if (id === "suburb") {
    slab(sc, "#7d9258", { seed: 21 });
    street(sc, "x", 0, -2.1, 2.1, 0.28, { lines: false });
    street(sc, "y", 0.9, -2.1, -0.2, 0.24, { lines: false });
    [[-1.8, -1.1], [-1, -1.1], [-0.2, -1.1], [1.2, -1.1], [-1.8, 0.35], [-1, 0.35], [-0.2, 0.35], [0.6, 0.35], [1.4, 0.35], [-1.4, 1.3], [-0.4, 1.3], [0.6, 1.3], [1.5, 1.3]].forEach(([x, y], i) => {
      house(sc, x, y, { seed: i + 40 });
      fence(sc, [[x - 0.1, y + 0.6], [x + 0.65, y + 0.6]]);
      tree(sc, x + 0.7, y + 0.15, 0.75, i + 9);
    });
    car(sc, -0.6, -0.08, "x", "#6a2a22"); car(sc, 1.1, -0.08, "x", "#2a4a3a");
  }
  if (id === "industry") {
    slab(sc, "#6f6a58", { seed: 22, side: "#4d463a" });
    sc.quad(-2.1, 1.25, 2.1, 1.65, 0.005, "#57504a");
    for (let i = 0; i < 2; i++) { g.strokeStyle = "#2a2622"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(...P(-2.1, 1.38 + i * 0.14, 0.01)); g.lineTo(...P(2.1, 1.38 + i * 0.14, 0.01)); g.stroke(); }
    // sawtooth factory hall
    bldg(sc, -1.9, -1.6, 2.4, 1.7, 0.6, { wall: "#9a5a42", floor: 0.3, colw: 0.3, seed: 5, parapet: false, roof: "#6a5a4a",
      top: (x, y, a, b, h) => { for (let i = 0; i < 6; i++) { const x0 = x + (a / 6) * i, x1 = x0 + a / 6; sc.poly([P(x0, y + b, h), P(x0, y, h), P(x1, y, h + 0.25), P(x1, y + b, h + 0.25)], "#7a6a58", "rgba(20,16,12,.5)"); sc.poly([P(x1, y, h), P(x1, y + b, h), P(x1, y + b, h + 0.25), P(x1, y, h + 0.25)], "#9ab4c4", "rgba(20,16,12,.5)"); } } });
    cyl(sc, 0.9, -1.4, 0.13, 2.6, "#8f4a36", { bands: "#e8e0d0", hollow: true, depth: -0.3 }); smokeAt(sc, 0.9, -1.4, 2.6);
    cyl(sc, 1.35, -0.9, 0.11, 2.1, "#8f4a36", { bands: "#e8e0d0", hollow: true, depth: 0.5 }); smokeAt(sc, 1.35, -0.9, 2.1);
    cyl(sc, 1.2, 0.5, 0.32, 0.55, "#8a8c88", { depth: 1.7 }); cyl(sc, 1.75, 0.15, 0.28, 0.5, "#8a8c88", { depth: 1.9 });
    bldg(sc, -1.8, 0.4, 1.2, 0.6, 0.38, { wall: "#7a7262", win: false, seed: 9 });
    for (let i = 0; i < 3; i++) bldg(sc, -0.3 + i * 0.5, 1.3, 0.4, 0.2, 0.18, { wall: ["#6a3a2a", "#3a4a5a", "#5a5a3a"][i], win: false, parapet: false, shadow: 0.15 });
  }
  if (id === "port") {
    slab(sc, "#706a5a", { seed: 23, side: "#4d463a", speckle: false });
    // water on the right half
    const wg = g.createLinearGradient(...P(0.2, -2.2), ...P(2.2, 2.2)); wg.addColorStop(0, "#2d4a5e"); wg.addColorStop(1, "#1d3446");
    sc.poly([P(0.3, -2.2), P(2.2, -2.2), P(2.2, 2.2), P(0.3, 2.2)], wg);
    g.strokeStyle = "rgba(180,210,230,.2)"; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(...P(0.5, -2 + i * 0.55)); g.lineTo(...P(2.1, -2 + i * 0.55)); g.stroke(); }
    sc.quad(0.3, -0.25, 1.9, 0.15, 0.04, "#6a5a46", "rgba(0,0,0,.4)"); // pier
    sc.quad(0.3, 1.0, 1.7, 1.35, 0.04, "#6a5a46", "rgba(0,0,0,.4)");
    bldg(sc, -1.9, -1.8, 1.4, 0.9, 0.55, { wall: "#8a7a62", win: false, seed: 3, roof: "#6a6052" });
    bldg(sc, -1.9, -0.4, 1.2, 1.0, 0.5, { wall: "#7a6a52", win: false, seed: 4, roof: "#5a5246" });
    bldg(sc, -1.7, 1.0, 1.1, 0.8, 0.45, { wall: "#9a7a5a", win: false, seed: 6 });
    // ship
    sc.add(3, () => { const pts = [P(0.8, 0.45), P(2.05, 0.45), P(2.15, 0.65), P(2.05, 0.85), P(0.8, 0.85)]; sc.poly(pts.map(([x, y]) => [x, y]), "#2a2a30"); sc.poly(pts.map(([x, y]) => [x, y - 0.2 * U]), "#3a3a42", "rgba(0,0,0,.5)"); });
    bldg(sc, 1.7, 0.5, 0.3, 0.3, 0.45, { wall: "#e6dece", seed: 8, depth: 3.1 });
    cyl(sc, 1.5, 0.65, 0.05, 0.62, "#b3322a", { depth: 3.2, top: "#1a1a1a" });
    // gantry crane
    sc.add(1.2, () => { g.strokeStyle = "#c08a3a"; g.lineWidth = 2.2; const a = P(0.5, -0.5, 0), b = P(0.5, -0.5, 1.6), c = P(1.7, -0.5, 1.6); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.stroke(); g.lineWidth = 1; g.beginPath(); g.moveTo(...P(1.4, -0.5, 1.6)); g.lineTo(...P(1.4, -0.5, 0.8)); g.stroke(); g.fillStyle = "#c08a3a"; const [px, py] = P(1.4, -0.5, 0.8); g.fillRect(px - 4, py, 8, 5); });
  }
  if (id === "rail") {
    slab(sc, "#6f6a58", { seed: 24, side: "#4d463a" });
    for (let i = 0; i < 5; i++) {
      const y = -1.6 + i * 0.42;
      sc.quad(-2.1, y - 0.1, 2.1, y + 0.1, 0.005, "#5a5248");
      g.strokeStyle = "#8a8478"; g.lineWidth = 1; [-0.04, 0.04].forEach((o) => { g.beginPath(); g.moveTo(...P(-2.1, y + o, 0.01)); g.lineTo(...P(2.1, y + o, 0.01)); g.stroke(); });
      const cols = ["#7a3a2a", "#3a4a5a", "#5a5a3a", "#6a4a2a", "#2f3a3a"];
      for (let c = 0; c < 4; c++) if (rnd() < 0.7) bldg(sc, -1.9 + c * 0.75 + rnd() * 0.2, y - 0.08, 0.6, 0.16, 0.2, { wall: cols[(i + c) % 5], win: false, parapet: false, shadow: 0.15 });
    }
    // roundhouse and station
    bldg(sc, -1.9, 0.75, 1.6, 0.9, 0.5, { wall: "#9a5a42", floor: 0.25, colw: 0.32, seed: 2, cornice: true });
    bldg(sc, 0.4, 0.8, 1.3, 0.7, 0.62, { wall: "#c4b79a", floor: 0.24, seed: 3, cornice: true, store: true, top: (x, y, _a, _b, h) => waterTank(sc, x + 0.3, y + 0.2, h) });
    cyl(sc, 1.9, 1.85, 0.1, 0.9, "#6a6a6a", { depth: 4 });
  }
  if (id === "university") {
    slab(sc, "#7a9058", { seed: 25 });
    sc.quad(-0.9, -0.7, 0.9, 0.9, 0.006, "#86a062");
    g.strokeStyle = "#cfc5ab"; g.lineWidth = 3; g.beginPath(); g.moveTo(...P(-0.9, 0.1, 0.01)); g.lineTo(...P(0.9, 0.1, 0.01)); g.moveTo(...P(0, -0.7, 0.01)); g.lineTo(...P(0, 0.9, 0.01)); g.stroke();
    bldg(sc, -1.9, -1.9, 2.6, 0.75, 0.65, { wall: "#c4b294", floor: 0.22, seed: 7, cornice: true, roof: "#5a5550", top: (x, y, a, b, h) => { const [px, py] = P(x + a * 0.5, y + b * 0.5, h), [, t1] = P(x + a * 0.5, y + b * 0.5, h + 0.6), [, t2] = P(x + a * 0.5, y + b * 0.5, h + 1.05); g.fillStyle = "#c4b294"; g.fillRect(px - 6, t1, 12, py - t1); g.fillStyle = "#e9e1cc"; g.beginPath(); g.arc(px, t1 + 7, 3.5, 0, 7); g.fill(); g.fillStyle = "#4a4a48"; g.beginPath(); g.moveTo(px - 7, t1); g.lineTo(px, t2); g.lineTo(px + 7, t1); g.fill(); } });
    bldg(sc, 1.1, -1.4, 0.75, 2.2, 0.55, { wall: "#b9a688", floor: 0.22, seed: 8, cornice: true, roof: "#5a5550" });
    bldg(sc, -1.9, -0.6, 0.75, 2.0, 0.5, { wall: "#c4b294", floor: 0.22, seed: 9, cornice: true, roof: "#5a5550" });
    bldg(sc, -0.6, 1.2, 1.5, 0.7, 0.5, { wall: "#ddd3bc", floor: 0.22, seed: 10, top: (x, y, a, b, h) => columns(sc, x, y, a, b, h, 6) });
    [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.6], [0.6, 0.6], [1.9, 1.7], [-1.9, 1.7]].forEach(([x, y], i) => tree(sc, x, y, 1, i + 70));
  }
  if (id === "military") {
    slab(sc, "#7d8a5a", { seed: 26 });
    sc.quad(-0.3, -0.3, 1.9, 1.9, 0.005, "#a89c7a");
    for (let i = 0; i < 4; i++) bldg(sc, -1.9, -1.9 + i * 0.55, 1.3, 0.35, 0.28, { wall: "#6f7556", floor: 0.2, colw: 0.18, seed: i, roof: "#545a44" });
    bldg(sc, 0.2, -1.8, 1.4, 0.9, 0.42, { wall: "#8a8466", floor: 0.22, seed: 7, cornice: true });
    flagpole(sc, 0.8, 0.8, 0, 1.3);
    for (let i = 0; i < 3; i++) bldg(sc, -0.1 + i * 0.6, 1.3, 0.35, 0.22, 0.14, { wall: "#545c3e", win: false, parapet: false, shadow: 0.15 });
    fence(sc, [[-2.1, 2.1], [2.1, 2.1], [2.1, -2.1]], "#a8a8a0");
    sc.add(4, () => { const [px, py] = P(1.9, 1.9, 0), [, ty] = P(1.9, 1.9, 0.9); g.strokeStyle = "#4a3a2a"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(px - 4, py); g.lineTo(px - 2, ty); g.moveTo(px + 4, py); g.lineTo(px + 2, ty); g.stroke(); g.fillStyle = "#5a4a3a"; g.fillRect(px - 6, ty - 7, 12, 7); });
  }
  if (id === "airfield" || id === "airport") {
    slab(sc, "#7f8f5a", { seed: 27 });
    const jet = id === "airport";
    sc.quad(-2.1, -0.55, 2.1, jet ? 0.25 : 0.1, 0.006, "#4a4a4c");
    if (jet) sc.quad(-1.4, -2.1, -0.8, 2.1, 0.007, "#4a4a4c");
    g.strokeStyle = "rgba(240,235,220,.7)"; g.lineWidth = 1.4; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(...P(-2, jet ? -0.15 : -0.22, 0.01)); g.lineTo(...P(2, jet ? -0.15 : -0.22, 0.01)); g.stroke(); g.setLineDash([]);
    // hangar with a curved roof
    sc.boxShadow(-1.9, 0.6, 1.3, 1.0, 0.7);
    sc.add(0.5, () => { const x = -1.9, y = 0.6, a = 1.3, b = 1.0, h = 0.4; sc.poly([P(x, y + b), P(x + a, y + b), P(x + a, y + b, h), P(x, y + b, h)], "#8a8678"); sc.poly([P(x + a, y), P(x + a, y + b), P(x + a, y + b, h), P(x + a, y, h)], "#6a675c");
      const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(P(x + a * 0, y + b * t, h + Math.sin(t * Math.PI) * 0.32)); } const pts2 = pts.map((_, i) => P(x + a, y + b * (i / 10), h + Math.sin((i / 10) * Math.PI) * 0.32)).reverse();
      sc.poly([...pts, ...pts2], "#9a968a", "rgba(20,16,12,.5)"); sc.poly([P(x + a * 0.15, y + b, 0), P(x + a * 0.85, y + b, 0), P(x + a * 0.85, y + b, h * 0.9), P(x + a * 0.15, y + b, h * 0.9)], "#2a2a2c"); });
    bldg(sc, 0.6, 0.8, jet ? 1.3 : 0.5, jet ? 0.8 : 0.5, jet ? 0.55 : 0.4, { wall: jet ? "#d8d4ca" : "#d8cfb8", floor: 0.18, seed: 4, glass: jet, top: (x, y, a, b, h) => { const cx = x + a * 0.8, cy = y + b * 0.2; bldg(sc, cx - 0.12, cy - 0.12, 0.24, 0.24, h + 0.5, { wall: "#e0d8c8", glass: true, floor: 0.5, seed: 6, depth: 99 }); } });
    // planes on the apron
    const plane = (x: number, y: number, s: number) => sc.add(x + y + 1, () => { const [px, py] = P(x, y, 0.06); g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(px + 4, py + 4, 12 * s, 4 * s, -0.5, 0, 7); g.fill(); g.fillStyle = "#e6e2d6"; g.beginPath(); g.ellipse(px, py, 13 * s, 3 * s, -0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(px - 1, py, 3 * s, 11 * s, 0.6, 0, 7); g.fill(); g.fillStyle = "#b3322a"; g.fillRect(px - 9 * s, py + 2 * s, 3 * s, 2 * s); });
    plane(-0.8, -0.2, jet ? 1.5 : 1); plane(1.2, 1.9, jet ? 1.3 : 0.9);
  }
  if (id === "hospital") {
    slab(sc, "#7d9258", { seed: 28 });
    sc.quad(0.6, 0.9, 2.1, 2.1, 0.006, "#4a4a4c");
    bldg(sc, -1.5, -1.5, 2.2, 0.9, 1.3, { wall: "#e8e2d4", floor: 0.2, colw: 0.15, seed: 4, cornice: true, roof: "#d6d0c2" });
    bldg(sc, -0.9, -0.6, 0.9, 1.4, 1.0, { wall: "#dcd6c8", floor: 0.2, colw: 0.15, seed: 5, cornice: true, roof: "#d6d0c2",
      top: (x, y, a, b, h) => { const [cx, cy] = P(x + a / 2, y + b / 2, h); g.fillStyle = "#c33a2e"; g.save(); g.translate(cx, cy); g.transform(1, 0.5, -1, 0.5, 0, 0); g.fillRect(-4, -11, 8, 22); g.fillRect(-11, -4, 22, 8); g.restore(); } });
    car(sc, 1.0, 1.3, "x", "#e8e4dc"); car(sc, 1.5, 1.6, "x", "#2a3a5a");
    [[-1.9, 1.2], [-1.2, 1.7], [1.6, -1.6], [1.8, -0.6]].forEach(([x, y], i) => tree(sc, x, y, 1, i + 80));
  }
  if (id === "police") {
    slab(sc, "#7a8a5a", { seed: 29 });
    sc.quad(-2.1, 0.9, 2.1, 1.3, 0.006, "#4a4a4c");
    bldg(sc, -1.4, -1.4, 2.2, 1.3, 0.75, { wall: "#a8a49a", floor: 0.22, seed: 7, cornice: true, top: (x, y, a, b, h) => { columns(sc, x, y, a, b, h, 6); } });
    flagpole(sc, 1.05, 0.15, 0, 1.2);
    car(sc, -1.2, 1.0, "x", "#1f2a3c"); car(sc, -0.4, 1.0, "x", "#1f2a3c"); car(sc, 0.6, 1.0, "x", "#e8e4dc");
    [[1.6, -1.6], [1.8, -0.4], [-1.9, 1.8], [1.8, 1.8]].forEach(([x, y], i) => tree(sc, x, y, 1, i + 90));
  }
  if (id === "power") {
    slab(sc, "#6a6656", { seed: 30, side: "#4d463a" });
    sc.add(-2, () => { [[-1.6, 1.2], [-0.9, 1.6]].forEach(([x, y]) => { const [px, py] = P(x, y); g.fillStyle = "#1e1c1a"; g.beginPath(); g.ellipse(px, py, 26, 11, 0, 0, 7); g.fill(); g.fillStyle = "#2c2a27"; g.beginPath(); g.ellipse(px - 3, py - 4, 16, 6, 0, 0, 7); g.fill(); }); });
    bldg(sc, -1.6, -1.6, 2.0, 1.4, 1.1, { wall: "#9a5a42", floor: 0.35, colw: 0.28, seed: 3, cornice: true, roof: "#6a5040" });
    [[-1.3, -1.75], [-0.7, -1.75], [-0.1, -1.75]].forEach(([x, y], i) => { cyl(sc, x, y, 0.12, 3.0, "#7a4a36", { bands: "#e8e0d0", hollow: true, depth: -1 + i * 0.01 }); smokeAt(sc, x, y, 3.0); });
    // transmission towers
    [[1.1, -0.8], [1.6, 0.6], [1.9, 1.9]].forEach(([x, y]) => sc.add(x + y, () => { const [px, py] = P(x, y), [, ty] = P(x, y, 1.4); g.strokeStyle = "#8a8a8a"; g.lineWidth = 1; g.beginPath(); g.moveTo(px - 5, py); g.lineTo(px, ty); g.lineTo(px + 5, py); g.moveTo(px - 8, ty + 6); g.lineTo(px + 8, ty + 6); g.moveTo(px - 6, ty + 13); g.lineTo(px + 6, ty + 13); g.stroke(); }));
    sc.add(5, () => { g.strokeStyle = "rgba(40,40,40,.6)"; g.lineWidth = 0.7; g.beginPath(); g.moveTo(...P(1.1, -0.8, 1.27)); g.quadraticCurveTo(...P(1.4, 0, 1.0), ...P(1.6, 0.6, 1.27)); g.quadraticCurveTo(...P(1.8, 1.3, 1.0), ...P(1.9, 1.9, 1.27)); g.stroke(); });
  }
  if (id === "stadium") {
    slab(sc, "#7d9258", { seed: 31 });
    sc.add(0, () => {
      const [cx, cy] = P(0, 0), rx = 2.6 * U * 0.866 * 0.75, ry = 1.5 * U * 0.75, h = 0.55 * U;
      g.fillStyle = "rgba(10,14,18,.3)"; g.beginPath(); g.ellipse(cx + 12, cy + 6, rx, ry, 0, 0, 7); g.fill();
      const og = g.createLinearGradient(cx - rx, 0, cx + rx, 0); og.addColorStop(0, "#b9ae94"); og.addColorStop(1, "#7a7262");
      g.fillStyle = og; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI); g.lineTo(cx - rx, cy - h); g.ellipse(cx, cy - h, rx, ry, 0, Math.PI, 0, true); g.closePath(); g.fill(); g.strokeStyle = "rgba(20,16,12,.5)"; g.stroke();
      for (let i = 1; i < 4; i++) { g.strokeStyle = "rgba(0,0,0,.15)"; g.beginPath(); g.ellipse(cx, cy - h * (i / 4), rx, ry, 0, 0.1, Math.PI - 0.1); g.stroke(); }
      g.fillStyle = "#9a9080"; g.beginPath(); g.ellipse(cx, cy - h, rx, ry, 0, 0, 7); g.fill();
      for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#8a8070" : "#a89e8a"; g.beginPath(); g.ellipse(cx, cy - h + i * 2.5, rx * (0.92 - i * 0.07), ry * (0.92 - i * 0.07), 0, 0, 7); g.fill(); }
      g.fillStyle = "#5f8f4a"; g.beginPath(); g.ellipse(cx, cy - h + 10, rx * 0.6, ry * 0.58, 0, 0, 7); g.fill();
      g.strokeStyle = "rgba(240,240,230,.7)"; g.lineWidth = 1; g.strokeRect(cx - rx * 0.4, cy - h + 10 - ry * 0.3, rx * 0.8, ry * 0.6); g.beginPath(); g.moveTo(cx, cy - h + 10 - ry * 0.3); g.lineTo(cx, cy - h + 10 + ry * 0.3); g.stroke();
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx2, sy2]) => { const px = cx + sx2 * rx * 0.95, py = cy - h + sy2 * ry * 0.95; g.strokeStyle = "#5a5a5a"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 36); g.stroke(); g.fillStyle = "#f0e8c8"; g.fillRect(px - 5, py - 40, 10, 5); });
    });
  }
  if (id === "farm") {
    slab(sc, "#8a8a50", { seed: 32, side: "#5d4a32" });
    // gambrel barn
    sc.boxShadow(0.4, 0.5, 0.8, 0.6, 0.8);
    sc.add(1.3, () => { const x = 0.4, y = 0.5, a = 0.8, b = 0.6, h = 0.42, wall = "#9a3428";
      sc.poly([P(x, y + b), P(x + a, y + b), P(x + a, y + b, h), P(x, y + b, h)], wall, "rgba(20,16,12,.5)");
      sc.poly([P(x + a, y), P(x + a, y + b), P(x + a, y + b, h), P(x + a, y + b * 0.82, h + 0.22), P(x + a, y + b / 2, h + 0.32), P(x + a, y + b * 0.18, h + 0.22), P(x + a, y, h)], tint(wall, 0.72), "rgba(20,16,12,.5)");
      sc.poly([P(x, y + b, h), P(x + a, y + b, h), P(x + a, y + b * 0.82, h + 0.22), P(x, y + b * 0.82, h + 0.22)], "#4a3a32", "rgba(20,16,12,.5)");
      sc.poly([P(x, y + b * 0.82, h + 0.22), P(x + a, y + b * 0.82, h + 0.22), P(x + a, y + b / 2, h + 0.32), P(x, y + b / 2, h + 0.32)], "#5a4a40", "rgba(20,16,12,.5)");
      g.strokeStyle = "#f0e8d8"; g.lineWidth = 1.2; const d0 = P(x + a * 0.35, y + b, 0), d1 = P(x + a * 0.65, y + b, 0.3); g.strokeRect(d0[0], d1[1], d1[0] - d0[0], d0[1] - d1[1] - (d1[0] - d0[0]) * 0.29); });
    cyl(sc, 1.55, 0.6, 0.18, 0.95, "#c4c0b4", { dome: "#8a8e92", depth: 2.2 });
    house(sc, 1.2, 1.4, { seed: 5, wall: "#ece4d2" });
    for (let i = 0; i < 4; i++) tree(sc, 0.25 + i * 0.4, 1.95, 0.85, i + 60);
    fence(sc, [[0.2, 0.2], [1.95, 0.2], [1.95, 1.95]], "#d8ccaa");
  }
  if (id === "park") {
    slab(sc, "#6f9250", { seed: 33 });
    g.strokeStyle = "#cfc5a8"; g.lineWidth = 3.2; g.beginPath(); g.moveTo(...P(-2.2, -0.3, 0.01)); g.bezierCurveTo(...P(-0.6, -1.4, 0.01), ...P(0.4, 1.2, 0.01), ...P(2.2, 0.4, 0.01)); g.stroke();
    g.beginPath(); g.moveTo(...P(-0.4, -2.2, 0.01)); g.bezierCurveTo(...P(0, -0.6, 0.01), ...P(-0.8, 0.8, 0.01), ...P(-0.2, 2.2, 0.01)); g.stroke();
    sc.add(-3, () => { const [px, py] = P(0.9, -0.9); const pg = g.createRadialGradient(px - 8, py - 4, 2, px, py, 40); pg.addColorStop(0, "#5a86a4"); pg.addColorStop(1, "#2f5068"); g.fillStyle = "#cfc5a8"; g.beginPath(); g.ellipse(px, py, 44, 21, 0, 0, 7); g.fill(); g.fillStyle = pg; g.beginPath(); g.ellipse(px, py, 40, 18, 0, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.ellipse(px - 10, py - 5, 14, 3, 0, 0, 7); g.fill(); });
    // gazebo
    sc.add(0.6, () => { const [px, py] = P(-1.1, 1.0, 0), [, t] = P(-1.1, 1.0, 0.35), [, t2] = P(-1.1, 1.0, 0.6); g.fillStyle = "#e8e0cc"; g.beginPath(); g.ellipse(px, py, 15, 7, 0, 0, 7); g.fill(); g.strokeStyle = "#e8e0cc"; g.lineWidth = 1.6; [-12, -5, 5, 12].forEach((dx) => { g.beginPath(); g.moveTo(px + dx, py); g.lineTo(px + dx, t); g.stroke(); }); g.fillStyle = "#7a4a3a"; g.beginPath(); g.moveTo(px - 17, t); g.lineTo(px, t2 - 6); g.lineTo(px + 17, t); g.closePath(); g.fill(); });
    for (let i = 0; i < 30; i++) { const x = -2 + rnd() * 4, y = -2 + rnd() * 4; if (Math.hypot(x - 0.9, y + 0.9) < 1.1) continue; tree(sc, x, y, 0.9 + rnd() * 0.5, i + 100); }
  }
  if (id === "mine") {
    slab(sc, "#8a7a5a", { seed: 34, side: "#5d4a32" });
    sc.add(-3, () => { const [px, py] = P(-0.5, -0.4); ["#7a6a4e", "#6a5a42", "#5a4b36", "#4a3e2c", "#3a3024"].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.ellipse(px + i * 2, py + i * 3, 78 - i * 14, 40 - i * 7, 0, 0, 7); g.fill(); g.strokeStyle = "rgba(255,240,210,.12)"; g.stroke(); }); });
    [[1.3, -1.3], [1.6, -0.4]].forEach(([x, y], i) => sc.add(x + y, () => { const [px, py] = P(x, y); g.fillStyle = i ? "#9a8a6a" : "#7a7266"; g.beginPath(); g.moveTo(px - 26, py); g.quadraticCurveTo(px, py - 30, px + 26, py); g.fill(); g.fillStyle = "rgba(255,255,255,.1)"; g.beginPath(); g.moveTo(px - 20, py - 2); g.quadraticCurveTo(px - 6, py - 26, px, py - 22); g.fill(); }));
    // headframe
    sc.add(2.2, () => { const [px, py] = P(1.0, 1.0), [, ty] = P(1.0, 1.0, 1.5); g.strokeStyle = "#3a2e24"; g.lineWidth = 2; g.beginPath(); g.moveTo(px - 10, py); g.lineTo(px - 3, ty); g.lineTo(px + 3, ty); g.lineTo(px + 10, py); g.moveTo(px - 8, py - 12); g.lineTo(px + 8, py - 12); g.moveTo(px - 6, py - 30); g.lineTo(px + 6, py - 30); g.stroke(); g.fillStyle = "#3a2e24"; g.beginPath(); g.arc(px, ty, 5, 0, 7); g.fill(); });
    bldg(sc, 0.2, 1.3, 0.7, 0.5, 0.35, { wall: "#7a6a58", win: false, seed: 3 });
    bldg(sc, -1.6, 1.4, 0.5, 0.3, 0.16, { wall: "#6a5a3a", win: false, parapet: false, shadow: 0.15 });
  }
  if (id === "bunker") {
    // concrete pillboxes along a zigzag trench, behind wire
    slab(sc, "#7a7462", { seed: 40 });
    g.strokeStyle = "#4a3e2c"; g.lineWidth = 5; g.beginPath(); g.moveTo(...P(-2, 0.9, 0.01)); [[-1.2, 0.3], [-0.4, 0.9], [0.4, 0.3], [1.2, 0.9], [2, 0.3]].forEach(([x, y]) => g.lineTo(...P(x, y, 0.01))); g.stroke();
    g.strokeStyle = "#2c2418"; g.lineWidth = 2; g.stroke();
    [[-1.5, -0.6], [0, -0.9], [1.4, -0.5]].forEach(([x, y], i) => {
      sc.boxShadow(x, y, 0.7, 0.6, 0.35, 0.3);
      sc.add(x + y + 1, () => {
        sc.poly([P(x, y + 0.6), P(x + 0.7, y + 0.6), P(x + 0.62, y + 0.55, 0.32), P(x + 0.08, y + 0.55, 0.32)], "#a8a394", "rgba(20,16,12,.5)");
        sc.poly([P(x + 0.7, y), P(x + 0.7, y + 0.6), P(x + 0.62, y + 0.55, 0.32), P(x + 0.62, y + 0.05, 0.32)], "#7e7a6e", "rgba(20,16,12,.5)");
        sc.quad(x + 0.08, y + 0.05, x + 0.62, y + 0.55, 0.32, "#bdb8a8", "rgba(20,16,12,.5)");
        sc.poly([P(x + 0.15, y + 0.6, 0.12), P(x + 0.55, y + 0.6, 0.12), P(x + 0.55, y + 0.6, 0.18), P(x + 0.15, y + 0.6, 0.18)], "#1a1814");
        if (i === 1) flagpole(sc, x + 0.35, y + 0.3, 0.32, 0.6);
      });
    });
    g.strokeStyle = "rgba(60,50,40,.8)"; g.lineWidth = 0.8;
    for (let i = 0; i < 9; i++) { const x = -2 + i * 0.5; g.beginPath(); g.moveTo(...P(x, 1.6, 0)); g.lineTo(...P(x, 1.6, 0.2)); g.stroke(); }
    g.beginPath(); g.moveTo(...P(-2, 1.6, 0.16)); g.lineTo(...P(2, 1.6, 0.16)); g.moveTo(...P(-2, 1.6, 0.08)); g.lineTo(...P(2, 1.6, 0.08)); g.stroke();
  }
  if (id === "coastal_battery") {
    slab(sc, "#7a7462", { seed: 41 });
    const wg = g.createLinearGradient(...P(0.6, -2.2), ...P(2.2, 2.2)); wg.addColorStop(0, "#2d4a5e"); wg.addColorStop(1, "#1d3446");
    sc.poly([P(0.8, -2.2), P(2.2, -2.2), P(2.2, 2.2), P(0.8, 2.2)], wg);
    [[-1.2, -1.2], [-1.0, 0.6]].forEach(([x, y]) => {
      sc.add(x + y + 1, () => {
        const [cx, cy] = P(x + 0.5, y + 0.5, 0.25);
        g.fillStyle = "#9c978a"; g.beginPath(); g.ellipse(cx, cy + 6, 34, 16, 0, 0, 7); g.fill(); g.strokeStyle = "rgba(20,16,12,.5)"; g.stroke();
        g.fillStyle = "#b5b0a2"; g.beginPath(); g.ellipse(cx, cy, 30, 13, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = "#5a5a52"; g.fillRect(cx - 9, cy - 9, 18, 10);
        g.strokeStyle = "#2a2a26"; g.lineWidth = 4.5; g.beginPath(); g.moveTo(cx, cy - 5); g.lineTo(...P(x + 1.9, y + 0.1, 0.55)); g.stroke();
      });
    });
    bldg(sc, -1.9, 1.5, 0.9, 0.5, 0.3, { wall: "#8a8676", win: false, seed: 4 });
    flagpole(sc, -0.3, 1.7, 0, 1.1);
  }
  if (id === "steel_mill") {
    slab(sc, "#6a6456", { seed: 42, side: "#4d463a" });
    bldg(sc, -1.9, -1.2, 2.2, 1.3, 0.75, { wall: "#7a4a36", floor: 0.35, colw: 0.3, seed: 6, roof: "#4a3a30" });
    cyl(sc, 0.8, -1.4, 0.42, 1.9, "#5a5048", { bands: "#8a7a6a", depth: 0.2, top: "#2a2420" }); smokeAt(sc, 0.8, -1.4, 1.9);
    cyl(sc, 1.6, -0.7, 0.36, 1.6, "#5a5048", { bands: "#8a7a6a", depth: 1.3, top: "#2a2420" }); smokeAt(sc, 1.6, -0.7, 1.6);
    cyl(sc, 1.5, 0.9, 0.12, 2.8, "#8f4a36", { bands: "#e8e0d0", hollow: true, depth: 2.6 }); smokeAt(sc, 1.5, 0.9, 2.8);
    sc.add(3, () => { const [px, py] = P(0.3, 1.2, 0.1); g.fillStyle = "#e0702a"; g.beginPath(); g.ellipse(px, py, 16, 6, 0, 0, 7); g.fill(); g.fillStyle = "rgba(255,190,90,.6)"; g.beginPath(); g.ellipse(px, py - 1, 9, 3, 0, 0, 7); g.fill(); });
  }
  if (id === "shipyard") {
    slab(sc, "#706a5a", { seed: 43, side: "#4d463a", speckle: false });
    const wg = g.createLinearGradient(...P(0.2, -2.2), ...P(2.2, 2.2)); wg.addColorStop(0, "#2d4a5e"); wg.addColorStop(1, "#1d3446");
    sc.poly([P(1.0, -2.2), P(2.2, -2.2), P(2.2, 2.2), P(1.0, 2.2)], wg);
    sc.quad(-0.6, -1.0, 1.3, 0.6, 0.02, "#5a5248");
    // a hull on the slipway
    sc.add(1.5, () => { const pts: Pt[] = [P(-0.4, -0.4, 0.05), P(1.4, -0.4, 0.05), P(1.7, -0.15, 0.05), P(1.4, 0.1, 0.05), P(-0.4, 0.1, 0.05)]; sc.poly(pts.map(([x, y]) => [x, y - 14] as Pt), "#3a3a42", "rgba(0,0,0,.5)"); sc.poly(pts, "#2a2a30"); });
    sc.add(2.5, () => { g.strokeStyle = "#c08a3a"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(...P(-0.9, 0.9, 0)); g.lineTo(...P(-0.9, 0.9, 2.2)); g.lineTo(...P(0.9, -0.2, 2.2)); g.stroke(); g.lineWidth = 1; g.beginPath(); g.moveTo(...P(0.5, 0.05, 2.2)); g.lineTo(...P(0.5, 0.05, 1.0)); g.stroke(); });
    bldg(sc, -1.9, -1.9, 1.2, 0.8, 0.55, { wall: "#8a7a62", floor: 0.3, seed: 5, roof: "#6a6052" });
    bldg(sc, -1.9, 1.1, 1.0, 0.7, 0.45, { wall: "#9a7a5a", win: false, seed: 6 });
  }
  if (id === "research_lab" || id === "nuclear_center") {
    const nuke = id === "nuclear_center";
    slab(sc, "#7d9258", { seed: nuke ? 45 : 44 });
    sc.quad(-1.2, 0.9, 1.6, 1.3, 0.006, "#4a4a4c");
    bldg(sc, -1.7, -1.6, 2.0, 1.0, 0.7, { wall: "#e2ddd0", floor: 0.22, colw: 0.15, seed: 8, cornice: true, roof: "#c9c3b4" });
    if (nuke) {
      cyl(sc, 1.1, -0.6, 0.6, 0.6, "#c8c4b8", { dome: "#d8d4c8", depth: 1 });
      cyl(sc, 1.5, 0.9, 0.16, 1.9, "#b8b2a4", { bands: "#c33a2e", hollow: true, depth: 2.6 });
      fence(sc, [[-2.1, 2.0], [2.1, 2.0], [2.1, -2.1]], "#a8a8a0");
    } else {
      cyl(sc, 1.0, -0.7, 0.36, 0.5, "#c8c4b8", { dome: "#7f9a8a", depth: 0.6 });
      bldg(sc, 0.4, 0.4, 1.2, 0.6, 0.45, { wall: "#d6d0c2", floor: 0.22, seed: 9 });
    }
    [[-1.9, 1.5], [1.8, -1.8]].forEach(([x, y], i) => tree(sc, x, y, 1, i + 120));
  }
  if (id === "proving_ground") {
    slab(sc, "#8a7f5a", { seed: 46 });
    sc.quad(-0.8, -2.1, 2.1, 2.1, 0.005, "#9a8a62");
    [[0.2, -1.2], [1.2, -0.4], [0.6, 0.8], [1.6, 1.3]].forEach(([x, y]) => sc.add(-2, () => { const [px, py] = P(x, y); g.fillStyle = "#5a4b36"; g.beginPath(); g.ellipse(px, py, 13, 5, 0, 0, 7); g.fill(); g.fillStyle = "#3a3024"; g.beginPath(); g.ellipse(px, py, 6, 2.4, 0, 0, 7); g.fill(); }));
    bldg(sc, -1.9, -1.6, 0.9, 0.7, 0.4, { wall: "#8a8466", floor: 0.22, seed: 3 });
    bldg(sc, -1.9, 0.6, 0.8, 0.5, 0.3, { wall: "#a8a394", win: false, seed: 4 });
    flagpole(sc, -0.7, -0.4, 0, 1.2);
  }
  if (id === "embassy" || id === "embassy_row") {
    // a stone chancery behind a fence and gates; the row is three of them on one street. the flags on
    // the poles are drawn live by the map, so they can be any country's
    slab(sc, "#7d9258", { seed: id === "embassy" ? 50 : 51 });
    const chancery = (x: number, y: number, a: number, b: number, h: number, seed: number) => {
      bldg(sc, x, y, a, b, h, { wall: ["#e4dccb", "#d8cfb8", "#e9e2d2"][seed % 3], floor: 0.22, colw: 0.16, seed, cornice: true, roof: "#b8ae98", top: (xx, yy, aa, bb, hh) => columns(sc, xx, yy, aa, bb, hh, 4) });
    };
    if (id === "embassy") {
      sc.quad(-1.4, 0.9, 1.6, 1.4, 0.006, "#a8a294");
      chancery(-1.2, -1.3, 2.0, 1.4, 0.75, 3);
      fence(sc, [[-1.8, 1.7], [1.9, 1.7], [1.9, -1.8]], "#3a3530");
      [[-1.6, -1.6], [1.6, 1.2]].forEach(([x, y], i) => tree(sc, x, y, 0.9, i + 140));
    } else {
      street(sc, "x", 1.3, -2.1, 2.1, 0.3, { lines: false });
      [[-1.9, -1.6], [-0.4, -1.6], [1.1, -1.6]].forEach(([x, y], i) => chancery(x, y, 1.0, 1.0, 0.55 + (i % 2) * 0.12, 4 + i));
      [[-1.9, 0.5], [-0.3, 0.5], [1.2, 0.5]].forEach(([x, y], i) => tree(sc, x + 0.4, y + 0.2, 0.75, i + 150));
    }
  }
  if (id === "construction") {
    slab(sc, "#8a7a5a", { seed: 35, side: "#5d4a32" });
    sc.quad(-1.2, -1.2, 1.2, 1.2, 0.005, "#7a6a4e");
    sc.add(0, () => { g.strokeStyle = "#c08a3a"; g.lineWidth = 1.2; for (let f = 0; f < 4; f++) { const z = f * 0.35; [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]].forEach(([x, y], i, arr) => { const [nx, ny] = arr[(i + 1) % 4]; g.beginPath(); g.moveTo(...P(x, y, z)); g.lineTo(...P(nx, ny, z)); g.stroke(); g.beginPath(); g.moveTo(...P(x, y, z)); g.lineTo(...P(x, y, z + 0.35)); g.stroke(); }); } });
    sc.add(2, () => { g.strokeStyle = "#e0b040"; g.lineWidth = 2; g.beginPath(); g.moveTo(...P(1.4, 1.4, 0)); g.lineTo(...P(1.4, 1.4, 2.6)); g.lineTo(...P(-0.6, 1.4, 2.6)); g.stroke(); g.lineWidth = 0.8; g.beginPath(); g.moveTo(...P(-0.2, 1.4, 2.6)); g.lineTo(...P(-0.2, 1.4, 1.5)); g.stroke(); });
    for (let i = 0; i < 3; i++) bldg(sc, -1.9 + i * 0.4, 1.5, 0.3, 0.3, 0.15, { wall: "#8a7a62", win: false, parapet: false, shadow: 0.1 });
  }
}

// ---------- troops: little figures that stand on the map like the buildings ----------
// key: "unit_<type>_<uniform hex without #>", e.g. unit_infantry_5b6b3a
function soldier(sc: Scene, x: number, y: number, uniform: string, seed: number) {
  const { g, P } = sc, rnd = RND(seed);
  sc.shadow(() => { const [sx, sy] = P(x + 0.12, y - 0.02); g.fillStyle = "rgba(10,14,18,.32)"; g.beginPath(); g.ellipse(sx, sy, 11, 4.5, 0, 0, 7); g.fill(); });
  sc.add(x + y, () => {
    const [fx, fy] = P(x, y, 0), [, hip] = P(x, y, 0.34), [, sh] = P(x, y, 0.66), [, hd] = P(x, y, 0.8);
    const lean = (rnd() - 0.5) * 2;
    // legs and boots
    g.fillStyle = tint(uniform, 0.7);
    g.fillRect(fx - 4, hip, 3.2, fy - hip); g.fillRect(fx + 0.8, hip, 3.2, fy - hip);
    g.fillStyle = "#2a2218"; g.fillRect(fx - 4.4, fy - 2.4, 3.8, 2.6); g.fillRect(fx + 0.6, fy - 2.4, 3.8, 2.6);
    // body: lit left, shaded right
    g.fillStyle = tint(uniform, 1.08); g.fillRect(fx - 5 + lean, sh, 5, hip - sh + 2);
    g.fillStyle = tint(uniform, 0.78); g.fillRect(fx + lean, sh, 5, hip - sh + 2);
    // pack
    g.fillStyle = tint(uniform, 0.62); g.fillRect(fx + 3.4 + lean, sh + 2, 3, 7);
    // head and helmet
    g.fillStyle = "#d9b08c"; g.beginPath(); g.arc(fx + lean, hd + 1, 3.4, 0, 7); g.fill();
    g.fillStyle = tint(uniform, 0.9); g.beginPath(); g.ellipse(fx + lean, hd - 0.6, 5.2, 2.6, 0, Math.PI, 0); g.fill();
    g.fillRect(fx - 5.6 + lean, hd - 0.8, 11.2, 1.4);
    // rifle on the shoulder
    g.strokeStyle = "#3a2c1e"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(fx - 4 + lean, hip + 2); g.lineTo(fx + 3 + lean, hd - 9); g.stroke();
    g.strokeStyle = "#1c1c1e"; g.lineWidth = 1; g.beginPath(); g.moveTo(fx + 1.5 + lean, hd - 5); g.lineTo(fx + 4 + lean, hd - 12); g.stroke();
  });
}
function drawUnit(sc: Scene, type: string, uniform: string) {
  const { g, P } = sc;
  if (type === "infantry") {
    [[-0.55, 0.2], [0.15, -0.35], [0.5, 0.55], [-0.15, 0.85], [0.95, 0.05]].forEach(([x, y], i) => soldier(sc, x, y, uniform, i + 3));
    flagpole(sc, -0.95, -0.55, 0, 1.15);
  }
  if (type === "armor") {
    // a tank: tracks, hull, turret, gun
    const x = -0.85, y = -0.45, a = 1.7, b = 0.9;
    sc.boxShadow(x, y, a, b, 0.5, 0.35);
    sc.add(x + y + 1, () => {
      const t = "#2b2b2a";
      sc.poly([P(x - 0.05, y + b, 0), P(x + a + 0.05, y + b, 0), P(x + a + 0.12, y + b, 0.16), P(x - 0.12, y + b, 0.16)], t, "rgba(0,0,0,.6)");
      sc.poly([P(x + a + 0.05, y, 0), P(x + a + 0.05, y + b, 0), P(x + a + 0.12, y + b, 0.16), P(x + a + 0.12, y, 0.16)], "#1f1f1e", "rgba(0,0,0,.6)");
      g.strokeStyle = "rgba(200,200,190,.35)"; g.lineWidth = 0.8;
      for (let i = 1; i < 7; i++) { const u = x + (a * i) / 7; g.beginPath(); g.moveTo(...P(u, y + b, 0.02)); g.lineTo(...P(u, y + b, 0.14)); g.stroke(); }
    });
    bldg(sc, x + 0.05, y + 0.05, a - 0.1, b - 0.1, 0.34, { wall: uniform, win: false, parapet: false, depth: x + y + 1.1, shadow: 0, roof: tint(uniform, 1.15) });
    bldg(sc, x + 0.45, y + 0.2, 0.7, 0.55, 0.56, { wall: uniform, win: false, parapet: false, depth: x + y + 1.3, shadow: 0, roof: tint(uniform, 1.22),
      top: () => { g.strokeStyle = "#1c1c1a"; g.lineWidth = 3.2; g.beginPath(); g.moveTo(...P(x + 0.8, y + 0.75, 0.47)); g.lineTo(...P(x + 0.8, y + 1.75, 0.5)); g.stroke(); g.strokeStyle = tint(uniform, 0.9); g.lineWidth = 2; g.stroke(); } });
    flagpole(sc, x + 0.6, y + 0.3, 0.56, 0.7);
  }
  if (type === "artillery") {
    // a field gun with its crew
    sc.add(0.6, () => {
      const wheel = (wx: number, wy: number) => { const [cx, cy] = P(wx, wy, 0.22); g.fillStyle = "#2c2418"; g.beginPath(); g.ellipse(cx, cy, 6.5, 8.5, 0, 0, 7); g.fill(); g.strokeStyle = "#5a4a34"; g.lineWidth = 1.2; g.stroke(); g.fillStyle = "#7a6a4a"; g.beginPath(); g.arc(cx, cy, 1.6, 0, 7); g.fill(); };
      g.strokeStyle = tint(uniform, 0.85); g.lineWidth = 3; g.beginPath(); g.moveTo(...P(-0.1, 0.3, 0.22)); g.lineTo(...P(-0.9, 0.95, 0.02)); g.stroke(); // trail
      wheel(0.0, -0.05);
      g.strokeStyle = "#232320"; g.lineWidth = 4; g.beginPath(); g.moveTo(...P(0.05, 0.25, 0.32)); g.lineTo(...P(0.95, -0.35, 0.78)); g.stroke(); // barrel
      g.fillStyle = tint(uniform, 1.05); const [sx, sy] = P(0.05, 0.25, 0.32); g.fillRect(sx - 6, sy - 7, 12, 9); // shield
      wheel(0.2, 0.55);
    });
    soldier(sc, -0.8, -0.3, uniform, 11);
    soldier(sc, 0.75, 0.75, uniform, 12);
  }
}

// sprawl pieces that go around a city: a few houses with trees, or a couple of town blocks
function drawHouses(sc: Scene, v: number) {
  const rnd = RND(v * 53 + 9), n = 4 + (v % 3);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rnd() * 0.6, r = 0.5 + rnd() * 1.1; house(sc, Math.cos(a) * r - 0.25, Math.sin(a) * r * 0.9 - 0.2, { seed: v * 11 + i }); }
  for (let i = 0; i < 5; i++) tree(sc, (rnd() - 0.5) * 3.2, (rnd() - 0.5) * 3.2, 0.8 + rnd() * 0.5, v * 7 + i);
  street(sc, rnd() < 0.5 ? "x" : "y", (rnd() - 0.5) * 0.6, -1.9, 1.9, 0.2, { lines: false, road: "#5a5246", walk: "#7a705e" });
}
function drawBlocks(sc: Scene, lv: number, v: number) {
  const rnd = RND(lv * 31 + v * 7 + 3);
  sc.quad(-1.6, -1.6, 1.6, 1.6, 0.004, "#5f5c56");
  street(sc, "x", 0, -1.6, 1.6, 0.26); street(sc, "y", 0, -1.6, 1.6, 0.26);
  const kind = lv >= 5 ? ["tower", "high"] : lv >= 4 ? ["mid", "high"] : lv >= 3 ? ["low", "mid"] : ["low", "low"];
  [[-1.5, -1.5], [0.2, -1.5], [-1.5, 0.2], [0.2, 0.2]].forEach(([x, y], i) => block(sc, x, y, x + 1.3, y + 1.3, kind[(i + v) % 2], lv * 13 + v * 5 + i));
  if (rnd() < 0.6) tree(sc, 1.55, 1.55, 0.9, v);
}
// make (or reuse) the sprite for a tile
function sprite(key: string): Sprite {
  const have = sprites.get(key);
  if (have) return have;
  const cv = document.createElement("canvas"); cv.width = ART.W; cv.height = ART.H;
  const g = cv.getContext("2d")!; g.lineJoin = "round";
  const sc = makeScene(g);
  if (key.startsWith("level")) drawLevel(sc, +key.slice(5));
  else if (key.startsWith("houses")) drawHouses(sc, +key.slice(6));
  else if (key.startsWith("blocks")) drawBlocks(sc, +key[6], +key[7]);
  else if (key.startsWith("unit_")) { const [, type, hex] = key.split("_"); drawUnit(sc, type, `#${hex}`); }
  else drawBuilding(sc, key);
  // the ground (fields, streets, water) is drawn right away, buildings wait in the queue.
  // so fade the ground out to a soft round edge now, before the buildings go on top
  g.save();
  g.globalCompositeOperation = "destination-in";
  g.translate(ART.AX, ART.AY); g.scale(1, 0.577);
  const rr = GROUND * 0.866 * 2 * ART.U * 0.98, fadeG = g.createRadialGradient(0, 0, rr * 0.45, 0, 0, rr);
  fadeG.addColorStop(0, "rgba(0,0,0,.92)"); fadeG.addColorStop(0.6, "rgba(0,0,0,.7)"); fadeG.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = fadeG; g.fillRect(-rr * 1.2, -rr * 1.2, rr * 2.4, rr * 2.4);
  g.restore();
  sc.flush();
  // a warm late-afternoon grade over the whole tile
  g.globalCompositeOperation = "source-atop"; g.fillStyle = "rgba(255,200,120,.05)"; g.fillRect(0, 0, ART.W, ART.H); g.globalCompositeOperation = "source-over";
  const sp: Sprite = { cv, smokes: sc.smokes, mips: [cv] };
  sprites.set(key, sp);
  return sp;
}
// draw a tile on any canvas. s is the old "size" so the map code doesn't change: one ground unit = s / 3.3 px
// the sprite pre-shrunk by halves, so stamping it small is a cheap copy instead of a big downscale
function mip(sp: Sprite, scale: number): HTMLCanvasElement {
  const level = Math.max(0, Math.min(5, Math.floor(Math.log2(1 / Math.max(scale, 1e-3)))));
  while (sp.mips.length <= level) {
    const prev = sp.mips[sp.mips.length - 1], cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.ceil(prev.width / 2));
    cv.height = Math.max(1, Math.ceil(prev.height / 2));
    const g = cv.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(prev, 0, 0, cv.width, cv.height);
    sp.mips.push(cv);
  }
  return sp.mips[level];
}
// smoke moves only up close, where you can see it (it means redrawing the map)
export const SMOKE_MIN_PX = 40;
export function drawTile(g: G, key: string, x: number, y: number, s: number, alpha = 1): boolean {
  const sp = sprite(key), k = s / 3.3 / ART.U;
  g.save(); g.globalAlpha *= alpha;
  g.drawImage(mip(sp, k), x - ART.AX * k, y - ART.AY * k, ART.W * k, ART.H * k);
  // smoke, live
  if (sp.smokes.length && s > 10) {
    const t = s >= SMOKE_MIN_PX ? performance.now() / 1400 : 0.35;
    for (const [px, py] of sp.smokes) {
      const sx = x + (px - ART.AX) * k, sy = y + (py - ART.AY) * k;
      for (let i = 0; i < 6; i++) { const f = (t + i / 6) % 1; g.fillStyle = `rgba(214,208,196,${0.42 * (1 - f)})`; g.beginPath(); g.arc(sx + f * s * 0.5 + Math.sin(f * 6 + i) * s * 0.03, sy - f * s * 0.9, s * (0.04 + f * 0.12), 0, 7); g.fill(); }
    }
  }
  g.restore();
  return sp.smokes.length > 0 && s >= SMOKE_MIN_PX;
}
// small pictures for the build tray
const thumbs: Record<string, string> = {};
export function thumb(id: string): string {
  if (thumbs[id]) return thumbs[id];
  const cv = document.createElement("canvas"); cv.width = 192; cv.height = 140;
  const g = cv.getContext("2d")!;
  drawTile(g, id, 96, 92, 88);
  return (thumbs[id] = cv.toDataURL());
}
