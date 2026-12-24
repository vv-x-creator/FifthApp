import type { AdultForm, Needs, Stage, TeenForm } from '../sim/pet';

/**
 * What the game and the family server say to each other. Both sides import this file, and the server
 * runs without a bundler in tests, so it may only import types.
 */

/** Every score list. A streak counts how many rounds in a row were won. */
export const BOARDS = ['left-right-streak', 'rps-streak', 'stop-bar', 'catch', 'jump', 'memory', 'bubbles', 'tower', 'fishing', 'snake', 'sledge', 'rhythm'] as const;
/** What games from before versions were sent know. They refuse a family with anything else in it. */
export const FIRST_BOARDS: readonly BoardId[] = BOARDS.slice(0, 6);
/** Sent with every request, so that the server only tells a game what it can understand. */
export const GAME_VERSION = 4;
/** The score lists a version of the game knows. */
export const boardsOf = (version: number): readonly BoardId[] => (version >= 4 ? BOARDS : version === 3 ? BOARDS.slice(0, 9) : version === 2 ? BOARDS.slice(0, 8) : FIRST_BOARDS);
export type BoardId = (typeof BOARDS)[number];

export const GIFTS = ['flower', 'cake', 'ball'] as const;
export type Gift = (typeof GIFTS)[number];
export type VisitKind = 'play' | 'party' | Gift;
const VISITS: readonly unknown[] = ['play', 'party', ...GIFTS] satisfies VisitKind[];

const STAGES: readonly string[] = ['egg', 'baby', 'child', 'teen', 'adult', 'dead'] satisfies Stage[];
const TEENS: readonly unknown[] = [null, 'tidy', 'wild', 'gloomy'] satisfies (TeenForm | null)[];
const ADULTS: readonly unknown[] = [null, 'good', 'ok', 'bad', 'sporty', 'round', 'rebel'] satisfies (AdultForm | null)[];

/** All that relatives get to know about a pet. */
export interface PetCard {
  name: string;
  stage: Stage;
  teenForm: TeenForm | null;
  form: AdultForm | null;
  /** True while on holiday. Older versions of the game leave it out. */
  away?: boolean;
  /** What the pet has on; may hold things only newer versions know. */
  worn?: string[];
  /** What its home has in it, with the same freedom. */
  home?: string[];
  /** What it has inherited, likewise. */
  traits?: string[];
  /** What it does in its spare time, likewise. */
  hobby?: string;
  /** The trick it shows in the circus, likewise. */
  act?: string;
  /** What its player has brought to the yard the family shares, likewise. */
  yard?: string[];
  /** What grows in its garden: how many times it has been watered, and the day of the last time. */
  plant?: { seed: string; growth: number; day: number };
}

/** `at` is when it was played, or null for a best score from before joining. */
export interface ScoreReport { board: BoardId; score: number; at: number | null }
/** All games won in a week so far, not just the new ones, so sending it twice does no harm. */
export interface WinReport { week: number; count: number }
export interface VisitReport { id: string; to: string; kind: VisitKind }

export interface Member { id: string; nick: string; card: PetCard; /** Month and day, as in 03-12. Only relatives', and only if they have told. */ birthday?: string }
export interface BoardEntry { member: string; board: BoardId; best: number; week: number | null }
export interface Mail { id: string; from: string; kind: VisitKind }
/** This week's shared goal, and who has won how many games towards it. */
export interface Challenge {
  goal: number;
  wins: { member: string; count: number }[];
  /** Weeks in which the family reached its goal, lately. */
  won: number[];
}

/** How many times a relative has done each thing for the pet in their care. */
export interface CareLog { meal: number; play: number; clean: number; medicine: number }
/**
 * A pet in a relative's care. The owner's phone keeps the pet itself, with its time standing still;
 * only its needs travel. Returned means the carer sent it home, ended that the owner fetched it.
 */
export interface Stay {
  id: string;
  owner: string;
  carer: string;
  status: 'asked' | 'caring' | 'declined' | 'returned' | 'ended';
  /** When the status last changed. */
  at: number;
  needs: Needs;
  log: CareLog;
}
/** The owner asks and ends; the carer does the rest. Seen means the carer has been thanked. */
export interface StayReport {
  id: string;
  kind: 'ask' | 'end' | 'accept' | 'decline' | 'care' | 'return' | 'seen';
  /** Who is asked. */
  to?: string;
  needs?: Needs;
  log?: CareLog;
}

/** Days a contest waits for its answer. */
export const DUEL_DAYS = 7;
/** A score for a relative to beat. The answer is what they got. */
export interface Duel { id: string; from: string; to: string; game: string; score: number; answer: number | null }
/** Seen means that the one who started it knows how it went. */
export type DuelReport =
  | { id: string; kind: 'ask'; to: string; game: BoardId; score: number }
  | { id: string; kind: 'answer'; score: number }
  | { id: string; kind: 'seen' };

/** A ready-made greeting on a postcard. Any words will do, so that new ones don't trouble older versions. */
export interface Card { id: string; from: string; text: string; art?: string }
export interface CardReport { id: string; to: string; text: string; art?: string }

/** A ball that two pets throw to each other, one throw at a time, whenever their players have a moment. */
export interface Ball {
  /** The other one. */
  with: string;
  /** Whether it's on its way to the member. */
  mine: boolean;
  /** Throws in a row without a miss, now and at best. */
  count: number;
  best: number;
  /** All throws ever, which tells a new throw from one that was already delivered. */
  moves: number;
}
/** A throw. `moves` is how many there had been before it, and `hit` whether the ball was caught first. */
export interface ThrowReport { to: string; moves: number; hit: boolean }

/** What a family looks like to one of its members. */
export interface FamilyView {
  code: string;
  me: string;
  week: number;
  members: Member[];
  scores: BoardEntry[];
  inbox: Mail[];
  /** Missing from servers older than the challenge. */
  challenge?: Challenge;
  /** The member's own pet if it's in care, and pets in the member's care. Missing from older servers. */
  stays?: Stay[];
  /** Contests waiting for the member, and the member's own until they know the result. Missing from older servers. */
  duels?: Duel[];
  /** This week's weekend work. Missing from older servers. */
  weekend?: Weekend;
  /** Greetings that haven't been read. Missing from older servers. */
  cards?: Card[];
  /** The balls in the air between the member and others. Missing from older servers. */
  balls?: Ball[];
  /** Friends from outside the family. Missing from older servers. */
  friends?: Member[];
  /** The latest tournament's best scores, during it and after. Missing from older servers. */
  cup?: Cup;
  /** Last week's best drawing. */
  frame?: { week: number; member: string; art: string };
}

/** Every member's best in the games of a tournament, during its week. */
export interface Cup { week: number; scores: { member: string; board: BoardId; score: number }[] }

export interface JoinRequest { nick: string; card: PetCard; scores: ScoreReport[]; code?: string; version?: number }
export interface JoinReply { token: string; view: FamilyView }
export interface SyncRequest { card: PetCard; scores: ScoreReport[]; visits: VisitReport[]; taken: string[]; wins?: WinReport[]; /** Games played on a weekend of working together, counted like wins. */ parts?: WinReport[]; stays?: StayReport[]; duels?: DuelReport[]; cards?: CardReport[]; throws?: ThrowReport[]; /** Older games reject what they don't know, so they're told of a party as an ordinary visit. */ parties?: boolean; version?: number; /** Month and day, or null for a secret. */ birthday?: string | null }
/** Something the whole family builds together over a weekend. */
export const WEEKENDS = ['snowman', 'eggs', 'meadow', 'bonfire', 'castle', 'leaves'] as const;
export type WeekendKind = (typeof WEEKENDS)[number];
export interface Weekend {
  /** Null until the weekend has begun. */
  goal: number | null;
  parts: { member: string; count: number }[];
  /** Weeks whose weekend work was finished, lately. */
  won: number[];
}
/** A code that makes two players friends. It works once. */
export interface FriendCode { code: string }
export const FRIEND_CODE_LENGTH = 10;
export const FRIEND_CODE_DAYS = 7;
export type FamilyError = 'bad-code' | 'bad-friend-code' | 'too-many-friends' | 'bad-nick' | 'nick-taken' | 'full' | 'slow-down' | 'gone' | 'bad-request';

export const MAX_NICK = 10;
const DAY = 86_400_000;

/** Weeks start on Monday at midnight, Finnish winter time, for everyone in the family alike. */
export const weekOf = (ms: number) => Math.floor((ms + 2 * 3_600_000 + 3 * DAY) / (7 * DAY));

/** When a week ends and the next one begins. */
export const weekEnd = (week: number) => (week + 1) * 7 * DAY - 2 * 3_600_000 - 3 * DAY;

/** Days since 1970 of a calendar day; months count from 0. */
export const dayOf = (year: number, month: number, date: number) => Date.UTC(year, month, date) / DAY;

/** Easter Sunday, by the anonymous Gregorian algorithm. */
export function easter(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return dayOf(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** What the family builds on the weekend that ends a week, if anything: every other week, and always at Easter. */
export function weekendOf(week: number): WeekendKind | null {
  const sunday = Math.floor(weekEnd(week) / DAY);
  const date = new Date(sunday * DAY);
  if (easter(date.getUTCFullYear()) === sunday) return 'eggs';
  if (week % 2 !== 1) return null;
  return (['snowman', 'snowman', 'snowman', 'meadow', 'meadow', 'bonfire', 'castle', 'castle', 'leaves', 'leaves', 'leaves', 'snowman'] as const)[date.getUTCMonth()]!;
}
/** Days in the family's yard change at midnight, Finnish winter time. */
export const yardDay = (ms: number): number => Math.floor((ms + 2 * 3_600_000) / DAY);
/** The vegetable garden is watered from April to June and harvested from July to September. */
export function gardenAt(ms: number): { year: number; phase: 'rest' | 'grow' | 'ripe' } {
  const date = new Date(yardDay(ms) * DAY);
  const month = date.getUTCMonth();
  return { year: date.getUTCFullYear(), phase: month >= 3 && month <= 5 ? 'grow' : month >= 6 && month <= 8 ? 'ripe' : 'rest' };
}
export const EGGS_A_DAY = 5;
/** The year whose Easter a day belongs to, from Palm Sunday to Easter Monday, or null. */
export function huntYear(day: number): number | null {
  const year = new Date(day * DAY).getUTCFullYear();
  return day >= easter(year) - 7 && day <= easter(year) + 1 ? year : null;
}
/** The eggs someone has found on a day so far. */
export interface HuntReport { day: number; found: number }
export const isHunt = (value: unknown): value is HuntReport =>
  isObject(value) && Number.isInteger(value.day) && Math.abs(value.day as number) < 1e6 && Number.isInteger(value.found) && (value.found as number) > 0 && (value.found as number) <= EGGS_A_DAY;
export interface YardReply { water: { member: string; count: number; day: number }[]; eggs: { member: string; count: number }[] }
export const isYardReply = (value: unknown): value is YardReply => isObject(value) && [value.water, value.eggs].every((rows) =>
  Array.isArray(rows) && rows.every((row) => isObject(row) && isId(row.member) && Number.isInteger(row.count)));

/** From Saturday's first minute to Sunday's last, by the same clock as weeks. */
export const isWeekend = (ms: number) => ms >= weekEnd(weekOf(ms)) - 2 * DAY;

/** The day a week begins, counted from 1970. */
const mondayOf = (week: number) => Math.floor(weekEnd(week - 1) / DAY + 0.5);
/** A tournament takes the first whole week of each month. */
export const isCupWeek = (week: number): boolean => new Date(mondayOf(week) * DAY).getUTCDate() <= 7;
export function latestCup(week: number): number {
  while (!isCupWeek(week)) week--;
  return week;
}
export const cupStart = (week: number): Date => new Date(mondayOf(week) * DAY);
/** Games that any pet can play, and that a score tells enough about. */
const CUP_POOL = ['catch', 'tower', 'jump', 'bubbles', 'sledge', 'snake', 'stop-bar', 'fishing', 'memory', 'rhythm'] as const satisfies readonly BoardId[];
/** The three games of a tournament, the same for everyone. */
export function cupGames(week: number): (typeof CUP_POOL)[number][] {
  const month = cupStart(week);
  const n = month.getUTCFullYear() * 12 + month.getUTCMonth();
  return [0, 1, 2].map((k) => CUP_POOL[(n * 3 + k) % CUP_POOL.length]!);
}
/** Points for the places in each game. Everyone who plays gets something. */
const PLACE_POINTS = [5, 3, 2];
export function cupPoints(scores: Cup['scores'], week: number): Map<string, number> {
  const points = new Map<string, number>();
  for (const game of cupGames(week)) {
    const played = scores.filter((s) => s.board === game && s.score > 0);
    for (const { member, score } of played) {
      const better = played.filter((s) => s.score > score).length;
      points.set(member, (points.get(member) ?? 0) + (PLACE_POINTS[better] ?? 1));
    }
  }
  return points;
}
/** Nobody wins alone. A tie has several winners. */
export function cupWinners(scores: Cup['scores'], week: number): string[] {
  const points = cupPoints(scores, week);
  if (points.size < 2) return [];
  const best = Math.max(...points.values());
  return [...points].filter(([, n]) => n === best).map(([member]) => member);
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{8,40}$/.test(value);
/** Names are drawn with the pixel font, so letters, digits and simple marks are all there is. */
const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_NICK && /^[\p{L}\d .,:!?'/+<>-]*$/u.test(value);
export const isNick = (value: unknown): value is string => isName(value) && value.trim() !== '';

const isWord = (value: unknown): value is string => typeof value === 'string' && value !== '' && value.length <= 20;
const isWords = (value: unknown, most: number) =>
  value === undefined || (Array.isArray(value) && value.length <= most && value.every((w) => typeof w === 'string' && w.length <= 20));

const isPlant = (value: unknown): boolean => isObject(value) && isWord(value.seed)
  && Number.isInteger(value.growth) && (value.growth as number) >= 0 && (value.growth as number) < 100 && Number.isSafeInteger(value.day);

export function isCard(value: unknown): value is PetCard {
  return isObject(value) && isName(value.name) && STAGES.includes(value.stage as string)
    && TEENS.includes(value.teenForm) && ADULTS.includes(value.form)
    && (value.away === undefined || typeof value.away === 'boolean')
    && isWords(value.worn, 5) && isWords(value.home, 12) && isWords(value.yard, 5) && isWords(value.traits, 5) && [value.hobby, value.act].every((word) => word === undefined || isWord(word)) && (value.plant === undefined || isPlant(value.plant));
}

export const isScore = (value: unknown): value is ScoreReport =>
  isObject(value) && BOARDS.includes(value.board as BoardId)
  && Number.isInteger(value.score) && (value.score as number) > 0 && (value.score as number) < 10_000
  && (value.at === null || Number.isFinite(value.at));

export const isVisit = (value: unknown): value is VisitReport =>
  isObject(value) && isId(value.id) && isId(value.to) && VISITS.includes(value.kind);

export const isTaken = isId;

/** Who is visiting right now, and what mail is waiting. */
export interface HereReply { guests: string[]; mail: string[]; /** Missing from older servers. */ acts?: Act[]; /** When somebody else last put something on the family's wall. */ wall?: number; /** Or added to its story. */ story?: number }
/** What a pet can be taught. See tricks.ts. */
export const TRICKS = ['spin', 'bow', 'roll', 'juggle', 'handstand', 'flip'] as const;
export type Trick = (typeof TRICKS)[number];
/** Something done together on a visit, seen on the other phone at once. Older games ignore what they don't know. */
export const GREETINGS_IN_PERSON = ['wave', 'coffee', 'play'] as const;
export const ACTS = [...GREETINGS_IN_PERSON, ...TRICKS] as const;
export type ActKind = (typeof ACTS)[number];
export interface Act { id: string; from: string; kind: ActKind }
export interface ActReport { id: string; to: string; kind: ActKind }
export const isAct = (value: unknown): value is ActReport => isObject(value) && isId(value.id) && isId(value.to) && ACTS.includes(value.kind as ActKind);
/** Visits are short, so a visitor stays a little longer than its player. */
export const STAY_AROUND_MS = 2 * 60_000;
/** A wave is worth seeing only for a while. */
export const ACTS_LAST_MS = 3 * 60_000;
export const isHere = (value: unknown): value is HereReply =>
  isObject(value) && [value.guests, value.mail].every((ids) => Array.isArray(ids) && ids.every(isId));

export const isWins = (value: unknown): value is WinReport =>
  isObject(value) && Number.isInteger(value.week) && Number.isInteger(value.count) && (value.count as number) > 0 && (value.count as number) < 1000;

const isPart = (value: unknown) => Number.isFinite(value) && (value as number) >= 0 && (value as number) <= 100;
export const isNeeds = (value: unknown): value is Needs =>
  isObject(value) && [value.hunger, value.happy, value.energy, value.hygiene, value.health].every(isPart)
  && Number.isInteger(value.poops) && (value.poops as number) >= 0 && (value.poops as number) <= 10
  && [value.poopIn, value.awakeUntil, value.lastTick, value.seed].every(Number.isFinite)
  && typeof value.sick === 'boolean' && ['awake', 'nap', 'night'].includes(value.sleep as string);
export const isLog = (value: unknown): value is CareLog =>
  isObject(value) && [value.meal, value.play, value.clean, value.medicine].every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 10_000);
export const isStayReport = (value: unknown): value is StayReport => {
  if (!isObject(value) || !isId(value.id)) return false;
  switch (value.kind) {
    case 'ask': return isId(value.to) && isNeeds(value.needs);
    case 'accept': return isNeeds(value.needs);
    case 'care': case 'return': return isNeeds(value.needs) && isLog(value.log);
    default: return ['end', 'decline', 'seen'].includes(value.kind as string);
  }
};
const isStay = (value: unknown): value is Stay =>
  isObject(value) && isId(value.id) && isId(value.owner) && isId(value.carer) && Number.isFinite(value.at)
  && ['asked', 'caring', 'declined', 'returned', 'ended'].includes(value.status as string) && isNeeds(value.needs) && isLog(value.log);

const isPoints = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 10_000;
export const isDuelReport = (value: unknown): value is DuelReport => {
  if (!isObject(value) || !isId(value.id)) return false;
  if (value.kind === 'ask') return isId(value.to) && BOARDS.includes(value.game as BoardId) && isPoints(value.score) && value.score !== 0;
  return value.kind === 'seen' || (value.kind === 'answer' && isPoints(value.score));
};
/** Any game will do, so that new ones don't trouble older versions. */
const isDuel = (value: unknown): value is Duel =>
  isObject(value) && isId(value.id) && isId(value.from) && isId(value.to) && typeof value.game === 'string' && isPoints(value.score)
  && (value.answer === null || isPoints(value.answer));

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
export const isCardReport = (value: unknown): value is CardReport => isObject(value) && isId(value.id) && isId(value.to) && isWord(value.text) && (value.text === DRAWING ? isArt(value.art) : value.art === undefined);
const isGreeting = (value: unknown): value is Card => isObject(value) && isId(value.id) && isId(value.from) && isWord(value.text);
export const isThrow = (value: unknown): value is ThrowReport => isObject(value) && isId(value.to) && isCount(value.moves) && typeof value.hit === 'boolean';
const isBall = (value: unknown): value is Ball =>
  isObject(value) && isId(value.with) && typeof value.mine === 'boolean' && isCount(value.count) && isCount(value.best) && isCount(value.moves);

/** What the phone sends to keep a copy of the game, locked with a key that only the player's code opens. */
export interface BackupRequest {
  /** Made from the code, but doesn't give it away. */
  id: string;
  /** Which phone the copy belongs to. A pet that has moved is no longer overwritten by its old phone. */
  phone: string;
  data: string;
  /** Taking the copy over, after restoring the pet from it. */
  claim?: boolean;
}
export const MAX_BACKUP = 200_000;
const isHash = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
export const isBackupId = isHash;
export const isBackup = (value: unknown): value is BackupRequest =>
  isObject(value) && isHash(value.id) && isId(value.phone) && typeof value.data === 'string' && /^[\w+/=.]{20,}$/.test(value.data)
  && (value.claim === undefined || typeof value.claim === 'boolean');

const isChallenge = (value: unknown): value is Challenge =>
  isObject(value) && Number.isInteger(value.goal) && (value.goal as number) > 0
  && Array.isArray(value.wins) && value.wins.every((w) => isObject(w) && isId(w.member) && Number.isInteger(w.count))
  && Array.isArray(value.won) && value.won.every(Number.isInteger);

const isWeekendWork = (value: unknown): value is Weekend =>
  isObject(value) && (value.goal === null || (Number.isInteger(value.goal) && (value.goal as number) > 0))
  && Array.isArray(value.parts) && value.parts.every((w) => isObject(w) && isId(w.member) && Number.isInteger(w.count))
  && Array.isArray(value.won) && value.won.every(Number.isInteger);

const isMember = (m: unknown): m is Member => isObject(m) && isId(m.id) && isNick(m.nick) && isCard(m.card);
const isCup = (value: unknown): value is Cup => isObject(value) && Number.isInteger(value.week)
  && Array.isArray(value.scores) && value.scores.every((s) => isObject(s) && isId(s.member) && typeof s.board === 'string' && isPoints(s.score));

export function isView(value: unknown): value is FamilyView {
  if (!isObject(value) || typeof value.code !== 'string' || !isId(value.me) || !Number.isFinite(value.week)) return false;
  const { members, scores, inbox } = value;
  if (value.duels !== undefined && !(Array.isArray(value.duels) && value.duels.every(isDuel))) return false;
  if (value.weekend !== undefined && !isWeekendWork(value.weekend)) return false;
  if (value.cards !== undefined && !(Array.isArray(value.cards) && value.cards.every(isGreeting))) return false;
  if (value.balls !== undefined && !(Array.isArray(value.balls) && value.balls.every(isBall))) return false;
  if (value.challenge !== undefined && !isChallenge(value.challenge)) return false;
  if (value.stays !== undefined && !(Array.isArray(value.stays) && value.stays.every(isStay))) return false;
  if (value.friends !== undefined && !(Array.isArray(value.friends) && value.friends.every(isMember))) return false;
  if (value.cup !== undefined && !isCup(value.cup)) return false;
  if (value.frame !== undefined && !(isObject(value.frame) && isWeek(value.frame.week) && isId(value.frame.member) && isArt(value.frame.art))) return false;
  return Array.isArray(members) && members.every(isMember)
    && Array.isArray(scores) && scores.every((s) => isObject(s) && isId(s.member) && BOARDS.includes(s.board as BoardId)
      && Number.isFinite(s.best) && (s.week === null || Number.isFinite(s.week)))
    && Array.isArray(inbox) && inbox.every((m) => isObject(m) && isId(m.id) && isId(m.from)
      && VISITS.includes(m.kind));
}

/** What has happened in the family lately. `what` is a gift, a game and its score, or a pet's name. */
export interface NewsItem {
  kind: 'joined' | 'born' | 'adult' | 'record' | 'visit' | 'gift' | 'present' | 'drawing' | 'challenge' | 'weekend';
  who: string | null;
  to: string | null;
  what: string;
  at: number;
}
export const NEWS_DAYS = 14;
export const isNewsItem = (value: unknown): value is NewsItem => isObject(value) && typeof value.kind === 'string'
  && [value.who, value.to].every((id) => id === null || isId(id)) && typeof value.what === 'string' && typeof value.at === 'number';

/** Where the real weather can come from. */
export const TOWNS = ['jyvaskyla', 'tampere', 'helsinki'] as const;
export type Town = (typeof TOWNS)[number];
const WEATHERS = ['sun', 'cloud', 'fog', 'rain', 'snow', 'thunder'] as const;
export type WeatherKind = (typeof WEATHERS)[number];
/** The temperature is in whole degrees Celsius. */
export interface Weather { kind: WeatherKind; temp: number }
export const isWeather = (value: unknown): value is Weather =>
  isObject(value) && WEATHERS.includes(value.kind as WeatherKind) && Number.isInteger(value.temp) && Math.abs(value.temp as number) < 100;

/** Drawings are square, with black and white pixels, six to a letter. */
export const ART_SIZE = 32;
export const ART_LENGTH = Math.ceil((ART_SIZE * ART_SIZE) / 6);
export const isArt = (value: unknown): value is string => typeof value === 'string' && value.length === ART_LENGTH && /^[\w-]+$/.test(value);
/** A postcard that brings a drawing. Older games leave it unread until they're updated. */
export const DRAWING = 'd:';

/** The family's wall. Friends from other families don't see it. */
export const WALL_LENGTH = 60;
export const KEEP_WALL_DAYS = 30;
export const WALL_SIGNS = ['heart', 'laugh', 'thumb', 'sad', 'star', 'sun', 'cake', 'flower'] as const;
export type WallSign = (typeof WALL_SIGNS)[number];
/** The body is a text, the name of a picture, or a drawing. */
export interface WallReport { id: string; kind: 'text' | 'sign' | 'art'; body: string }
export interface WallPost extends WallReport { from: string; at: number; /** Who has given it a heart. */ hearts: string[]; /** The week in whose contest it takes part. */ contest?: number }
export interface WallReply { posts: WallPost[] }
/** Addresses of web pages have no place on a wall that children read. */
export const hasLink = (text: string): boolean => /https?:|www\.|[\p{L}\d-]\.(com|fi|net|org|io|app|gg|eu|info|xyz|link|shop|ru)(?![\p{L}\d])/iu.test(text);
const isMessage = (body: unknown): body is string => typeof body === 'string' && body.trim() !== '' && body.length <= WALL_LENGTH && /^[\p{L}\d .,:!?'"/+<>()=%-]+$/u.test(body) && !hasLink(body);
export const isWallPost = (value: unknown): value is WallReport => {
  if (!isObject(value) || !isId(value.id) || typeof value.body !== 'string') return false;
  const { kind, body } = value;
  if (kind === 'text') return isMessage(body);
  return kind === 'sign' ? WALL_SIGNS.includes(body as WallSign) : kind === 'art' && isArt(body);
};
const isWallEntry = (value: unknown): value is WallPost =>
  isWallPost(value) && isObject(value) && isId(value.from) && Number.isFinite(value.at) && Array.isArray(value.hearts) && value.hearts.every(isId);
/** The family's story: a sentence, and maybe a picture, from each in turn. */
export const STORY_PAGES = 8;
/** How many finished stories are kept. */
export const KEEP_STORIES = 6;
/** Nobody writes two pages in a row, unless the others have had a day to go on. */
export const STORY_TURN_MS = DAY;
export interface StoryPart { id: string; /** Which story it's for. */ story: number; text: string; art: string | null }
export interface StoryPage extends StoryPart { from: string; at: number }
/** The number of the story being written. Those before it are finished. */
export interface StoryReply { now: number; pages: StoryPage[]; /** The page sent along came too late. */ late?: boolean }
export const isStoryPart = (value: unknown): value is StoryPart =>
  isObject(value) && isId(value.id) && isWeek(value.story) && isMessage(value.text) && (value.art === null || isArt(value.art));
export const storyIn = (reply: unknown): StoryReply | null => (isObject(reply) && isWeek(reply.now) && Array.isArray(reply.pages)
  ? { now: reply.now, late: reply.late === true, pages: reply.pages.filter((page): page is StoryPage => isStoryPart(page) && isId((page as StoryPage).from) && Number.isFinite((page as StoryPage).at)) } : null);
/** What a phone can show of the wall. Anything a newer version has put there is left out. */
export const wallIn = (reply: unknown): WallPost[] | null => (isObject(reply) && Array.isArray(reply.posts) ? reply.posts.filter(isWallEntry) : null);

export const isWeek = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;
export const THEMES = 53;
/** What to draw this week, the same for everyone. Themes follow the seasons: the number is that of the week in its year. */
export function themeOf(week: number): number {
  const thursday = new Date((mondayOf(week) + 3) * DAY);
  return Math.min(THEMES - 1, Math.floor((thursday.getTime() / DAY - dayOf(thursday.getUTCFullYear(), 0, 1)) / 7));
}

const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Month and day, and never the year. */
export const isBirthday = (value: unknown): value is string => {
  const [, month, day] = /^(\d\d)-(\d\d)$/.exec(String(value)) ?? [];
  return typeof value === 'string' && Number(day) >= 1 && Number(day) <= (MONTH_DAYS[Number(month) - 1] ?? 0);
};
/** The day it falls on in a year, in milliseconds. Without a leap day it's the 28th. */
function birthdayIn(birthday: string, year: number): number {
  const [month, day] = birthday.split('-').map(Number) as [number, number];
  return Date.UTC(year, month - 1, Math.min(day, new Date(Date.UTC(year, month, 0)).getUTCDate()));
}
/** The next one, today's included. Takes and gives local time as if it were UTC. */
export function nextBirthday(birthday: string, local: number): number {
  const today = Math.floor(local / DAY) * DAY;
  const year = new Date(today).getUTCFullYear();
  const next = birthdayIn(birthday, year);
  return next >= today ? next : birthdayIn(birthday, year + 1);
}
