// a terrain worker: makes the pixels of terrain tiles off the main thread, so panning stays smooth
import { terrainPixels } from "./terrainCore";

self.onmessage = (e: MessageEvent<{ id: number; lv: number; ix: number; iy: number; n: number }>) => {
  const { id, lv, ix, iy, n } = e.data;
  const px = terrainPixels(lv, ix, iy, n);
  (self as unknown as Worker).postMessage({ id, px }, [px.buffer]);
};
