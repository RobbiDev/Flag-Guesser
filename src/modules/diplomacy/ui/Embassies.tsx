// embassies on the map. ours stand in the capital of every country we have one in, with the stars and
// stripes on the pole; theirs stand in washington. a capital with more than one embassy doesn't get
// a building each (washington can host seventy): it gets one embassy row, a street of chanceries with
// a count, and clicking it lists every embassy there by flag. they show up close, with the city art.

import { useEffect } from "react";
import { diplomacyApi } from "../index";
import { citiesApi } from "../../cities";
import { drawTile } from "../../tiles/ui";
import { project, type XY } from "../../../render/geo";
import type { CardSource } from "../../../ui/contrib";
import type { MapLayer, ProvinceMap } from "../../../render/ProvinceMap";
import { mapHandle } from "../../../ui/shell/MapStage";
import { useGameStore } from "../../../ui/store";
import { useGame } from "../../../ui/components";
import { Flag, flagUrl } from "../../../ui/flags";
import { politicalColor } from "../../../ui/mapkit";
import type { GameState } from "../../../core";

const SHOW_K = 12; // embassies show from this zoom (the city art starts at 9)

// every embassy, by the city it's in
export interface EmbassySite { city: string; lon: number; lat: number; host: string; guests: string[] }
export function embassySites(game: GameState, capitals: Array<{ name: string; lon: number; lat: number; owner: string; capital: number }>): EmbassySite[] {
  const open = diplomacyApi.getCountries(game).filter((c) => c.id !== "USA" && c.controller === c.id && diplomacyApi.getRelation(game, c.id)?.embassy);
  const sites: EmbassySite[] = [];
  // ours, abroad: one in each capital
  for (const c of open) {
    const cap = capitals.find((x) => x.capital && x.owner === c.id);
    if (cap) sites.push({ city: cap.name, lon: cap.lon, lat: cap.lat, host: c.id, guests: ["USA"] });
  }
  // theirs, in washington
  const dc = citiesApi.getCity(game, "washington");
  if (dc && open.length) sites.push({ city: "Washington", lon: dc.lon, lat: dc.lat, host: "USA", guests: open.map((c) => c.id) });
  return sites;
}

// flag images for the poles, loaded once each
const flagImages = new Map<string, HTMLImageElement | null>();
function flagImage(id: string): HTMLImageElement | null {
  if (flagImages.has(id)) return flagImages.get(id)!;
  const url = flagUrl(id);
  if (!url) { flagImages.set(id, null); return null; }
  const img = new Image();
  img.onload = () => mapHandle.map?.schedule();
  img.src = url;
  flagImages.set(id, img);
  return img;
}
function drawFlag(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, w: number) {
  const h = w * 0.66, img = flagImage(id);
  ctx.fillStyle = "rgba(10,12,16,.55)";
  ctx.fillRect(x + 1, y + 1, w, h);
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, x, y, w, h);
  else { ctx.fillStyle = politicalColor(id); ctx.fillRect(x, y, w, h); ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(x, y + h / 3, w, h / 3); }
  ctx.strokeStyle = "rgba(10,12,16,.6)";
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x, y, w, h);
}

let hits: Array<{ x0: number; y0: number; x1: number; y1: number; site: EmbassySite }> = [];

const layer: MapLayer = {
  drawWorld(map, ctx, k) {
    hits = [];
    const game = useGameStore.getState().game;
    if (!game || k < SHOW_K) return;
    const sites = embassySites(game, map.worldCities);
    if (!sites.length) return;
    const m = ctx.getTransform(), dpr = m.a / k;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vw = map.vw, vh = ctx.canvas.height / dpr;
    for (const site of sites) {
      const [wx, wy] = project([site.lon, site.lat]);
      // just east of the city's centre, on its own patch of ground
      const at: XY = [wx + 0.9, wy + 0.35];
      const x = (m.a * at[0] + m.e) / dpr, y = (m.d * at[1] + m.f) / dpr;
      if (x < -120 || y < -160 || x > vw + 120 || y > vh + 120) continue;
      const row = site.guests.length > 1;
      const px = Math.min(row ? 96 : 70, (row ? 1.1 : 0.85) * k);
      drawTile(ctx, row ? "embassy_row" : "embassy", x, y, px);
      // flags on the poles: the guest's, or the first few on a row
      const fw = Math.max(8, px * 0.2);
      const shown = site.guests.slice(0, row ? 3 : 1);
      shown.forEach((id, i) => {
        const fx = x - px * 0.3 + i * px * 0.32, fy = y - px * 0.95;
        ctx.strokeStyle = "#d8d2c4"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy + px * 0.55); ctx.stroke();
        drawFlag(ctx, id, fx + 0.5, fy, fw);
      });
      // a label: the count on a row, the country on a single embassy
      const text = row ? `EMBASSY ROW · ${site.guests.length}` : `US EMBASSY`;
      ctx.font = `700 11px "Barlow Condensed", sans-serif`;
      const tw = ctx.measureText(text).width + 12;
      ctx.fillStyle = "rgba(14,18,23,.88)";
      ctx.fillRect(x - tw / 2, y + px * 0.2, tw, 16);
      ctx.strokeStyle = "rgba(214,173,85,.7)"; ctx.lineWidth = 1;
      ctx.strokeRect(x - tw / 2, y + px * 0.2, tw, 16);
      ctx.fillStyle = "#e9dcb4"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(text, x, y + px * 0.2 + 8.5);
      hits.push({ x0: x - px * 0.6, y0: y - px, x1: x + px * 0.6, y1: y + px * 0.2 + 18, site });
    }
    ctx.restore();
  },
  hit(_map, x, y) {
    const h = hits.find((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
    if (!h) return false;
    const store = useGameStore.getState();
    // one embassy: its country. a row: the list of everyone there
    if (h.site.guests.length > 1) store.showCard({ kind: "embassies", id: h.site.host, lon: h.site.lon, lat: h.site.lat });
    else store.showCard({ kind: "country", id: h.site.host === "USA" ? h.site.guests[0] : h.site.host, lon: h.site.lon, lat: h.site.lat });
    return true;
  },
  hover(_map, x, y) {
    const h = hits.find((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
    const game = useGameStore.getState().game;
    if (!h || !game) return null;
    if (h.site.guests.length > 1) return `<b>Embassy Row, ${h.site.city}</b><span>${h.site.guests.length} embassies</span><em>Click to see them all</em>`;
    return `<b>United States Embassy, ${h.site.city}</b><span>${diplomacyApi.getCountryName(game, h.site.host)}</span><em>Click for ${diplomacyApi.getCountryName(game, h.site.host)}</em>`;
  },
};

// puts the layer on the map, and redraws it when an embassy opens or closes
export function EmbassyLayer() {
  const key = useGameStore((s) => (s.game ? diplomacyApi.getCountries(s.game).filter((c) => diplomacyApi.getRelation(s.game!, c.id)?.embassy).map((c) => c.id).join(",") : ""));
  useEffect(() => { mapHandle.map?.schedule(); }, [key]);
  useEffect(() => {
    let added: ProvinceMap | null = null;
    const attach = () => { const m = mapHandle.map; if (m && added !== m) { m.layers.push(layer); added = m; } };
    attach();
    const t = setInterval(attach, 500);
    return () => { clearInterval(t); if (added) added.layers = added.layers.filter((l) => l !== layer); };
  }, []);
  return null;
}

// the inspector for an embassy row: every embassy there, majors first, one click to that country
function EmbassyRowBody({ id }: { id: string }) {
  const game = useGame();
  const sites = embassySites(game, mapHandle.map?.worldCities ?? []);
  const site = sites.find((s) => s.host === id && s.guests.length > 1);
  if (!site) return <p className="empty">No embassies here.</p>;
  const majors = new Set(["GBR", "FRA", "GER", "ITA", "JPN", "SOV", "CHN"]);
  const list = [...site.guests].sort((a, b) => Number(majors.has(b)) - Number(majors.has(a)) || diplomacyApi.getCountryName(game, a).localeCompare(diplomacyApi.getCountryName(game, b)));
  const show = (c: string) => useGameStore.getState().showCard({ kind: "country", id: c, lon: site.lon, lat: site.lat });
  return (
    <div className="embrow">
      {list.map((c) => {
        const o = diplomacyApi.getOpinionOfUs(game, c);
        return (
          <button key={c} className="emb" onClick={() => show(c)}>
            <Flag id={c} className="embflag" />
            <b>{diplomacyApi.getCountryName(game, c)}</b>
            <span className={o > 30 ? "good" : o < -20 ? "bad" : ""}>{o > 0 ? "+" : ""}{Math.round(o)}</span>
          </button>
        );
      })}
    </div>
  );
}

export const embassyRowCard: CardSource = {
  kind: "embassies",
  header: (game, id) => {
    const site = embassySites(game, mapHandle.map?.worldCities ?? []).find((s) => s.host === id && s.guests.length > 1);
    if (!site) return null;
    return { title: `Embassy Row, ${site.city}`, sub: `${site.guests.length} foreign embassies. Click one to deal with that country.`, stamp: "Embassies", stampTone: "black" };
  },
  body: EmbassyRowBody,
};
