import type { AdultForm, Stage, TeenForm } from '../sim/pet';

/**
 * What the game and the family server say to each other. Both sides import this file, and the server
 * runs without a bundler in tests, so it may only import types.
 */

/** Every score list. A streak counts how many rounds in a row were won. */
export const BOARDS = ['left-right-streak', 'rps-streak', 'stop-bar', 'catch', 'jump', 'memory'] as const;
export type BoardId = (typeof BOARDS)[number];

export const GIFTS = ['flower', 'cake', 'ball'] as const;
export type Gift = (typeof GIFTS)[number];
export type VisitKind = 'play' | Gift;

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
}

export interface JoinRequest { nick: string; card: PetCard; scores: ScoreReport[]; code?: string }
export interface JoinReply { token: string; view: FamilyView }
export interface SyncRequest { card: PetCard; scores: ScoreReport[]; visits: VisitReport[]; taken: string[]; wins?: WinReport[] }
export type FamilyError = 'bad-code' | 'bad-nick' | 'nick-taken' | 'full' | 'slow-down' | 'gone' | 'bad-request';

export const MAX_NICK = 10;
const DAY = 86_400_000;

/** Weeks start on Monday at midnight, Finnish winter time, for everyone in the family alike. */
export const weekOf = (ms: number) => Math.floor((ms + 2 * 3_600_000 + 3 * DAY) / (7 * DAY));

/** When a week ends and the next one begins. */
export const weekEnd = (week: number) => (week + 1) * 7 * DAY - 2 * 3_600_000 - 3 * DAY;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{8,40}$/.test(value);
/** Names are drawn with the pixel font, so letters, digits and simple marks are all there is. */
const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= MAX_NICK && /^[\p{L}\d .,:!?'/+<>-]*$/u.test(value);
export const isNick = (value: unknown): value is string => isName(value) && value.trim() !== '';

export function isCard(value: unknown): value is PetCard {
  return isObject(value) && isName(value.name) && STAGES.includes(value.stage as string)
    && TEENS.includes(value.teenForm) && ADULTS.includes(value.form)
    && (value.away === undefined || typeof value.away === 'boolean')
    && (value.worn === undefined || (Array.isArray(value.worn) && value.worn.length <= 5 && value.worn.every((w) => typeof w === 'string' && w.length <= 20)));
}

export const isScore = (value: unknown): value is ScoreReport =>
  isObject(value) && BOARDS.includes(value.board as BoardId)
  && Number.isInteger(value.score) && (value.score as number) > 0 && (value.score as number) < 10_000
  && (value.at === null || Number.isFinite(value.at));

export const isVisit = (value: unknown): value is VisitReport =>
  isObject(value) && isId(value.id) && isId(value.to) && (value.kind === 'play' || GIFTS.includes(value.kind as Gift));

export const isTaken = isId;

export const isWins = (value: unknown): value is WinReport =>
  isObject(value) && Number.isInteger(value.week) && Number.isInteger(value.count) && (value.count as number) > 0 && (value.count as number) < 1000;

const isChallenge = (value: unknown): value is Challenge =>
  isObject(value) && Number.isInteger(value.goal) && (value.goal as number) > 0
  && Array.isArray(value.wins) && value.wins.every((w) => isObject(w) && isId(w.member) && Number.isInteger(w.count))
  && Array.isArray(value.won) && value.won.every(Number.isInteger);

export function isView(value: unknown): value is FamilyView {
  if (!isObject(value) || typeof value.code !== 'string' || !isId(value.me) || !Number.isFinite(value.week)) return false;
  const { members, scores, inbox } = value;
  if (value.challenge !== undefined && !isChallenge(value.challenge)) return false;
  return Array.isArray(members) && members.every((m) => isObject(m) && isId(m.id) && isNick(m.nick) && isCard(m.card))
    && Array.isArray(scores) && scores.every((s) => isObject(s) && isId(s.member) && BOARDS.includes(s.board as BoardId)
      && Number.isFinite(s.best) && (s.week === null || Number.isFinite(s.week)))
    && Array.isArray(inbox) && inbox.every((m) => isObject(m) && isId(m.id) && isId(m.from)
      && (m.kind === 'play' || GIFTS.includes(m.kind as Gift)));
}
