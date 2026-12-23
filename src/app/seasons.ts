import type { Sprite } from '../display/screen';
import { BEER, CRAYFISH, DOUGHNUT, FLUTE, GLASS, HOT_DOG, MUG, PUDDING, SAUSAGE, SNAPS } from '../display/sprites';
import type { Messages } from '../i18n';
import { isChristmas } from './wardrobe';

type Word = keyof Messages['list'];
export interface Drink { word: Word; glass: Sprite; hot?: boolean }
interface Season { food: Word; plate: Sprite; drink: Drink }

const WINE: Drink = { word: 'wine', glass: GLASS };
const GLOGI: Drink = { word: 'glogi', glass: MUG, hot: true };
export const SPARKLING: Drink = { word: 'sparkling', glass: FLUTE };
export const BEER_MUG: Drink = { word: 'beer', glass: BEER };

const SEASONS = {
  newyear: { food: 'hotdog', plate: HOT_DOG, drink: SPARKLING },
  easter: { food: 'pudding', plate: PUDDING, drink: WINE },
  vappu: { food: 'doughnut', plate: DOUGHNUT, drink: SPARKLING },
  midsummer: { food: 'sausage', plate: SAUSAGE, drink: BEER_MUG },
  crayfish: { food: 'crayfish', plate: CRAYFISH, drink: { word: 'snaps', glass: SNAPS } },
} satisfies Record<string, Season>;
export type SeasonId = keyof typeof SEASONS;

/** Days since 1970 of a calendar day; months count from 0. */
const dayOf = (year: number, month: number, date: number) => Date.UTC(year, month, date) / 86_400_000;

/** Easter Sunday, by the anonymous Gregorian algorithm. */
function easter(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return dayOf(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** The feast going on, by the phone's own calendar. */
export function seasonAt(now: number): SeasonId | null {
  const date = new Date(now);
  const year = date.getFullYear();
  const today = dayOf(year, date.getMonth(), date.getDate());
  const between = (from: number, to: number) => today >= from && today <= to;
  if (today >= dayOf(year, 11, 30) || today === dayOf(year, 0, 1)) return 'newyear';
  // From Palm Sunday to Easter Monday.
  if (between(easter(year) - 7, easter(year) + 1)) return 'easter';
  if (between(dayOf(year, 3, 28), dayOf(year, 4, 2))) return 'vappu';
  // Midsummer Day is the Saturday from the 20th to the 26th of June.
  const twentieth = dayOf(year, 5, 20);
  const midsummer = twentieth + (6 - new Date(twentieth * 86_400_000).getUTCDay());
  if (between(midsummer - 3, midsummer + 1)) return 'midsummer';
  if (between(dayOf(year, 6, 21), dayOf(year, 7, 31))) return 'crayfish';
  return null;
}

export const isNewYear = (now: number) => seasonAt(now) === 'newyear';

/** What's on the table just now, for pets of every age. */
export function seasonalFood(now: number): { word: Word; plate: Sprite } | null {
  const id = seasonAt(now);
  return id && { word: SEASONS[id].food, plate: SEASONS[id].plate };
}

export function seasonalDrink(now: number): Drink {
  const id = seasonAt(now);
  return id ? SEASONS[id].drink : isChristmas(now) ? GLOGI : WINE;
}
