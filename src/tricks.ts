import { TRICKS, type ActKind, type Trick } from './family/protocol';
import type { Pet } from './sim/pet';

/** How many lessons each trick has had. */
export type Tricks = Partial<Record<Trick, number>>;

/** Lessons it takes to learn a trick. */
export const LESSONS = 3;
/** A pet has the patience for one trick's worth of lessons a day. */
export const LESSONS_A_DAY = 3;
/** The hand sign for each trick: the buttons to press, in order. */
export const SIGNS: Record<Trick, string> = { spin: 'ABA', bow: 'AAB', roll: 'ABBA', juggle: 'BABA', handstand: 'BBAAB', flip: 'ABABB' };

export const isTrick = (value: ActKind | Trick): value is Trick => TRICKS.includes(value as Trick);
export function tidyTricks(value: unknown): Tricks {
  const known = Object.entries(typeof value === 'object' && value !== null ? value : {});
  return Object.fromEntries(known.filter(([trick, n]) => isTrick(trick as Trick) && Number.isInteger(n) && n > 0).map(([trick, n]) => [trick, Math.min(LESSONS, n)]));
}

/** The tricks a pet can do, in the order of the list. */
export const knownTricks = ({ tricks }: Pick<Pet, 'tricks'>): Trick[] => TRICKS.filter((trick) => tricks[trick] === LESSONS);
