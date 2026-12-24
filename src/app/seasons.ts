import type { Sprite } from '../display/screen';
import { BEER, CANDY, CINNAMON_BUN, CRAYFISH, CREAM_BUN, CREAM_CAKE, DOUGHNUT, FLUTE, GINGERBREAD, GLASS, HEART_COOKIE, HOT_DOG, MUG, PUDDING, SAUSAGE, SNAPS, STAR_TART } from '../display/sprites';
import { dayOf, easter } from '../family/protocol';
import type { Season as Sale } from '../home';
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
  valentine: { food: 'cookie', plate: HEART_COOKIE, drink: SPARKLING },
  shrove: { food: 'creambun', plate: CREAM_BUN, drink: GLOGI },
  easter: { food: 'pudding', plate: PUDDING, drink: WINE },
  vappu: { food: 'doughnut', plate: DOUGHNUT, drink: SPARKLING },
  mothers: { food: 'cake', plate: CREAM_CAKE, drink: SPARKLING },
  midsummer: { food: 'sausage', plate: SAUSAGE, drink: BEER_MUG },
  crayfish: { food: 'crayfish', plate: CRAYFISH, drink: { word: 'snaps', glass: SNAPS } },
  halloween: { food: 'candy', plate: CANDY, drink: WINE },
  fathers: { food: 'cinnamon', plate: CINNAMON_BUN, drink: BEER_MUG },
  independence: { food: 'tart', plate: STAR_TART, drink: SPARKLING },
} satisfies Record<string, Season>;
export type SeasonId = keyof typeof SEASONS;

const secondSunday = (year: number, month: number) => {
  const eighth = dayOf(year, month, 8);
  return eighth + ((7 - new Date(eighth * 86_400_000).getUTCDay()) % 7);
};

/** The feast going on, by the phone's own calendar. */
export function seasonAt(now: number): SeasonId | null {
  const date = new Date(now);
  const year = date.getFullYear();
  const today = dayOf(year, date.getMonth(), date.getDate());
  const between = (from: number, to: number) => today >= from && today <= to;
  if (today >= dayOf(year, 11, 30) || today === dayOf(year, 0, 1)) return 'newyear';
  if (between(dayOf(year, 1, 13), dayOf(year, 1, 14))) return 'valentine';
  // Shrove Sunday to Shrove Tuesday.
  if (between(easter(year) - 49, easter(year) - 47)) return 'shrove';
  // From Palm Sunday to Easter Monday.
  if (between(easter(year) - 7, easter(year) + 1)) return 'easter';
  if (between(dayOf(year, 3, 28), dayOf(year, 4, 2))) return 'vappu';
  // The second Sunday of the month, and the day before.
  const parents = (month: number) => { const sunday = secondSunday(year, month); return between(sunday - 1, sunday); };
  if (parents(4)) return 'mothers';
  if (between(dayOf(year, 9, 28), dayOf(year, 10, 1))) return 'halloween';
  if (parents(10)) return 'fathers';
  if (today === dayOf(year, 11, 6)) return 'independence';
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
  if (id) return { word: SEASONS[id].food, plate: SEASONS[id].plate };
  return isChristmas(now) ? { word: 'gingerbread', plate: GINGERBREAD } : null;
}

export function seasonalDrink(now: number): Drink {
  const id = seasonAt(now);
  return id ? SEASONS[id].drink : isChristmas(now) ? GLOGI : WINE;
}

/** Whether decorations of a season are in the shops. They're good all year round once bought. */
export function onSale(sale: Sale | null, now: number): boolean {
  const month = new Date(now).getMonth();
  switch (sale) {
    case null: return true;
    case 'christmas': return isChristmas(now);
    case 'autumn': return month === 9 || month === 10;
    default: return seasonAt(now) === sale;
  }
}
