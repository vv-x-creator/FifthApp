/** Things for the pet's home. They belong to the player, so every pet that follows lives with them too. */
export const HOME_ITEMS = [
  'stripes', 'dots', 'stars', 'painting', 'clock', 'window', 'bookshelf', 'sofa', 'bed', 'plant', 'lamp', 'aquarium',
  'flowers', 'appletree', 'pond', 'swing',
] as const;
export type HomeItem = (typeof HOME_ITEMS)[number];

/** Where each goes, with room for one in each place, and what it costs. */
const ABOUT: Record<HomeItem, { place: string; price: number }> = {
  stripes: { place: 'wall', price: 10 }, dots: { place: 'wall', price: 10 }, stars: { place: 'wall', price: 20 },
  painting: { place: 'picture', price: 12 }, clock: { place: 'picture', price: 18 }, window: { place: 'picture', price: 30 },
  bookshelf: { place: 'left', price: 20 }, sofa: { place: 'left', price: 25 }, bed: { place: 'left', price: 40 },
  plant: { place: 'right', price: 10 }, lamp: { place: 'right', price: 18 }, aquarium: { place: 'right', price: 45 },
  flowers: { place: 'flowers', price: 10 }, appletree: { place: 'tree', price: 30 }, pond: { place: 'pond', price: 40 }, swing: { place: 'swing', price: 60 },
};
const INDOORS = ['wall', 'picture', 'left', 'right'];

export const priceOf = (item: HomeItem) => ABOUT[item].price;
export const isIndoors = (item: HomeItem) => INDOORS.includes(ABOUT[item].place);
export const isHomeItem = (value: unknown): value is HomeItem => HOME_ITEMS.includes(value as HomeItem);

/** Keeps what this version of the game knows, and only one per place. */
export function tidyHome(value: unknown): HomeItem[] {
  const known = Array.isArray(value) ? value.filter(isHomeItem) : [];
  return known.filter((item, i) => known.findIndex((other) => ABOUT[other].place === ABOUT[item].place) === i);
}

/** Puts something in place of what was there, or away. */
export const toggleHome = (placed: HomeItem[], item: HomeItem): HomeItem[] =>
  placed.includes(item) ? placed.filter((other) => other !== item) : [...placed.filter((other) => ABOUT[other].place !== ABOUT[item].place), item];
