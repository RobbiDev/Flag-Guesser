// seeded random numbers. mulberry32: tiny, fast and good enough for a game.
// each module gets its own stream so adding a random call in one module
// never shifts the numbers another module sees.

export interface Rng {
  next: () => number; // 0 <= n < 1
  int: (min: number, max: number) => number; // inclusive
  chance: (probability: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
  normal: (mean?: number, spread?: number) => number;
  // the current internal state, so the engine can store it back into the game
  state: () => number;
}

export function mulberry32Step(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [next, value];
}

export function createRng(seedState: number): Rng {
  let current = seedState >>> 0;
  const next = () => {
    const [state, value] = mulberry32Step(current);
    current = state;
    return value;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (probability) => next() < probability,
    pick: (items) => {
      if (items.length === 0) throw new Error("rng.pick on empty list");
      return items[Math.floor(next() * items.length)];
    },
    normal: (mean = 0, spread = 1) => {
      // box-muller, using two draws
      const u = Math.max(next(), 1e-9);
      const v = next();
      return mean + spread * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    state: () => current,
  };
}

// turn a string into a 32 bit number (fnv-1a), used to give each module its own stream
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function streamSeed(seed: number, moduleId: string): number {
  return (hashString(moduleId) ^ Math.imul(seed >>> 0, 0x9e3779b1)) >>> 0;
}
