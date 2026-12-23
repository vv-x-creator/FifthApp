import { PRESENT } from '../display/moments';
import type { Cue } from './interlude';

/** The sounds of a present that begins at `start`. */
export const unwrapCues = (start: number): Cue[] => [
  [start + PRESENT.landed, 'land'],
  ...PRESENT.shakes.map((at): Cue => [start + at, 'crack']),
  [start + PRESENT.open, 'burst'],
  [start + PRESENT.open + 300, 'fanfare'],
];
