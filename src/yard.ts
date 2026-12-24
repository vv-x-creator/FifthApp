import type { Season } from './home';

/** What a player can bring to the yard that the whole family shares. */
export const YARD_ITEMS = ['gnome', 'mailbox', 'bench', 'birdhouse', 'lantern', 'sandpit', 'flamingo', 'flagpole', 'hammock', 'windmill', 'well', 'spruce', 'jackolantern'] as const;
export type YardItem = (typeof YARD_ITEMS)[number];
const ABOUT: Record<YardItem, { price: number; season?: Season }> = {
  gnome: { price: 10 }, mailbox: { price: 12 }, bench: { price: 15 }, birdhouse: { price: 15 }, lantern: { price: 18 }, sandpit: { price: 20 }, flamingo: { price: 25 },
  flagpole: { price: 30 }, hammock: { price: 35 }, windmill: { price: 40 }, well: { price: 45 },
  spruce: { price: 20, season: 'christmas' }, jackolantern: { price: 12, season: 'autumn' },
};
/** Everyone's corner has room for this many. */
export const YARD_ROOM = 3;

export const yardPrice = (item: YardItem) => ABOUT[item].price;
export const yardSeason = (item: YardItem): Season | null => ABOUT[item].season ?? null;
const isYardItem = (value: unknown): value is YardItem => YARD_ITEMS.includes(value as YardItem);

/** Keeps what this version of the game knows, and only as much as there's room for. */
export const tidyYard = (value: unknown): YardItem[] => (Array.isArray(value) ? [...new Set(value.filter(isYardItem))].slice(-YARD_ROOM) : []);
export const tidyYardOwned = (value: unknown): YardItem[] => (Array.isArray(value) ? [...new Set(value.filter(isYardItem))] : []);

/** Puts something in the yard, in place of the oldest thing if it's full, or away. */
export const toggleYard = (placed: YardItem[], item: YardItem): YardItem[] =>
  placed.includes(item) ? placed.filter((other) => other !== item) : [...placed, item].slice(-YARD_ROOM);
