// the world tension globe at the right end of the top bar (robby's top bar prototype). it turns
// slowly and catches fire as tension rises: the sea and land darken, every war and crisis glows on
// the land where it is, flames wrap the rim from about 30%, and at 100 the plate reads WORLD WAR.
// ui only: it reads tension and the hot spots, never the sim directly.

import { useEffect, useRef } from "react";

export interface HotSpot { lon: number; lat: number; heat: number; label: string } // heat 0 to 1

// rough continents, [lon, lat], enough to read as a globe at 84px
const LAND: Array<Array<[number, number]>> = [
  [[-165, 65], [-140, 70], [-95, 72], [-80, 62], [-60, 50], [-75, 35], [-82, 25], [-97, 18], [-88, 15], [-83, 9], [-105, 22], [-117, 32], [-125, 48], [-150, 60]],
  [[-80, 10], [-60, 10], [-35, -7], [-40, -22], [-58, -38], [-68, -54], [-75, -45], [-70, -18], [-81, -5]],
  [[-10, 36], [-9, 43], [0, 49], [5, 58], [10, 70], [30, 71], [70, 73], [110, 76], [150, 70], [178, 66], [160, 58], [142, 48], [130, 40], [122, 30], [110, 20], [105, 10], [98, 8], [95, 16], [88, 22], [80, 8], [72, 20], [60, 25], [50, 28], [38, 36], [27, 37], [20, 39], [10, 44], [0, 40]],
  [[-17, 15], [-10, 30], [10, 36], [32, 31], [43, 11], [51, 11], [40, -5], [38, -20], [30, -33], [18, -34], [12, -15], [8, 3], [-8, 5]],
  [[35, 30], [48, 30], [58, 22], [52, 13], [43, 13]],
  [[114, -22], [130, -12], [142, -11], [153, -27], [145, -38], [130, -33], [115, -34]],
  [[-50, 60], [-22, 70], [-30, 82], [-60, 80]],
  [[-5, 50], [1, 52], [-3, 58], [-6, 56]],
  [[131, 32], [140, 36], [142, 44], [138, 38]],
];
const R = 78, CX = 84, RAD = Math.PI / 180;
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (a: number[]) => `rgb(${a})`;
interface Particle { x: number; y: number; vx: number; vy: number; life: number; r: number; d: number; smoke: boolean }

export function Globe({ tension, spots }: { tension: number; spots: HotSpot[] }) {
  const globeRef = useRef<HTMLCanvasElement>(null), fireRef = useRef<HTMLCanvasElement>(null);
  // the loop reads the latest numbers without restarting
  const live = useRef({ tension, spots });
  live.current = { tension, spots };
  useEffect(() => {
    const gc = globeRef.current?.getContext("2d"), fc = fireRef.current?.getContext("2d");
    if (!gc || !fc) return;
    let lon0 = -60, shown = live.current.tension, last = 0, frame = 0;
    const parts: Particle[] = [];
    const proj = (lon: number, lat: number): [number, number, number] => {
      const l = (lon - lon0) * RAD, p = lat * RAD, x = Math.cos(p) * Math.sin(l), y = -Math.sin(p), z = Math.cos(p) * Math.cos(l);
      if (z >= 0) return [CX + x * R, CX + y * R, z];
      const m = Math.hypot(x, y) || 1;
      return [CX + (x / m) * R, CX + (y / m) * R, z];
    };
    const spawn = (x: number, y: number, s: number, smoke = false) => parts.push({ x, y, vx: (Math.random() - 0.5) * 0.5, vy: -(0.5 + Math.random() * 1.1) * s, life: 1, r: (5 + Math.random() * 9) * s, d: 0.012 + Math.random() * 0.02, smoke });
    const drawGlobe = (t: number) => {
      const k = shown / 100;
      gc.clearRect(0, 0, 168, 168);
      gc.save(); gc.beginPath(); gc.arc(CX, CX, R, 0, 7); gc.clip();
      let o = gc.createRadialGradient(CX - 24, CX - 28, 6, CX, CX, R);
      o.addColorStop(0, rgb(mix([86, 140, 190], [150, 70, 40], k))); o.addColorStop(1, rgb(mix([18, 44, 82], [40, 10, 6], k)));
      gc.fillStyle = o; gc.fillRect(0, 0, 168, 168);
      // graticule
      gc.strokeStyle = "rgba(255,255,255,.08)"; gc.lineWidth = 1;
      for (let la = -60; la <= 60; la += 30) { gc.beginPath(); for (let lo = -180; lo <= 180; lo += 10) { const q = proj(lo + lon0, la); if (lo === -180) gc.moveTo(q[0], q[1]); else gc.lineTo(q[0], q[1]); } gc.stroke(); }
      gc.fillStyle = rgb(mix([122, 150, 92], [52, 34, 24], Math.min(1, k * 1.3))); gc.strokeStyle = "rgba(0,0,0,.45)";
      for (const poly of LAND) {
        const pts = poly.map((p) => proj(p[0], p[1]));
        if (pts.every((p) => p[2] < 0)) continue;
        gc.beginPath(); pts.forEach((p, i) => (i ? gc.lineTo(p[0], p[1]) : gc.moveTo(p[0], p[1]))); gc.closePath(); gc.fill(); gc.stroke();
      }
      // every war and crisis glows on the land where it is
      gc.globalCompositeOperation = "lighter";
      for (const h of live.current.spots) {
        const q = proj(h.lon, h.lat);
        if (q[2] < 0.05 || h.heat <= 0) continue;
        const r = (10 + h.heat * 26) * (0.9 + 0.1 * Math.sin(t / 180 + h.lon));
        const gl = gc.createRadialGradient(q[0], q[1], 0, q[0], q[1], r);
        gl.addColorStop(0, `rgba(255,210,110,${0.85 * q[2]})`); gl.addColorStop(0.4, `rgba(255,90,20,${0.55 * q[2]})`); gl.addColorStop(1, "rgba(255,60,0,0)");
        gc.fillStyle = gl; gc.fillRect(q[0] - r, q[1] - r, r * 2, r * 2);
      }
      gc.globalCompositeOperation = "source-over";
      // shading and a glass highlight
      o = gc.createRadialGradient(CX - 20, CX - 26, R * 0.2, CX, CX, R);
      o.addColorStop(0, "rgba(255,255,255,.16)"); o.addColorStop(0.6, "rgba(0,0,0,0)"); o.addColorStop(1, "rgba(0,0,0,.55)");
      gc.fillStyle = o; gc.fillRect(0, 0, 168, 168);
      gc.restore();
    };
    // flames on a bigger canvas, so they lick past the rim
    const drawFire = () => {
      const k = shown / 100, sx = (p: number[]) => p[0] - CX + 204, sy = (p: number[]) => p[1] - CX + 184;
      fc.clearRect(0, 0, 400, 400);
      for (const h of live.current.spots) {
        const q = proj(h.lon, h.lat);
        if (q[2] < 0.1 || h.heat < 0.3) continue;
        const s = h.heat;
        if (Math.random() < 0.2 + s * 0.5) spawn(sx(q), sy(q), 0.55 + s * 0.75);
        if (Math.random() < 0.06 * s) spawn(sx(q), sy(q) - 8, 0.9, true);
      }
      if (k > 0.3) {
        const n = (k - 0.3) * (k - 0.3) * 22;
        for (let i = 0; i < n; i++) { const a = Math.PI * (1 + Math.random()); spawn(204 + Math.cos(a) * R * 0.95, 184 + Math.sin(a) * R * 0.95 + 6, 1 + k * 0.6); }
        for (let i = 0; i < n * 0.5; i++) { const a = Math.random() * 7, rr = Math.random() * R; spawn(204 + Math.cos(a) * rr, 184 + Math.sin(a) * rr, 0.9); }
      }
      fc.globalCompositeOperation = "lighter";
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.x += p.vx + Math.sin((p.y + i) * 0.08) * 0.35; p.y += p.vy; p.vy *= 0.992; p.life -= p.d;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        if (p.smoke) continue;
        const r = p.r * (0.4 + p.life * 0.8), L = p.life, g = fc.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(255,${(190 + 60 * L) | 0},${(90 * L) | 0},${0.5 * L})`); g.addColorStop(0.5, `rgba(255,${(80 + 70 * L) | 0},10,${0.32 * L})`); g.addColorStop(1, "rgba(200,30,0,0)");
        fc.fillStyle = g; fc.beginPath(); fc.arc(p.x, p.y, r, 0, 7); fc.fill();
      }
      fc.globalCompositeOperation = "source-over";
      for (const p of parts) { if (!p.smoke) continue; fc.fillStyle = `rgba(20,16,14,${0.22 * p.life})`; fc.beginPath(); fc.arc(p.x, p.y, p.r * (1.6 - p.life), 0, 7); fc.fill(); }
    };
    const tick = (t: number) => {
      const dt = Math.min(50, t - last); last = t;
      lon0 += dt * 0.004;
      shown += (live.current.tension - shown) * 0.06;
      drawGlobe(t); drawFire();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <>
      <div className="socket" />
      <canvas ref={globeRef} className="gl" width={168} height={168} />
      <canvas ref={fireRef} className="fire" width={400} height={400} />
    </>
  );
}
