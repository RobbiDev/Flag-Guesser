import { describe, expect, it } from "vitest";
import { Glide } from "./motion";

describe("troop glide", () => {
  it("turns a jump into small steps and gets there in about a second", () => {
    const g = new Glide();
    let t = 0;
    g.step(["d1"], [0, 0], 16, 1, t);
    // the sim drops it 120 pixels away (a county taken)
    let last = 0, biggest = 0;
    for (let f = 0; f < 90; f++) {
      t += 16.7;
      const at = g.step(["d1"], [120, 0], 16.7, 1, t).at[0];
      biggest = Math.max(biggest, at - last);
      last = at;
    }
    expect(biggest).toBeLessThan(13);
    expect(last).toBeGreaterThan(118);
  });

  it("a division that splits off slides out from where its stack was", () => {
    const g = new Glide();
    g.step(["d1", "d2"], [50, 50], 16, 1, 0);
    const first = g.step(["d2"], [90, 50], 16.7, 1, 16.7).at;
    expect(first[0]).toBeGreaterThan(50);
    expect(first[0]).toBeLessThan(60);
  });

  it("a very long jump just appears", () => {
    const g = new Glide();
    // 800 map units at 2 pixels each: 1600 pixels across the screen
    g.step(["d1"], [0, 0], 16, 2, 0);
    expect(g.step(["d1"], [800, 0], 16.7, 2, 16.7).at[0]).toBe(800);
  });
});
