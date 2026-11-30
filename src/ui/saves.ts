// save slots in localStorage, plus export and import as .json files

import { deserializeGame, serializeGame, type GameState } from "../core";
import { describeGame } from "./metrics";

const PREFIX = "mandate.save.";
export const SLOTS = ["1", "2", "3", "autosave"];

export interface SaveEntry {
  slot: string;
  label: string;
}

export function saveToSlot(game: GameState, slot: string): void {
  localStorage.setItem(PREFIX + slot, serializeGame(game, describeGame(game)));
}

export function loadFromSlot(slot: string): GameState {
  const text = localStorage.getItem(PREFIX + slot);
  if (!text) throw new Error("that slot is empty");
  return deserializeGame(text).game;
}

export function listSaves(): SaveEntry[] {
  const out: SaveEntry[] = [];
  for (const slot of SLOTS) {
    try {
      const text = localStorage.getItem(PREFIX + slot);
      if (!text) continue;
      const parsed = JSON.parse(text) as { label?: string };
      out.push({ slot, label: parsed.label ?? "Saved game" });
    } catch {
      // a broken slot just doesn't show up
    }
  }
  return out;
}

export function exportSave(game: GameState): void {
  const blob = new Blob([serializeGame(game, describeGame(game))], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mandate-${describeGame(game).replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function importSaveFile(file: File): Promise<GameState> {
  return deserializeGame(await file.text()).game;
}
