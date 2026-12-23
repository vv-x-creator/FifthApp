/** A random source returning numbers in [0, 1). */
export type Rng = () => number;

/** One mulberry32 step: returns the value and the next seed, so state stays serializable. */
export function nextRandom(seed: number): { value: number; seed: number } {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next };
}

export function makeRng(seed: number): Rng {
  let current = seed;
  return () => {
    const result = nextRandom(current);
    current = result.seed;
    return result.value;
  };
}
