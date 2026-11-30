// helpers for the top bar's hover details: turn a list of modifiers into reasons

import type { Modifier } from "../core";
import type { StatReason } from "./contrib";

export function reasonsFrom(modifiers: Modifier[], format: (v: number) => string, opts: { lowerIsBetter?: boolean; min?: number; limit?: number } = {}): StatReason[] {
  const min = opts.min ?? 0.05;
  const list = modifiers.filter((m) => Math.abs(m.value) >= min).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, opts.limit ?? 6);
  const top = Math.max(...list.map((m) => Math.abs(m.value)), 1e-9);
  return list.map((m) => ({
    label: m.label,
    text: format(m.value),
    good: opts.lowerIsBetter ? m.value < 0 : m.value > 0,
    weight: Math.abs(m.value) / top,
  }));
}

export const signed = (v: number, places = 1) => `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v).toFixed(places)}`;
