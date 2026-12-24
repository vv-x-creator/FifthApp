import { NIGHT_END, NIGHT_START } from '../sim/config.ts';

/** What the phone and the server agree on about notifications. */
export const REMINDERS = ['hatched', 'grown', 'hungry', 'sad', 'dirty', 'sick', 'danger', 'back'] as const;
export type ReminderKind = (typeof REMINDERS)[number];
/** Something the pet will need, unless the player comes by before that. */
export interface Reminder { kind: ReminderKind; at: number }
/** The same about a relative's pet in the player's care, with its name. */
export interface GuestReminder { kind: 'guest'; at: number; who: string }

/** Just talk, from a pet that has been drinking, or regrets it. `which` picks one of the messages in i18n.ts. */
export interface TextReminder { kind: 'drunk' | 'hungover'; at: number; which: number }
export const TEXTS = 10;

/** Where and how to reach one phone, as its browser gave it. */
export interface PushAddress { endpoint: string; p256dh: string; auth: string }

export interface PhoneRequest {
  push: PushAddress;
  language: 'fi' | 'en';
  /** The pet's name, or empty. */
  name: string;
  /** Minutes from local time to UTC, as Date.getTimezoneOffset() gives it. */
  offset: number;
  /** Replaces everything planned before. */
  plan: (Reminder | GuestReminder | TextReminder)[];
  /** Asks for a first notification right away, to show that they work. */
  hello?: boolean;
}

export const MAX_PLAN = 12;
const HOUR_MS = 3_600_000;

/** The same moment, or eight in the morning if it falls in the pet's night. */
export function afterNight(at: number, offset: number): number {
  const local = at - offset * 60_000;
  const hour = Math.floor(local / HOUR_MS) % 24;
  if (hour >= NIGHT_END && hour < NIGHT_START) return at;
  const midnight = Math.floor(local / (24 * HOUR_MS)) * 24 * HOUR_MS;
  return midnight + (NIGHT_END + (hour >= NIGHT_START ? 24 : 0)) * HOUR_MS + offset * 60_000;
}

/** Only the services browsers really use, so the server can't be made to call anything else. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

export function isPushAddress(value: unknown): value is PushAddress {
  const { endpoint, p256dh, auth } = (value ?? {}) as Partial<PushAddress>;
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !URL.canParse(endpoint)) return false;
  const { protocol, hostname, port } = new URL(endpoint);
  return protocol === 'https:' && !port && PUSH_HOSTS.test(hostname)
    && /^[\w-]{87}$/.test(String(p256dh)) && /^[\w-]{22}$/.test(String(auth));
}

export function isReminder(value: unknown): value is Reminder | GuestReminder | TextReminder {
  const { kind, at, who, which } = (value ?? {}) as { kind?: unknown; at?: unknown; who?: unknown; which?: unknown };
  if (kind === 'drunk' || kind === 'hungover') return Number.isInteger(which) && (which as number) >= 0 && (which as number) < TEXTS && Number.isSafeInteger(at);
  if (kind === 'guest') return typeof who === 'string' && who !== '' && who.length <= 10 && Number.isSafeInteger(at);
  return REMINDERS.includes(kind as ReminderKind) && Number.isSafeInteger(at);
}
