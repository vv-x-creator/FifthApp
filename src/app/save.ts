import { LATEST_NEWS } from './releases';
import { newYearLog, type YearLog, type YearReview } from './year-log';
import { hasGlyph } from '../display/font';
import { TOWNS, TRICKS, type Trick, isCardReport, isDuelReport, isLog, isNeeds, isScore, isStayReport, isTaken, isThrow, isVisit, isWins, isBirthday, WEEKENDS, weekOf, type CardReport, type CareLog, type Town, type DuelReport, type ScoreReport, type StayReport, type ThrowReport, type VisitReport, type WinReport } from '../family/protocol';
import { PLACES, PLANT_KINDS, tidyBook, type Book, type Place } from '../book';
import { isKeptGift, MAX_GIFTS, type KeptGift } from '../gifts';
import { isHomeItem, tidyHome, type HomeItem } from '../home';
import { MAX_SKILL, tidyHobby, tidyPractice } from '../hobby';
import { tidyTricks } from '../tricks';
import { isOutfit, tidyOutfits, type Outfit } from '../outfits';
import { MESSAGES, type GameId, type Language } from '../i18n';
import { tidyPhotos, type Photo } from '../photo';
import { tidyYard, tidyYardOwned, type YardItem } from '../yard';
import { ageInDays, FORMS, newEgg, stageAtAge, inheritanceOfTwo, TEEN_FORMS, tidyTraits, type AdultForm, type Needs, type Nest, type Pet, type TeenForm, type Trait } from '../sim/pet';

export const SHELLS = ['red', 'blue', 'mint', 'grape', 'smoke'] as const;
export type Shell = (typeof SHELLS)[number];

/** Everything there is to discover, in album order. */
export const ALBUM: readonly (TeenForm | AdultForm)[] = [...TEEN_FORMS, ...FORMS];

/** What the album remembers about a pet that has died. */
export interface PastPet {
  name: string;
  generation: number;
  stage: ReturnType<typeof stageAtAge>;
  teenForm: TeenForm | null;
  form: AdultForm | null;
  days: number;
  cause: 'age' | 'neglect';
  /** What it had inherited. */
  traits: Trait[];
  /** Its other parent, if it had two. */
  other?: Parent;
}
export interface Parent { name: string; nick: string }
const MAX_PAST = 20;

export const MAX_NAME = 10;
/** Keeps what the pixel font can show, so É becomes E and emoji disappear. */
export function cleanName(text: string): string {
  const chars = [...text.normalize('NFC').toUpperCase()].map((c) => (hasGlyph(c) ? c : c.normalize('NFD')[0]!));
  return chars.filter((c) => c === ' ' || hasGlyph(c)).join('').replace(/ +/g, ' ').trim().slice(0, MAX_NAME).trim();
}

/** Being part of a family, with everything still to be delivered to its server. */
export interface Membership {
  id: string;
  /** Proves to the server who this is. */
  token: string;
  nick: string;
  scores: ScoreReport[];
  visits: VisitReport[];
  /** Visits already shown here, but not yet reported as such. */
  taken: string[];
  /** The day each relative was last played with or given something. */
  visited: Record<string, number>;
  /** Games won per week, for the family's challenge. */
  wins: WinReport[];
  /** The first week whose challenge counts for this player. */
  since: number;
  /** Steps of pets' stays with relatives, still to be delivered. */
  stays: StayReport[];
  /** Relatives' pets in this player's care, by stay, as they were after the last thing done. */
  guests: Record<string, Guest>;
  /** News of contests, still to be delivered. */
  duels: DuelReport[];
  /** Games played towards the family's weekend work, per week. */
  parts: WinReport[];
  /** How often the pets have met each relative's, and how close a friendship has been celebrated. */
  friends: Record<string, { met: number; told: number }>;
  /** Greetings and throws of the ball, still to be delivered. */
  cards: CardReport[];
  throws: ThrowReport[];
}
export interface Guest { needs: Needs; log: CareLog }

export interface Save {
  version: 1;
  pet: Pet;
  generation: number;
  /** Best score per game id. Outlives any single pet. */
  highScores: Record<string, number>;
  muted: boolean;
  language: Language;
  shell: Shell;
  /** Teen and adult forms ever raised. */
  forms: (TeenForm | AdultForm)[];
  /** Newest first. */
  past: PastPet[];
  family: Membership | null;
  /** When the pet left on holiday, or null if it's home. Its time stands still until it returns. */
  holiday: number | null;
  /** Everything earned to wear. */
  outfits: Outfit[];
  /** Whether a relative has ever brought something. */
  gotGift: boolean;
  /** What visitors have brought, the newest first. */
  gifts: KeptGift[];
  /** The one on display at home. */
  shown: KeptGift | null;
  /** When the family's news was last read. */
  newsSeen: number;
  /** The time of the last message read on the family's wall. */
  wallSeen: number;
  /** The same for the family's story. */
  storySeen: number;
  /** How many lessons in tricks the pet has had, and on which day. */
  lessons: { day: number; count: number };
  /** The trick the player has chosen for the circus, and the day of the last show. */
  act: Trick | null;
  circus: number;
  /** Easter eggs found, and on which day. */
  hunt: { day: number; found: number };
  /** The years in which the player has been told of the garden, the crop and the eggs, has harvested, and has got a golden egg. */
  spring: { sown: number; ripe: number; eggs: number; harvested: number; golden: number };
  /** Whose real weather it is in the game, if any. */
  town: Town | null;
  /** Weeks in which the player's family won its challenge. */
  wonWeeks: number[];
  /** Which relative looks after the pet, if any. The pet itself stays here, on holiday. */
  stay: { id: string; nick: string } | null;
  /** Whether the player has ever looked after a relative's pet. */
  cared: boolean;
  /** Whether the player has said they are an adult, or null if not asked yet. */
  adult: boolean | null;
  /** Earned in games, and spent on the home. They can't be bought. */
  coins: number;
  /** The day and month adult life last interrupted, or 0. */
  life: { day: number; month: number };
  /** Everything bought for the home, what of it is in place, and the day the pet last played in the garden. */
  home: { owned: HomeItem[]; placed: HomeItem[]; day: number };
  /** The day of the last rare event, and the generation whose birthday was celebrated last. */
  surprise: { day: number; feted: number };
  /** Oldest first. */
  photos: Photo[];
  /** The day's three little tasks, and which of them are done. */
  daily: { day: number; tasks: TaskId[]; done: TaskId[] };
  /** What grows in the garden, how many times it has been watered, and the day of the last time. */
  patch: { seed: Seed; growth: number; day: number } | null;
  /** The last week whose weekend work was announced, and the weeks it was finished in. */
  weekends: { told: number; won: number[] };
  /** The last week the player took part in the quiz. */
  quiz: number;
  /** Everything collected: fish, plants and finds, and how many of each. */
  book: Book;
  /** What the player has for the family's yard, what of it is there, and the day the pet last had company there. */
  yard: { owned: YardItem[]; placed: YardItem[]; day: number };
  /** Where the pet is off to for a few hours, and whether its postcard has come. Only while on holiday. */
  trip: { to: Place; until: number; card: boolean } | null;
  /** The day of the last trip. */
  tripped: number;
  /** Relatives asked to share an egg, and the other parent of the next one once somebody has agreed. */
  egg: { asked: string[]; nest: Nest | null };
  /** The present pet's other parent, if it has two. */
  parent: Parent | null;
  /** The last tournament announced, and the last whose result has been shown. */
  cups: { told: number; seen: number };
  /** Whether there's music. Without sound there never is. */
  music: boolean;
  /** Whether the player has been told what the game is about. */
  introduced: boolean;
  /** The latest release whose new features the player has been told of. New players needn't be. */
  caughtUp: number;
  /** What this year has brought, and the review of the last one. */
  year: YearLog;
  /** The last week whose subject for drawings was announced, and the last whose winner has been shown. */
  contests: { told: number; seen: number };
  /** The player's month and day of birth, as in 03-12, if they want to tell. The year isn't asked. */
  birthday: string | null;
  /** The year in which each birthday was last celebrated: `me` for the player's own, and relatives by id. */
  feasts: Record<string, number>;
}
export const SEEDS = PLANT_KINDS;
export type Seed = (typeof SEEDS)[number];
/** Things to do in a day. Some are about one game. */
const DEEDS = ['meal', 'clean', 'garden', 'sauna', 'water', 'visit', 'gift', 'yard'] as const;
export type TaskId = (typeof DEEDS)[number] | `${'win' | 'play'}:${GameId}`;
const isTask = (value: unknown): value is TaskId => {
  if (DEEDS.includes(value as (typeof DEEDS)[number])) return true;
  const [, game] = /^(?:win|play):(.+)$/.exec(String(value)) ?? [];
  return game !== undefined && Object.hasOwn(MESSAGES.fi.games, game);
};
const FIRST_COINS = 20;

/** The parts of localStorage we use, so tests can pass a fake. */
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

const NO_SPRING: Save['spring'] = { sown: 0, ripe: 0, eggs: 0, harvested: 0, golden: 0 };
const whole = (n: unknown): number => (Number.isSafeInteger(n) ? n as number : 0);

export function newSave(now: number, language: Language = 'fi'): Save {
  return { version: 1, pet: newEgg(now, randomSeed()), generation: 1, highScores: {}, muted: false, language, shell: 'red', forms: [], past: [], family: null, holiday: null, outfits: [], gotGift: false, gifts: [], shown: null, newsSeen: 0, wallSeen: 0, storySeen: 0, lessons: { day: 0, count: 0 }, act: null, circus: 0, hunt: { day: 0, found: 0 }, spring: { ...NO_SPRING }, town: null, wonWeeks: [], stay: null, cared: false, adult: null, coins: FIRST_COINS, life: { day: 0, month: 0 }, home: { owned: [], placed: [], day: 0 }, surprise: { day: 0, feted: 0 }, photos: [], daily: { day: 0, tasks: [], done: [] }, patch: null, weekends: { told: 0, won: [] }, quiz: 0,
    book: {},
    yard: { owned: [], placed: [], day: 0 }, introduced: false, caughtUp: LATEST_NEWS, year: newYearLog(new Date(now).getFullYear()), contests: { told: 0, seen: 0 }, birthday: null, feasts: {},
    trip: null, tripped: 0, egg: { asked: [], nest: null }, parent: null, cups: { told: 0, seen: 0 }, music: true };
}

/** Starts the next pet, keeping scores and settings. */
export function nextGeneration(save: Save, now: number): Save {
  const { nest } = save.egg;
  return { ...save, pet: { ...newEgg(now, randomSeed()), worn: save.pet.worn, traits: inheritanceOfTwo(save.pet, nest) }, generation: save.generation + 1, holiday: null, stay: null,
    trip: null, parent: nest && { name: nest.name, nick: nest.nick }, egg: { asked: [], nest: null } };
}

/** Adds what the album should know about the current pet. Call once when it dies. */
export function remember(save: Save): Save {
  const { pet } = save;
  const entry: PastPet = {
    name: pet.name,
    generation: save.generation,
    stage: stageAtAge(pet),
    teenForm: pet.teenForm,
    form: pet.form,
    days: ageInDays(pet),
    cause: pet.causeOfDeath ?? 'age',
    traits: pet.traits,
    ...(save.parent && { other: save.parent }),
  };
  return { ...save, past: [entry, ...save.past].slice(0, MAX_PAST) };
}

const STAGES = ['egg', 'baby', 'child', 'teen', 'adult', 'dead'];

const isTeenForm = (value: unknown): value is TeenForm => TEEN_FORMS.includes(value as TeenForm);
const isForm = (value: unknown): value is AdultForm => FORMS.includes(value as AdultForm);

function isPast(value: unknown): value is PastPet {
  const past = value as PastPet | null;
  return typeof past === 'object' && past !== null
    && Number.isFinite(past.generation) && Number.isFinite(past.days)
    && ['baby', 'child', 'teen', 'adult'].includes(past.stage)
    && (past.form === null || isForm(past.form))
    && ['age', 'neglect'].includes(past.cause);
}

/** Checks every field against a fresh pet, so a damaged save can't crash the game later. */
function isPet(value: unknown): value is Pet {
  if (typeof value !== 'object' || value === null) return false;
  const pet = value as Record<string, unknown>;
  for (const [key, sample] of Object.entries(newEgg(0, 0))) {
    if (sample !== null && typeof pet[key] !== typeof sample) return false;
    if (typeof sample === 'number' && !Number.isFinite(pet[key])) return false;
  }
  return (pet.pace as number) > 0
    && STAGES.includes(pet.stage as string)
    && ['awake', 'nap', 'night'].includes(pet.sleep as string)
    && (pet.form === null || isForm(pet.form))
    && (pet.teenForm === null || isTeenForm(pet.teenForm));
}

function parseFamily(value: unknown): Membership | null {
  const family = value as Partial<Membership> | null;
  if (typeof family !== 'object' || family === null) return null;
  if (![family.id, family.token, family.nick].every((s) => typeof s === 'string' && s)) return null;
  const list = <T>(items: unknown, check: (item: unknown) => item is T) => (Array.isArray(items) ? items.filter(check) : []);
  return {
    id: family.id!, token: family.token!, nick: family.nick!,
    scores: list(family.scores, isScore), visits: list(family.visits, isVisit), taken: list(family.taken, isTaken),
    visited: Object.fromEntries(Object.entries(family.visited ?? {}).filter(([, day]) => Number.isFinite(day))),
    wins: list(family.wins, isWins), since: Number.isInteger(family.since) ? family.since! : 0,
    stays: list(family.stays, isStayReport), duels: list(family.duels, isDuelReport), parts: list(family.parts, isWins),
    cards: list(family.cards, isCardReport), throws: list(family.throws, isThrow),
    friends: Object.fromEntries(Object.entries(family.friends ?? {}).filter(([, f]) => Number.isInteger(f?.met) && Number.isInteger(f?.told)).map(([id, { met, told }]) => [id, { met, told }])),
    guests: Object.fromEntries(Object.entries(family.guests ?? {}).filter(([, g]) => isNeeds(g?.needs) && isLog(g?.log))),
  };
}

function parseHome(value: unknown): Save['home'] {
  const { owned, placed, day } = (value ?? {}) as Partial<Save['home']>;
  const own = Array.isArray(owned) ? [...new Set(owned.filter(isHomeItem))] : [];
  return { owned: own, placed: tidyHome(placed).filter((item) => own.includes(item)), day: Number.isInteger(day) ? day! : 0 };
}

function parseYard(value: unknown): Save['yard'] {
  const { owned, placed, day } = (value ?? {}) as Partial<Save['yard']>;
  const own = tidyYardOwned(owned);
  return { owned: own, placed: tidyYard(placed).filter((item) => own.includes(item)), day: Number.isInteger(day) ? day! : 0 };
}

const isPose = (value: unknown): boolean => {
  const pet = value as Partial<Pet> | null;
  return typeof pet === 'object' && pet !== null && typeof pet.name === 'string' && [...pet.name].every((c) => c === ' ' || hasGlyph(c)) && pet.name.length <= MAX_NAME
    && ['baby', 'child', 'teen', 'adult'].includes(pet.stage as string)
    && (pet.form === null || isForm(pet.form)) && (pet.teenForm === null || isTeenForm(pet.teenForm));
};

const integers = (value: unknown): number[] => (Array.isArray(value) ? [...new Set(value.filter(Number.isInteger))] : []);

function parseDaily(value: unknown): Save['daily'] {
  const { day, tasks, done } = (value ?? {}) as Partial<Save['daily']>;
  if (!Number.isInteger(day) || !Array.isArray(tasks)) return { day: 0, tasks: [], done: [] };
  const known = tasks.filter(isTask);
  return { day: day!, tasks: known, done: Array.isArray(done) ? [...new Set(done.filter((task) => known.includes(task)))] : [] };
}

function parsePatch(value: unknown): Save['patch'] {
  const { seed, growth, day } = (value ?? {}) as Partial<NonNullable<Save['patch']>>;
  return SEEDS.includes(seed!) && Number.isInteger(growth) && growth! >= 0 && Number.isInteger(day) ? { seed: seed!, growth: growth!, day: day! } : null;
}

const parseParent = (value: unknown): Parent | null => {
  const { name, nick } = (value ?? {}) as Partial<Parent>;
  return typeof name === 'string' && typeof nick === 'string' && cleanName(nick) ? { name: cleanName(name), nick: cleanName(nick) } : null;
};
function parseEgg(value: unknown): Save['egg'] {
  const { asked, nest } = (value ?? {}) as Partial<Save['egg']>;
  const parent = parseParent(nest);
  return {
    asked: Array.isArray(asked) ? [...new Set(asked.filter(isTaken))] : [],
    nest: parent && isForm(nest?.form) ? { ...parent, form: nest!.form, traits: tidyTraits(nest!.traits) } : null,
  };
}
function parseTrip(value: unknown): Save['trip'] {
  const { to, until, card } = (value ?? {}) as Partial<NonNullable<Save['trip']>>;
  return PLACES.includes(to!) && Number.isFinite(until) ? { to: to!, until: until!, card: card === true } : null;
}

function parseReview(value: unknown): YearReview | null {
  const { of, raised, pets, gifts, goals, games, visits, finds, photo } = (value ?? {}) as Partial<YearReview>;
  if (![of, raised, gifts, goals, finds].every(Number.isInteger) || !Array.isArray(pets)) return null;
  const count = (n: unknown) => (Number.isInteger(n) ? n as number : null);
  return {
    of: of!, raised: raised!, gifts: gifts!, goals: goals!, finds: finds!, games: count(games), visits: count(visits),
    pets: pets.filter(isPose).map((pet) => ({ ...pet, worn: tidyOutfits(pet.worn), traits: tidyTraits(pet.traits) })), photo: tidyPhotos([photo], isPose, WEEKENDS)[0] ?? null,
  };
}
function parseYear(value: unknown): YearLog {
  const { of, whole, first, games, visits, told, last } = (value ?? {}) as Partial<YearLog>;
  // Year 0 stands for not having counted yet.
  if (![of, first, games, visits, told].every(Number.isInteger)) return newYearLog(0);
  return { of: of!, whole: whole === true, first: first!, games: games!, visits: visits!, told: told!, last: parseReview(last) };
}

const tidyGift = ({ kind, nick, day, note, art }: KeptGift): KeptGift => ({ kind, nick: cleanName(nick), day, ...(note && { note }), ...(kind === 'drawing' && { art }) });

const MAX_WAITING = 40;
/** Adds a score to those waiting, keeping only the best per game and week. */
export function addScore(waiting: ScoreReport[], score: ScoreReport): ScoreReport[] {
  const same = (s: ScoreReport) => s.board === score.board && s.at !== null && score.at !== null && weekOf(s.at) === weekOf(score.at);
  if (waiting.some((s) => same(s) && s.score >= score.score)) return waiting;
  return [...waiting.filter((s) => !same(s)), score].slice(-MAX_WAITING);
}

export function parseSave(text: string | null): Save | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as Partial<Save> | null;
    if (!data || data.version !== 1 || typeof data.pet !== 'object') return null;
    // Saves from before these fields existed are still good.
    const pet: unknown = {
      name: '',
      snacks: 0,
      wins: 0,
      tantrum: 0,
      pace: 1,
      teenForm: null,
      worn: [],
      traits: [],
      drunk: 0,
      hangover: 0,
      chocolate: 0,
      upset: 0,
      caffeine: 0,
      toy: 0,
      practice: {},
      hobby: null,
      skill: 0,
      tricks: {},
      // Older pets had no way to learn manners, so don't hold it against them.
      discipline: ['teen', 'adult'].includes(data.pet?.stage as string) ? 50 : 0,
      ...(data.pet as Partial<Pet>),
    };
    if (!isPet(pet)) return null;
    pet.name = cleanName(pet.name);
    pet.worn = tidyOutfits(pet.worn);
    pet.traits = tidyTraits(pet.traits);
    pet.practice = tidyPractice(pet.practice);
    pet.hobby = tidyHobby(pet.hobby);
    pet.tricks = tidyTricks(pet.tricks);
    pet.skill = pet.hobby ? Math.max(1, Math.min(MAX_SKILL, Math.floor(pet.skill))) : 0;
    const scores = Object.entries(data.highScores ?? {}).filter(([, n]) => Number.isFinite(n));
    const holiday = Number.isFinite(data.holiday) && pet.stage !== 'egg' && pet.stage !== 'dead' ? data.holiday! : null;
    return {
      version: 1,
      pet,
      generation: Number.isFinite(data.generation) ? data.generation! : 1,
      highScores: Object.fromEntries(scores),
      muted: data.muted === true,
      language: Object.hasOwn(MESSAGES, data.language ?? '') ? data.language! : 'fi',
      shell: SHELLS.includes(data.shell!) ? data.shell! : 'red',
      forms: Array.isArray(data.forms) ? [...new Set(data.forms.filter((f) => ALBUM.includes(f)))] : [],
      past: Array.isArray(data.past) ? data.past.filter(isPast).slice(0, MAX_PAST)
        .map((p) => ({ ...p, name: typeof p.name === 'string' ? cleanName(p.name) : '', teenForm: isTeenForm(p.teenForm) ? p.teenForm : null, traits: tidyTraits(p.traits), other: parseParent(p.other) ?? undefined })) : [],
      family: parseFamily(data.family),
      holiday,
      stay: holiday !== null && isTaken(data.stay?.id) && typeof data.stay.nick === 'string' ? { id: data.stay.id, nick: data.stay.nick } : null,
      cared: data.cared === true,
      adult: typeof data.adult === 'boolean' ? data.adult : null,
      coins: Number.isSafeInteger(data.coins) && data.coins! >= 0 ? data.coins! : FIRST_COINS,
      life: Number.isInteger(data.life?.day) && Number.isInteger(data.life?.month) ? { day: data.life!.day, month: data.life!.month } : { day: 0, month: 0 },
      home: parseHome(data.home),
      surprise: Number.isInteger(data.surprise?.day) && Number.isInteger(data.surprise?.feted) ? { day: data.surprise!.day, feted: data.surprise!.feted } : { day: 0, feted: 0 },
      outfits: Array.isArray(data.outfits) ? [...new Set(data.outfits.filter(isOutfit))] : [],
      gotGift: data.gotGift === true,
      gifts: Array.isArray(data.gifts) ? data.gifts.filter(isKeptGift).slice(0, MAX_GIFTS).map(tidyGift) : [],
      shown: isKeptGift(data.shown) ? tidyGift(data.shown) : null,
      newsSeen: Number.isFinite(data.newsSeen) ? data.newsSeen! : 0,
      wallSeen: Number.isFinite(data.wallSeen) ? data.wallSeen! : 0,
      storySeen: Number.isFinite(data.storySeen) ? data.storySeen! : 0,
      act: TRICKS.find((trick) => trick === data.act) ?? null,
      circus: whole(data.circus),
      hunt: { day: whole(data.hunt?.day), found: whole(data.hunt?.found) },
      spring: Object.fromEntries(Object.keys(NO_SPRING).map((key) => [key, whole(data.spring?.[key as keyof Save['spring']])])) as unknown as Save['spring'],
      lessons: { day: Number.isInteger(data.lessons?.day) ? data.lessons!.day : 0, count: Number.isInteger(data.lessons?.count) ? data.lessons!.count : 0 },
      town: TOWNS.find((town) => town === data.town) ?? null,
      wonWeeks: integers(data.wonWeeks),
      photos: tidyPhotos(data.photos, isPose, WEEKENDS),
      daily: parseDaily(data.daily),
      patch: parsePatch(data.patch),
      weekends: { told: Number.isInteger(data.weekends?.told) ? data.weekends!.told : 0, won: integers(data.weekends?.won) },
      quiz: Number.isInteger(data.quiz) ? data.quiz! : 0,
      book: tidyBook(data.book),
      yard: parseYard(data.yard),
      trip: holiday !== null ? parseTrip(data.trip) : null,
      tripped: Number.isInteger(data.tripped) ? data.tripped! : 0,
      egg: parseEgg(data.egg),
      parent: parseParent(data.parent),
      cups: { told: Number.isInteger(data.cups?.told) ? data.cups!.told : 0, seen: Number.isInteger(data.cups?.seen) ? data.cups!.seen : 0 },
      music: data.music !== false,
      // Whoever has told their age before this existed knows the game already.
      caughtUp: Number.isInteger(data.caughtUp) ? data.caughtUp! : 0,
      year: parseYear(data.year),
      contests: { told: Number.isInteger(data.contests?.told) ? data.contests!.told : 0, seen: Number.isInteger(data.contests?.seen) ? data.contests!.seen : 0 },
      birthday: isBirthday(data.birthday) ? data.birthday : null,
      feasts: Object.fromEntries(Object.entries(data.feasts ?? {}).filter(([, year]) => Number.isInteger(year))),
      introduced: typeof data.introduced === 'boolean' ? data.introduced : typeof data.adult === 'boolean',
    };
  } catch {
    return null;
  }
}

/** The saved game, or null if there is none yet. */
export function readSave(store: Store, key: string): Save | null {
  try {
    const text = store.getItem(key);
    const save = parseSave(text);
    if (save) return save;
    // Unreadable: the player starts over, but keep the old text in case it can be rescued.
    if (text) store.setItem(`${key}-damaged`, text);
  } catch {
    // Storage blocked: play without saving.
  }
  return null;
}

export function writeSave(store: Store, key: string, save: Save): void {
  try {
    store.setItem(key, JSON.stringify(save));
  } catch {
    // Storage full or blocked: keep playing.
  }
}

const CODE_PREFIX = 'PET1-';

/** A copyable backup of everything. Plain ASCII, so it survives chat apps and notes. */
export function toCode(save: Save): string {
  return CODE_PREFIX + btoa(JSON.stringify(save));
}

export function fromCode(code: string): Save | null {
  const compact = code.replace(/\s/g, '');
  if (!compact.startsWith(CODE_PREFIX)) return null;
  try {
    return parseSave(atob(compact.slice(CODE_PREFIX.length)));
  } catch {
    return null;
  }
}
