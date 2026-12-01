// event text: no option shows a raw {placeholder}

import { describe, expect, it } from "vitest";
import { EVENTS } from "../src/modules/events/data/events";
import { describeEffect, fillText } from "../src/modules/events";
import { startGame } from "./helpers";

const holes = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

describe("event text", () => {
  it("only uses placeholders in options that the event itself names (so they're filled when it fires)", () => {
    for (const def of EVENTS) {
      const known = new Set([def.title, def.text, def.headline ?? "", def.kicker ?? ""].flatMap(holes));
      for (const o of def.options) for (const h of holes(o.label)) expect(known.has(h), `${def.id}/${o.id}: {${h}}`).toBe(true);
    }
  });

  it("fills option labels and names the country on opinion chips", () => {
    const { game } = startGame(1);
    const mole = EVENTS.find((e) => e.id === "mole_found")!;
    const vars = { agency: "FBI", country: "JPN", countryName: "Japan", moleId: "m1" };
    expect(fillText(mole.options[1].label, vars)).toBe("Turn him. Feed Japan whatever we want.");
    expect(describeEffect(game, mole.options[0].effects[0], undefined, vars)).toBe("Japan's opinion of us -10");
  });
});
