// every number that something else pushes on carries where the push came from.
// this is what the "why?" button reads.

export interface Modifier {
  value: number;
  source: string; // machine id, like "law:social_security"
  label: string; // what the player sees, like "Social Security Act"
}

export function sumModifiers(base: number, modifiers: readonly Modifier[]): number {
  let total = base;
  for (const modifier of modifiers) total += modifier.value;
  return total;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

// round so tiny float noise doesn't pile up in saves
export function round(value: number, places = 4): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
