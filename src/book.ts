/** What there is to collect. The book belongs to the player, so it outlives every pet. */
export const FISH_KINDS = ['perch', 'roach', 'vendace', 'bream', 'pike', 'zander', 'whitefish', 'trout', 'salmon', 'burbot', 'goldfish', 'boot'] as const;
export const PLANT_KINDS = ['strawberry', 'sunflower', 'pumpkin'] as const;
export const FIND_KINDS = ['feather', 'acorn', 'cone', 'shell', 'clover', 'ladybird', 'snail', 'leaf', 'stone'] as const;
/** What there is to bring home from each place. */
export const SOUVENIRS = {
  lapland: ['bell', 'antler', 'cup', 'mitten'],
  islands: ['lighthouse', 'anchor', 'gull', 'bottle'],
  city: ['tram', 'ticket', 'snowglobe', 'pretzel'],
} as const;
export type Place = keyof typeof SOUVENIRS;
export const PLACES = Object.keys(SOUVENIRS) as Place[];
export type Souvenir = (typeof SOUVENIRS)[Place][number];
export const BOOK = { fish: FISH_KINDS, nature: [...PLANT_KINDS, ...FIND_KINDS], trips: [...SOUVENIRS.lapland, ...SOUVENIRS.islands, ...SOUVENIRS.city] } as const;
export type BookPage = keyof typeof BOOK;
export type FishKind = (typeof FISH_KINDS)[number];
export type FindKind = (typeof FIND_KINDS)[number];
export type BookItem = Souvenir | FishKind | FindKind | (typeof PLANT_KINDS)[number];
/** How many of each there are. */
export type Book = Partial<Record<BookItem, number>>;

export const BOOK_ITEMS: readonly BookItem[] = [...BOOK.fish, ...BOOK.nature, ...BOOK.trips];
export const pageOf = (item: BookItem): BookPage => (Object.keys(BOOK) as BookPage[]).find((page) => (BOOK[page] as readonly string[]).includes(item))!;
export const isBookItem = (value: unknown): value is BookItem => BOOK_ITEMS.includes(value as BookItem);
export const collected = (book: Book, page: BookPage): number => BOOK[page].filter((item) => book[item]).length;
export const isFull = (book: Book, page: BookPage): boolean => collected(book, page) === BOOK[page].length;

const MANY = 99;
export const addTo = (book: Book, item: BookItem): Book => ({ ...book, [item]: Math.min(MANY, (book[item] ?? 0) + 1) });
export function tidyBook(value: unknown): Book {
  const known = Object.entries(typeof value === 'object' && value !== null ? value : {});
  return Object.fromEntries(known.filter(([item, n]) => isBookItem(item) && Number.isInteger(n) && n > 0 && n <= MANY));
}

/** How often each one bites. */
const SHOAL: Record<FishKind, number> = {
  perch: 22, roach: 22, vendace: 14, bream: 11, pike: 9, zander: 7, whitefish: 6, boot: 5, trout: 4, salmon: 2.5, burbot: 2, goldfish: 1,
};
export const isRare = (item: BookItem): boolean => pageOf(item) === 'fish' && SHOAL[item as FishKind] < 3;

/** What's on the hook. Burbot is caught in winter, but one may stray by in summer too. */
export function nextFish(rng: () => number, now: number): FishKind {
  const month = new Date(now).getMonth();
  const often = (fish: FishKind) => SHOAL[fish] * (fish === 'burbot' && (month === 11 || month <= 2) ? 5 : 1);
  let left = rng() * FISH_KINDS.reduce((sum, fish) => sum + often(fish), 0);
  return FISH_KINDS.find((fish) => (left -= often(fish)) < 0) ?? 'perch';
}

/** What turns up in the garden. More often than not it's something that's still missing. */
export function nextFind(rng: () => number, book: Book): FindKind {
  const missing = FIND_KINDS.filter((item) => !book[item]);
  const among = missing.length && rng() < 0.6 ? missing : FIND_KINDS;
  return among[Math.floor(rng() * among.length)]!;
}

/** What the pet brings home. Something new, as long as the place has anything new left. */
export function nextSouvenir(rng: () => number, place: Place, book: Book): Souvenir {
  const missing = SOUVENIRS[place].filter((item) => !book[item]);
  const among: readonly Souvenir[] = missing.length ? missing : SOUVENIRS[place];
  return among[Math.floor(rng() * among.length)]!;
}

/** Things travel between relatives as postcards with these words, which older games leave unread until they're updated. */
const GIFT = 'gift:';
export const asGift = (item: BookItem): string => GIFT + item;
export function giftIn(text: string): BookItem | null {
  const item = text.startsWith(GIFT) ? text.slice(GIFT.length) : null;
  return isBookItem(item) ? item : null;
}
