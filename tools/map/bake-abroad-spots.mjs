// building spots abroad: for every province outside the us, the hexes nearest its middle (up to
// CAP of them), so land taken at a peace table, military zones and puppets can be built on. reads the
// baked hex map (public/maps/hexmap.json and hexmap-own.bin.gz) and appends these provinces to
// src/scenarios/1936/hexes.json in the same format as the us ones: per province, runs of
// [row, first column, how many]. the us provinces (the first `counties`) are left as they are.
//
//   node tools/map/bake-abroad-spots.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const CAP = 30;
const meta = JSON.parse(readFileSync("public/maps/hexmap.json", "utf8"));
const raw = gunzipSync(readFileSync("public/maps/hexmap-own.bin.gz"));
const own = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
const { cols, rows, counties, provinces } = meta;
const WATER = 0xffff;

// every province's hexes, abroad only
const lists = Array.from({ length: provinces - counties }, () => []);
for (let i = 0; i < cols * rows; i++) {
  const p = own[i];
  if (p === WATER || p < counties) continue;
  lists[p - counties].push(i);
}

const out = lists.map((hexes) => {
  if (!hexes.length) return [];
  // unwrapped around the first hex, so a province across the date line stays whole
  const c0 = hexes[0] % cols;
  const at = hexes.map((i) => {
    const r = Math.floor(i / cols);
    let c = i % cols;
    if (c - c0 > cols / 2) c -= cols;
    if (c0 - c > cols / 2) c += cols;
    return { r, c, x: c + 0.5 + (r & 1) * 0.5, y: r * 0.866 };
  });
  const mx = at.reduce((t, h) => t + h.x, 0) / at.length, my = at.reduce((t, h) => t + h.y, 0) / at.length;
  const pick = at.map((h) => ({ ...h, d: (h.x - mx) ** 2 + (h.y - my) ** 2 })).sort((a, b) => a.d - b.d).slice(0, CAP);
  // runs along rows, in real columns
  pick.sort((a, b) => a.r - b.r || a.c - b.c);
  const runs = [];
  for (const h of pick) {
    const col = ((h.c % cols) + cols) % cols;
    const last = runs.length - 3;
    if (last >= 0 && runs[last] === h.r && runs[last + 1] + runs[last + 2] === col) runs[last + 2]++;
    else runs.push(h.r, col, 1);
  }
  return runs;
});

const path = "src/scenarios/1936/hexes.json";
const file = JSON.parse(readFileSync(path, "utf8"));
file.provinces = [...file.provinces.slice(0, counties), ...out];
writeFileSync(path, JSON.stringify(file));
console.log(`${out.filter((r) => r.length).length} provinces abroad with spots, ${path} is ${(JSON.stringify(file).length / 1024).toFixed(0)} KB`);
