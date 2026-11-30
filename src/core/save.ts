// save format. a save is the whole game plus a small header.

import { z } from "zod";
import { STATE_VERSION } from "./engine";
import type { GameState } from "./types";

export const SAVE_FORMAT = "mandate-save";

const saveSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  version: z.number().int(),
  label: z.string(),
  game: z.object({
    meta: z.object({
      seed: z.number(),
      day: z.number().int(),
      scenarioId: z.string(),
      version: z.number().int(),
    }),
    rng: z.record(z.number()),
    modules: z.record(z.unknown()),
    pendingEvents: z.array(z.object({ type: z.string(), source: z.string() }).passthrough()),
  }),
});

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: number;
  label: string;
  game: GameState;
}

export function serializeGame(game: GameState, label: string): string {
  const save: SaveFile = { format: SAVE_FORMAT, version: STATE_VERSION, label, game };
  return JSON.stringify(save);
}

export function deserializeGame(text: string): SaveFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("that file isn't valid json");
  }
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) throw new Error("that file isn't a Mandate save");
  if (parsed.data.version > STATE_VERSION) throw new Error("that save is from a newer version of the game");
  return parsed.data as unknown as SaveFile;
}
