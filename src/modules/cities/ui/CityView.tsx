// zoomed into a city: a 2.5d grid of districts drawn in pixi. click a block
// to rezone it, use the side panel for services.

import { useEffect, useRef, useState } from "react";
import { Application, Container, Graphics } from "pixi.js";
import { citiesApi, type City, type DistrictKind, type Service } from "../index";
import { Bar, Explained, KV, useDispatch, useGame } from "../../../ui/components";
import { useGameStore } from "../../../ui/store";
import { pct, signed } from "../../../ui/format";

const TILE_W = 64;
const TILE_H = 32;
const HEIGHT: Record<DistrictKind, number> = {
  empty: 0, residential: 14, industrial: 18, commercial: 34, port: 8, government: 26, university: 20, military: 10,
};

function shade(color: number, factor: number) {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}

// draw one isometric block: a diamond floor, and a box for buildings
function drawBlock(g: Graphics, x: number, y: number, kind: DistrictKind, selected: boolean, density: number) {
  const color = citiesApi.districts[kind].color;
  const h = HEIGHT[kind] * (0.6 + density * 0.8);
  g.poly([x, y, x + TILE_W / 2, y + TILE_H / 2, x, y + TILE_H, x - TILE_W / 2, y + TILE_H / 2]).fill(kind === "empty" ? 0x1b2119 : shade(color, 0.55)).stroke({ width: 1, color: 0x0a0d10 });
  if (h > 0) {
    const inset = 8;
    const top = y - h + inset / 2;
    // left face, right face, roof
    g.poly([x - TILE_W / 2 + inset, y + TILE_H / 2, x, y + TILE_H - inset / 2, x, y + TILE_H - inset / 2 - h, x - TILE_W / 2 + inset, y + TILE_H / 2 - h]).fill(shade(color, 0.75));
    g.poly([x + TILE_W / 2 - inset, y + TILE_H / 2, x, y + TILE_H - inset / 2, x, y + TILE_H - inset / 2 - h, x + TILE_W / 2 - inset, y + TILE_H / 2 - h]).fill(shade(color, 0.95));
    g.poly([x, top + inset / 2, x + TILE_W / 2 - inset, top + TILE_H / 2, x, top + TILE_H - inset / 2, x - TILE_W / 2 + inset, top + TILE_H / 2]).fill(shade(color, 1.2));
    if (kind === "industrial") g.rect(x + 6, top - 14, 5, 16).fill(0x2a2018);
  }
  if (selected) {
    g.poly([x, y, x + TILE_W / 2, y + TILE_H / 2, x, y + TILE_H, x - TILE_W / 2, y + TILE_H / 2]).stroke({ width: 2, color: 0xe8b04a });
  }
}

// one pixi app for the city view, made once and never destroyed. destroying a
// second pixi application tears down renderer pools the world map still uses.
let cityApp: Application | null = null;
let cityAppReady: Promise<Application> | null = null;

function getCityApp(): Promise<Application> {
  if (!cityAppReady) {
    const app = new Application();
    cityAppReady = app
      .init({ width: 900, height: 600, background: 0x07090c, antialias: true, autoDensity: true, resolution: Math.min(window.devicePixelRatio || 1, 2) })
      .then(() => {
        cityApp = app;
        return app;
      });
  }
  return cityAppReady;
}

function CityCanvas({ city, selected, onSelect }: { city: City; selected: number | null; onSelect: (i: number) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(!!cityApp);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // attach the shared canvas to this host, detach on close
  useEffect(() => {
    let active = true;
    const host = hostRef.current!;
    getCityApp().then((app) => {
      if (!active) return;
      app.resizeTo = host;
      host.appendChild(app.canvas);
      app.resize();
      setReady(true);
    });
    return () => {
      active = false;
      if (cityApp && cityApp.canvas.parentElement === host) host.removeChild(cityApp.canvas);
    };
  }, []);

  useEffect(() => {
    const app = cityApp;
    if (!ready || !app) return;
    for (const child of app.stage.removeChildren()) child.destroy({ children: true });
    const layer = new Container();
    app.stage.addChild(layer);
    const g = new Graphics();
    const width = citiesApi.gridWidth;
    const density = Math.min(1, city.population / 2000);
    // painter's order: back rows first
    const origin = { x: app.screen.width / 2, y: 60 };
    for (let row = 0; row < city.rows; row++) {
      for (let col = 0; col < width; col++) {
        const index = row * width + col;
        const x = origin.x + (col - row) * (TILE_W / 2);
        const y = origin.y + (col + row) * (TILE_H / 2);
        drawBlock(g, x, y, city.grid[index], index === selected, density);
      }
    }
    layer.addChild(g);
    const canvas = app.canvas;
    const click = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = event.clientX - rect.left - origin.x;
      const py = event.clientY - rect.top - origin.y - TILE_H / 2;
      // invert the isometric transform
      const col = Math.floor((px / (TILE_W / 2) + py / (TILE_H / 2)) / 2 + 0.5);
      const row = Math.floor((py / (TILE_H / 2) - px / (TILE_W / 2)) / 2 + 0.5);
      if (col >= 0 && col < width && row >= 0 && row < city.rows) onSelectRef.current(row * width + col);
    };
    canvas.addEventListener("pointerdown", click);
    return () => canvas.removeEventListener("pointerdown", click);
  }, [ready, city, selected]);

  return <div className="canvas-host" ref={hostRef} style={{ position: "absolute", inset: 0 }} />;
}

export function CityViewOverlay() {
  const openPanel = useGameStore((s) => s.openPanel);
  const selection = useGameStore((s) => s.selection);
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const game = useGame();
  const dispatch = useDispatch();
  const [cell, setCell] = useState<number | null>(null);
  if (openPanel !== "cityview" || selection?.kind !== "city") return null;
  const city = citiesApi.getCity(game, selection.id);
  if (!city) return null;
  const stats = citiesApi.stats(game, city);
  const growth = citiesApi.growth(game, city);
  const kinds = Object.keys(citiesApi.districts) as DistrictKind[];
  return (
    <div className="city-view">
      <div className="canvas-host" style={{ position: "relative" }}>
        <CityCanvas city={city} selected={cell} onSelect={setCell} />
        <div style={{ position: "absolute", left: 14, top: 10 }}>
          <h2>{city.name}</h2>
          <div className="small muted">{Math.round(city.population)}K people. Click a block to rezone it.</div>
        </div>
      </div>
      <div className="side">
        <div className="row between">
          <h3 style={{ margin: 0 }}>City hall</h3>
          <button className="small" onClick={() => setOpenPanel(null)}>Back to the map</button>
        </div>
        <Explained label="Growth (yearly)" value={pct(growth.value)} modifiers={growth.modifiers} format={(v) => signed(v * 100, 1)} tone={growth.value < 0 ? "bad" : "good"} />
        <KV k="Housing for" v={`${Math.round(stats.housing)}K`} />
        <KV k="Jobs support" v={`${Math.round(stats.jobCapacity)}K`} />
        <KV k="Crime" v={pct(stats.crime, 0)} tone={stats.crime > 0.45 ? "bad" : ""} />
        <KV k="Smoke" v={pct(stats.pollution, 0)} tone={stats.pollution > 0.4 ? "bad" : ""} />
        {cell !== null && (
          <>
            <h4>Block {cell + 1}: {citiesApi.districts[city.grid[cell]].label}</h4>
            <div className="row wrap" style={{ gap: 4 }}>
              {kinds.filter((k) => k !== city.grid[cell] && (k !== "port" || city.port)).map((k) => (
                <button key={k} className="small" onClick={() => dispatch({ type: "cities/zone", cityId: city.id, districtIndex: cell, district: k })}>
                  {citiesApi.districts[k].label}{citiesApi.districts[k].cost ? ` $${citiesApi.districts[k].cost}M` : ""}
                </button>
              ))}
            </div>
          </>
        )}
        <h4>Services</h4>
        {(Object.keys(citiesApi.services) as Service[]).map((service) => (
          <div key={service} style={{ marginBottom: 6 }}>
            <div className="row between small">
              <span>{citiesApi.services[service].label}: level {city.services[service]}</span>
              <span className="row">
                <button className="small" onClick={() => dispatch({ type: "cities/service", cityId: city.id, service, delta: -1 })}>-</button>
                <button className="small" onClick={() => dispatch({ type: "cities/service", cityId: city.id, service, delta: 1 })}>+</button>
              </span>
            </div>
            <Bar value={Math.min(1, stats.coverage[service])} tone={stats.coverage[service] < 0.6 ? "bad" : "good"} />
          </div>
        ))}
        <div className="faint small">Services cost about ${citiesApi.serviceCost(city).toFixed(1)}M a year in federal grants.</div>
        <button className="small" style={{ marginTop: 8 }} disabled={city.rows >= citiesApi.maxRows} onClick={() => dispatch({ type: "cities/expand", cityId: city.id })}>Expand the city limits ($8M)</button>
      </div>
    </div>
  );
}

export function CitySection({ id }: { id: string }) {
  const game = useGame();
  const setOpenPanel = useGameStore((s) => s.setOpenPanel);
  const city = citiesApi.getCity(game, id);
  if (!city) return <div className="muted">Unknown city.</div>;
  const growth = citiesApi.growth(game, city);
  return (
    <div>
      <KV k="Population" v={`${Math.round(city.population)}K`} />
      <KV k="Known for" v={city.industry.join(", ") || "not much yet"} />
      <KV k="Growth (yearly)" v={pct(growth.value)} tone={growth.value < 0 ? "bad" : "good"} />
      <button className="primary" style={{ marginTop: 8 }} onClick={() => setOpenPanel("cityview")}>Open the city</button>
    </div>
  );
}
