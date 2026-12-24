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
  /** What its player has brought to the yard the family shares, likewise. */
  yard?: string[];
}

/** `at` is when it was played, or null for a best score from before joining. */
export interface ScoreReport { board: BoardId; score: number; at: number | null }
/** All games won in a week so far, not just the new ones, so sending it twice does no harm. */
export interface WinReport { week: number; count: number }
export interface VisitReport { id: string; to: string; kind: VisitKind }

export interface Member { id: string; nick: string; card: PetCard }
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
export interface Card { id: string; from: string; text: string }
export interface CardReport { id: string; to: string; text: string }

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
}

export interface JoinRequest { nick: string; card: PetCard; scores: ScoreReport[]; code?: string; version?: number }
export interface JoinReply { token: string; view: FamilyView }
export interface SyncRequest { card: PetCard; scores: ScoreReport[]; visits: VisitReport[]; taken: string[]; wins?: WinReport[]; /** Games played on a weekend of working together, counted like wins. */ parts?: WinReport[]; stays?: StayReport[]; duels?: DuelReport[]; cards?: CardReport[]; throws?: ThrowReport[]; /** Older games reject what they don't know, so they're told of a party as an ordinary visit. */ parties?: boolean; version?: number }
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
export type FamilyError = 'bad-code' | 'bad-nick' | 'nick-taken' | 'full' | 'slow-down' | 'gone' | 'bad-request';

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
/** From Saturday's first minute to Sunday's last, by the same clock as weeks. */
export const isWeekend = (ms: number) => ms >= weekEnd(weekOf(ms)) - 2 * DAY;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{8,40}$/.test(value);
/** Names are drawn with the pixel font, so letters, digits and simple marks are all there is. */
const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_NICK && /^[\p{L}\d .,:!?'/+<>-]*$/u.test(value);
export const isNick = (value: unknown): value is string => isName(value) && value.trim() !== '';

const isWord = (value: unknown): value is string => typeof value === 'string' && value !== '' && value.length <= 20;
const isWords = (value: unknown, most: number) =>
  value === undefined || (Array.isArray(value) && value.length <= most && value.every((w) => typeof w === 'string' && w.length <= 20));

export function isCard(value: unknown): value is PetCard {
  return isObject(value) && isName(value.name) && STAGES.includes(value.stage as string)
    && TEENS.includes(value.teenForm) && ADULTS.includes(value.form)
    && (value.away === undefined || typeof value.away === 'boolean')
    && isWords(value.worn, 5) && isWords(value.home, 12) && isWords(value.yard, 5) && isWords(value.traits, 5) && (value.hobby === undefined || isWord(value.hobby));
}

export const isScore = (value: unknown): value is ScoreReport =>
  isObject(value) && BOARDS.includes(value.board as BoardId)
  && Number.isInteger(value.score) && (value.score as number) > 0 && (value.score as number) < 10_000
  && (value.at === null || Number.isFinite(value.at));

export const isVisit = (value: unknown): value is VisitReport =>
  isObject(value) && isId(value.id) && isId(value.to) && VISITS.includes(value.kind);

export const isTaken = isId;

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
export const isCardReport = (value: unknown): value is CardReport => isObject(value) && isId(value.id) && isId(value.to) && isWord(value.text);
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

export function isView(value: unknown): value is FamilyView {
  if (!isObject(value) || typeof value.code !== 'string' || !isId(value.me) || !Number.isFinite(value.week)) return false;
  const { members, scores, inbox } = value;
  if (value.duels !== undefined && !(Array.isArray(value.duels) && value.duels.every(isDuel))) return false;
  if (value.weekend !== undefined && !isWeekendWork(value.weekend)) return false;
  if (value.cards !== undefined && !(Array.isArray(value.cards) && value.cards.every(isGreeting))) return false;
  if (value.balls !== undefined && !(Array.isArray(value.balls) && value.balls.every(isBall))) return false;
  if (value.challenge !== undefined && !isChallenge(value.challenge)) return false;
  if (value.stays !== undefined && !(Array.isArray(value.stays) && value.stays.every(isStay))) return false;
  return Array.isArray(members) && members.every((m) => isObject(m) && isId(m.id) && isNick(m.nick) && isCard(m.card))
    && Array.isArray(scores) && scores.every((s) => isObject(s) && isId(s.member) && BOARDS.includes(s.board as BoardId)
      && Number.isFinite(s.best) && (s.week === null || Number.isFinite(s.week)))
    && Array.isArray(inbox) && inbox.every((m) => isObject(m) && isId(m.id) && isId(m.from)
      && VISITS.includes(m.kind));
}
