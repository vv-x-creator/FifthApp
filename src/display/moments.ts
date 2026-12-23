import type { Pet } from '../sim/pet';
import type { Sprite } from './screen';

/** A big event in a pet's life, played partly on the pixel screen and partly over the whole page. */
export type Moment =
  | { kind: 'hatch' | 'grow'; time: number; before: Pet; after: Pet }
  | { kind: 'farewell'; time: number; pet: Pet }
  | { kind: 'record'; time: number; pet: Pet; previous: number; score: number; title: string; words: string }
  | { kind: 'present'; time: number; item: Sprite; to: { x: number; y: number; scale: number }; title: string; words: string }
  | { kind: 'triumph'; time: number; pet: Pet; guests: Pet[]; title: string; words: string }
  /** New Year's Eve: over everything, for as long as the party lasts. */
  | { kind: 'fireworks'; time: number }
  | { kind: 'leave' | 'return'; time: number; pet: Pet; words: string };

/** Milliseconds from the start. The pixel screen and the page share these to stay in step. */
export const HATCH = { cracks: [500, 1200, 1900], burst: 2500 } as const;
export const GROW = { burst: 2100 } as const;
/** After the burst the pet leaps out of the screen, hangs in the air, and drops back in. */
export const LEAP = { up: 700, top: 2500, landed: 3100, end: 4700 } as const;
/** A new high score: the pet leaps out as above, while the score counts up and a crown comes down. */
export const RECORD = {
  up: 700, count: 800, counted: 1800, crowned: 2200, fireworks: [1800, 2400, 2900, 3400], top: 4300, landed: 4900, end: 5400,
} as const;
/** A present drops in, shakes, and bursts open. What was in it then drops into the pixel screen at `to`. */
export const PRESENT = { landed: 500, shakes: [900, 1400], open: 1900, top: 3700, end: 4200 } as const;
/** Off on holiday: the pet leaps into a plane, which flies away with it. */
export const LEAVE = { up: 700, parked: 900, off: 1700, end: 3000 } as const;
/** Back again: the plane brings the pet, which jumps down into the toy. */
export const RETURN = { parked: 1000, jump: 1500, landed: 2000, end: 2900 } as const;
/** The family reached its goal: the pet leaps out, and its relatives come running. */
export const TRIUMPH = { up: 700, guests: 700, words: 1500, fireworks: [1500, 2100, 2700, 3300, 3900], top: 4700, landed: 5300, end: 6200 } as const;
export const FAREWELL = { leaves: 1400, words: 3400, end: 7200 } as const;

export const burstAt = (kind: 'hatch' | 'grow') => (kind === 'hatch' ? HATCH : GROW).burst;

/** Where the pet stands on the pixel screen, and its scale there. */
export const STAND = { x: 48, floor: 62, scale: 2 } as const;

/** The score to show while counting up from the old best. */
export function countedScore(time: number, previous: number, score: number): number {
  const t = Math.max(0, Math.min(1, (time - RECORD.count) / (RECORD.counted - RECORD.count)));
  return Math.round(previous + (score - previous) * (1 - (1 - t) ** 2));
}

/** A repeatable random number from 0 to 1, so every frame agrees about every particle. */
export function noise(n: number): number {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
}

/** When a pixel of a departing pet lets go: the top ones first, with some scatter. */
export const departsAt = (x: number, y: number) => FAREWELL.leaves + (y - 20) * 38 + noise(y * 96 + x) * 700;
