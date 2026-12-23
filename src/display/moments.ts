import type { Pet } from '../sim/pet';

/** A big event in a pet's life, played partly on the pixel screen and partly over the whole page. */
export type Moment =
  | { kind: 'hatch' | 'grow'; time: number; before: Pet; after: Pet }
  | { kind: 'farewell'; time: number; pet: Pet };

/** Milliseconds from the start. The pixel screen and the page share these to stay in step. */
export const HATCH = { cracks: [500, 1200, 1900], burst: 2500 } as const;
export const GROW = { burst: 2100 } as const;
/** After the burst the pet leaps out of the screen, hangs in the air, and drops back in. */
export const LEAP = { up: 700, top: 2500, landed: 3100, end: 4700 } as const;
export const FAREWELL = { leaves: 1400, words: 3400, end: 7200 } as const;

export const burstAt = (kind: 'hatch' | 'grow') => (kind === 'hatch' ? HATCH : GROW).burst;

/** Where the pet stands on the pixel screen, and its scale there. */
export const STAND = { x: 48, floor: 62, scale: 2 } as const;

/** A repeatable random number from 0 to 1, so every frame agrees about every particle. */
export function noise(n: number): number {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
}

/** When a pixel of a departing pet lets go: the top ones first, with some scatter. */
export const departsAt = (x: number, y: number) => FAREWELL.leaves + (y - 20) * 38 + noise(y * 96 + x) * 700;
