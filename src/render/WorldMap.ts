// the pixi world map. it draws countries, us states and markers, handles pan,
// zoom and hover, and reports clicks. it has no game logic: colors and markers
// are handed to it from outside.

import { Application, Container, Graphics, Text, TextStyle } from "pixi.js";
import { project, unproject } from "./projection";

export interface MapRegion {
  id: string;
  name: string;
  owner: string;
  polygons: number[][]; // flat lon,lat pairs
}

export interface MapState {
  id: string;
  name: string;
  polygons: number[][];
}

export interface MapMarker {
  id: string;
  kind: "city" | "base" | "army" | "project" | "capital" | "event";
  lon: number;
  lat: number;
  size: number; // radius in screen pixels at zoom 1
  color: number;
  label?: string;
}

export type MapTarget =
  | { kind: "state"; id: string; name: string }
  | { kind: "country"; id: string; name: string }
  | { kind: "marker"; id: string; markerKind: MapMarker["kind"]; name: string };

interface Shape {
  id: string;
  name: string;
  owner: string; // country id, or "USA" for states
  kind: "state" | "country";
  rings: number[][]; // projected flat x,y
  bbox: [number, number, number, number];
  graphic: Graphics;
}

const BORDER_COLOR = 0x05070a;
const HOVER_COLOR = 0xe8b04a;
const SELECT_COLOR = 0xffffff;
const OCEAN = 0x0b1118;

export class WorldMap {
  private app = new Application();
  private world = new Container();
  private countryLayer = new Container();
  private stateLayer = new Container();
  private borderLayer = new Graphics();
  private stateBorderLayer = new Graphics();
  private highlightLayer = new Graphics();
  private markerLayer = new Container();
  private labelLayer = new Container();
  private shapes: Shape[] = [];
  private stateShapes: Shape[] = [];
  private markers: MapMarker[] = [];
  private hovered: Shape | null = null;
  private selectedId: string | null = null;
  private zoom = 1;
  private destroyed = false;
  private ready = false;
  private countryNames: Record<string, string> = {};

  onHover: (target: MapTarget | null) => void = () => {};
  onClick: (target: MapTarget | null) => void = () => {};

  async mount(host: HTMLElement, regions: MapRegion[], states: MapState[], countryNames: Record<string, string>) {
    this.countryNames = countryNames;
    await this.app.init({
      resizeTo: host,
      background: OCEAN,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }
    host.appendChild(this.app.canvas);
    this.app.stage.addChild(this.world);
    this.world.addChild(
      this.countryLayer,
      this.borderLayer,
      this.stateLayer,
      this.stateBorderLayer,
      this.highlightLayer,
      this.markerLayer,
      this.labelLayer,
    );

    for (const region of regions) this.shapes.push(this.buildShape(region.id, region.name, region.owner, "country", region.polygons, this.countryLayer));
    for (const state of states) this.stateShapes.push(this.buildShape(state.id, state.name, "USA", "state", state.polygons, this.stateLayer));
    this.drawBorders();
    this.buildStateLabels();

    this.app.resize();
    this.centerOn(-96, 38, 13);
    this.bindInput();
    this.ready = true;
  }

  destroy() {
    this.destroyed = true;
    if (this.ready) this.app.destroy(true, { children: true });
  }

  private buildShape(id: string, name: string, owner: string, kind: Shape["kind"], polygons: number[][], layer: Container): Shape {
    const graphic = new Graphics();
    const rings: number[][] = [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const polygon of polygons) {
      const ring: number[] = [];
      for (let i = 0; i < polygon.length; i += 2) {
        const [x, y] = project(polygon[i], polygon[i + 1]);
        ring.push(x, y);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      rings.push(ring);
      graphic.poly(ring, true).fill(0xffffff);
    }
    layer.addChild(graphic);
    return { id, name, owner, kind, rings, bbox: [minX, minY, maxX, maxY], graphic };
  }

  private drawBorders() {
    for (const shape of this.shapes) {
      for (const ring of shape.rings) this.borderLayer.poly(ring, true);
    }
    this.borderLayer.stroke({ width: 1, color: BORDER_COLOR, pixelLine: true });
    for (const shape of this.stateShapes) {
      for (const ring of shape.rings) this.stateBorderLayer.poly(ring, true);
    }
    this.stateBorderLayer.stroke({ width: 1, color: 0x10161d, pixelLine: true, alpha: 0.9 });
  }

  private buildStateLabels() {
    const style = new TextStyle({ fontFamily: "Barlow Condensed", fontSize: 22, fontWeight: "700", fill: 0xe6e9ee, letterSpacing: 1 });
    for (const shape of this.stateShapes) {
      const [minX, minY, maxX, maxY] = shape.bbox;
      const label = new Text({ text: shape.id, style, resolution: 2 });
      label.anchor.set(0.5);
      label.alpha = 0.55;
      label.position.set((minX + maxX) / 2, (minY + maxY) / 2);
      label.label = `label:${shape.id}`;
      this.labelLayer.addChild(label);
    }
    this.updateLabelScale();
  }

  // a few states have label points that sit badly in their bbox center
  setStateLabelPositions(points: Record<string, [number, number]>) {
    for (const label of this.labelLayer.children) {
      const id = label.label?.replace("label:", "");
      const point = id ? points[id] : undefined;
      if (point) {
        const [x, y] = project(point[0], point[1]);
        label.position.set(x, y);
      }
    }
  }

  private updateLabelScale() {
    const scale = 1 / this.zoom;
    const visible = this.zoom > 9;
    for (const label of this.labelLayer.children) {
      label.scale.set(scale * 0.6);
      label.visible = visible;
    }
    this.drawMarkers();
  }

  // ---- colors ----

  setCountryColors(colorOf: (owner: string, regionId: string) => number) {
    for (const shape of this.shapes) shape.graphic.tint = colorOf(shape.owner, shape.id);
  }

  setStateColors(colorOf: (stateId: string) => number) {
    for (const shape of this.stateShapes) shape.graphic.tint = colorOf(shape.id);
  }

  setSelected(id: string | null) {
    this.selectedId = id;
    this.drawHighlight();
  }

  // ---- markers ----

  setMarkers(markers: MapMarker[]) {
    this.markers = markers;
    this.drawMarkers();
  }

  private drawMarkers() {
    this.markerLayer.removeChildren().forEach((child) => child.destroy());
    const scale = markerScale(this.zoom);
    for (const marker of this.markers) {
      const [x, y] = project(marker.lon, marker.lat);
      const g = new Graphics();
      const r = marker.size * scale * 0.5;
      if (marker.kind === "base") {
        g.rect(-r, -r, r * 2, r * 2).fill(marker.color).stroke({ width: 1, color: BORDER_COLOR, pixelLine: true });
      } else if (marker.kind === "army") {
        g.poly([-r * 1.4, r, r * 1.4, r, 0, -r * 1.2]).fill(marker.color).stroke({ width: 1, color: BORDER_COLOR, pixelLine: true });
      } else if (marker.kind === "project") {
        g.poly([0, -r * 1.3, r * 1.3, 0, 0, r * 1.3, -r * 1.3, 0]).fill(marker.color).stroke({ width: 1, color: BORDER_COLOR, pixelLine: true });
      } else if (marker.kind === "event") {
        g.circle(0, 0, r * 1.6).stroke({ width: 2 * scale, color: marker.color });
        g.circle(0, 0, r * 0.6).fill(marker.color);
      } else {
        g.circle(0, 0, r).fill(marker.color).stroke({ width: 1, color: BORDER_COLOR, pixelLine: true });
      }
      g.position.set(x, y);
      this.markerLayer.addChild(g);
    }
  }

  // ---- camera ----

  centerOn(lon: number, lat: number, zoom: number) {
    const [x, y] = project(lon, lat);
    this.zoom = zoom;
    this.world.scale.set(zoom);
    this.world.position.set(this.app.screen.width / 2 - x * zoom, this.app.screen.height / 2 - y * zoom);
    this.updateLabelScale();
  }

  private zoomAt(screenX: number, screenY: number, factor: number) {
    const next = Math.max(2.5, Math.min(160, this.zoom * factor));
    const worldX = (screenX - this.world.position.x) / this.zoom;
    const worldY = (screenY - this.world.position.y) / this.zoom;
    this.zoom = next;
    this.world.scale.set(next);
    this.world.position.set(screenX - worldX * next, screenY - worldY * next);
    this.updateLabelScale();
  }

  private bindInput() {
    const canvas = this.app.canvas;
    let dragging = false;
    let moved = 0;
    let lastX = 0;
    let lastY = 0;

    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      this.zoomAt(event.clientX - rect.left, event.clientY - rect.top, Math.exp(-event.deltaY * 0.0015));
    }, { passive: false });

    canvas.addEventListener("pointerdown", (event) => {
      dragging = true;
      moved = 0;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    });

    canvas.addEventListener("pointermove", (event) => {
      const rect = canvas.getBoundingClientRect();
      if (dragging) {
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        moved += Math.abs(dx) + Math.abs(dy);
        this.world.position.x += dx;
        this.world.position.y += dy;
        lastX = event.clientX;
        lastY = event.clientY;
      }
      const target = this.pick(event.clientX - rect.left, event.clientY - rect.top);
      const shape = target && target.kind !== "marker" ? this.findShape(target.kind, target.id) : null;
      if (shape !== this.hovered) {
        this.hovered = shape;
        this.drawHighlight();
      }
      canvas.style.cursor = target ? "pointer" : dragging ? "grabbing" : "default";
      this.onHover(target);
    });

    canvas.addEventListener("pointerup", (event) => {
      dragging = false;
      if (moved < 6) {
        const rect = canvas.getBoundingClientRect();
        this.onClick(this.pick(event.clientX - rect.left, event.clientY - rect.top));
      }
    });

    canvas.addEventListener("pointerleave", () => {
      this.hovered = null;
      this.drawHighlight();
      this.onHover(null);
    });
  }

  private findShape(kind: "state" | "country", id: string): Shape | null {
    if (kind === "state") return this.stateShapes.find((s) => s.id === id) ?? null;
    return this.shapes.find((s) => s.owner === id) ?? null;
  }

  // ---- picking ----

  pick(screenX: number, screenY: number): MapTarget | null {
    const x = (screenX - this.world.position.x) / this.zoom;
    const y = (screenY - this.world.position.y) / this.zoom;

    // markers first, they sit on top
    const scale = markerScale(this.zoom);
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const marker = this.markers[i];
      const [mx, my] = project(marker.lon, marker.lat);
      const r = Math.max(marker.size * scale * 0.5, 4 / this.zoom) * 1.3;
      if ((x - mx) ** 2 + (y - my) ** 2 <= r * r) {
        return { kind: "marker", id: marker.id, markerKind: marker.kind, name: marker.label ?? marker.id };
      }
    }
    for (const shape of this.stateShapes) {
      if (inside(shape, x, y)) return { kind: "state", id: shape.id, name: shape.name };
    }
    // last drawn wins (austria sits on top of the 1938 germany shape)
    for (let i = this.shapes.length - 1; i >= 0; i--) {
      const shape = this.shapes[i];
      if (inside(shape, x, y)) return { kind: "country", id: shape.owner, name: this.countryNames[shape.owner] ?? shape.name };
    }
    return null;
  }

  screenToLonLat(screenX: number, screenY: number): [number, number] {
    return unproject((screenX - this.world.position.x) / this.zoom, (screenY - this.world.position.y) / this.zoom);
  }

  // ---- highlight ----

  private drawHighlight() {
    const g = this.highlightLayer;
    g.clear();
    const outline = (shapes: Shape[], color: number, width: number) => {
      for (const shape of shapes) for (const ring of shape.rings) g.poly(ring, true);
      g.stroke({ width: width / this.zoom, color });
    };
    if (this.selectedId) {
      const selected = [
        ...this.stateShapes.filter((s) => s.id === this.selectedId),
        ...this.shapes.filter((s) => s.owner === this.selectedId),
      ];
      outline(selected, SELECT_COLOR, 2);
    }
    if (this.hovered) {
      const group = this.hovered.kind === "state" ? [this.hovered] : this.shapes.filter((s) => s.owner === this.hovered!.owner);
      outline(group, HOVER_COLOR, 1.5);
    }
  }
}

// markers keep roughly the same size on screen, growing a little as you zoom in
function markerScale(zoom: number): number {
  return Math.pow(zoom / 12, 0.35) / zoom;
}

function inside(shape: Shape, x: number, y: number): boolean {
  const [minX, minY, maxX, maxY] = shape.bbox;
  if (x < minX || x > maxX || y < minY || y > maxY) return false;
  // rings are separate outer shapes (islands etc), so any hit counts
  for (const ring of shape.rings) if (pointInRing(ring, x, y)) return true;
  return false;
}

function pointInRing(ring: number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
