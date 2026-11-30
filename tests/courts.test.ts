// historical rulings land with their real split in historical mode

import { describe, expect, it } from "vitest";
import { runDays } from "../src/core";
import { courtsApi } from "../src/modules/courts";
import { startGame } from "./helpers";

describe("historical rulings", () => {
  it("United States v. Butler is decided 6 to 3", () => {
    for (const seed of [1, 2, 3, 1936]) {
      const { game, registry } = startGame(seed);
      const after = runDays(game, registry, 7);
      const butler = courtsApi.getDecided(after).find((c) => c.name === "United States v. Butler");
      expect(butler?.result).toMatchObject({ strike: true, votes: 6, against: 3 });
    }
  });
});
