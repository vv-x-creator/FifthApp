import { GIFTS, isArt, type Gift } from './family/protocol';
import { isGreeting, type Greeting } from './family/greetings';

/** Gifts bought with coins, to be brought along on a visit: what they cost, and the letter they travel as. */
export const PRESENTS = {
  chocolate: { code: 'c', price: 5 },
  candle: { code: 'k', price: 6 },
  socks: { code: 's', price: 8 },
  book: { code: 'b', price: 10 },
  teddy: { code: 't', price: 15 },
  necklace: { code: 'n', price: 25 },
} as const;
export type Present = keyof typeof PRESENTS;
export const PRESENT_KINDS = Object.keys(PRESENTS) as Present[];

/** Something a visitor brought, on which day, and what they said with it. */
export interface KeptGift { kind: Gift | Present | 'drawing'; nick: string; day: number; note?: Greeting; /** The pixels of a drawing. */ art?: string }
export const MAX_GIFTS = 60;
export const isKeptGift = (value: unknown): value is KeptGift => {
  const { kind, nick, day, note, art } = (value ?? {}) as Partial<KeptGift>;
  return (GIFTS.includes(kind as Gift) || PRESENT_KINDS.includes(kind as Present) || (kind === 'drawing' && isArt(art))) && typeof nick === 'string' && Number.isInteger(day)
    && (note === undefined || (typeof note === 'string' && isGreeting(note)));
};

/** They travel as postcards, so that the server needn't know them and older games leave them waiting. */
export const asPresent = (present: Present, note: Greeting | null): string => `p:${PRESENTS[present].code}:${note ?? ''}`;
export function presentIn(text: string): { present: Present; note: Greeting | null } | null {
  const [prefix, code, note = ''] = text.split(':');
  const present = prefix === 'p' && PRESENT_KINDS.find((kind) => PRESENTS[kind].code === code);
  return present ? { present, note: isGreeting(note) ? note : null } : null;
}
