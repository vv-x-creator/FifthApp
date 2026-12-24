/**
 * What the game tells of after an update (src/app/whats-new.ts). A new release goes last, with the next number.
 * Each feature needs its words in `whatsNew.pages` and a picture. Children read this too: nothing here may
 * hint that the age one gives makes a difference.
 */
export const WHATS_NEW = [
  { id: 1, features: ['visits', 'quick', 'weather'] },
  { id: 2, features: ['wall', 'drawing'] },
  { id: 3, features: ['year', 'contest', 'birthday'] },
  { id: 4, features: ['tricks', 'story'] },
  { id: 5, features: ['circus', 'book', 'spring'] },
] as const;

export type Feature = (typeof WHATS_NEW)[number]['features'][number];
export const LATEST_NEWS = Math.max(...WHATS_NEW.map(({ id }) => id));
