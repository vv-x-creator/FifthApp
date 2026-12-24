import { SEEDS, type Seed } from '../app/save';

/** Messages between phones that aren't for reading as such. They travel as postcards, and older games leave them unread until they're updated. */
export const EGG_ASK = 'egg:ask';
export const EGG_YES = 'egg:yes';
export const EGG_NO = 'egg:no';
const WATER = 'water:';
export const asWater = (seed: Seed): string => WATER + seed;

export type Favour = { kind: 'water'; seed: Seed } | { kind: 'ask' | 'yes' | 'no' };

export function favourIn(text: string): Favour | null {
  switch (text) {
    case EGG_ASK: return { kind: 'ask' };
    case EGG_YES: return { kind: 'yes' };
    case EGG_NO: return { kind: 'no' };
  }
  const seed = text.startsWith(WATER) && SEEDS.find((s) => s === text.slice(WATER.length));
  return seed ? { kind: 'water', seed } : null;
}
