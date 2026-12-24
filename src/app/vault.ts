import type { BackupRequest } from '../family/protocol';
import { isAlive, resume, withoutTreats } from '../sim/pet';
import { CODE_WORDS } from './code-words';
import { parseSave, type Save, type Store } from './save';

/** Codes made before there were words. They still work. No letters or digits in them look alike. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 12;
/** With a thousand words this is far too many codes to try. */
const WORDS = 4;
const ROUNDS = 150_000;
const SALT = 'tamagotcha-backup';
const TIMEOUT_MS = 15_000;
/** How old the copy may get while the game is open, and when it's put away. */
export const EVERY = 2 * 3_600_000;
export const WHEN_LEAVING = 10 * 60_000;
/** A server that can't be reached is left alone for a while. */
const PAUSE = 5 * 60_000;

/** Belongs to the phone, not the pet, so it's kept apart from the save. */
interface Lock {
  on: boolean;
  code: string;
  /** A name for this phone, made up at random. */
  phone: string;
  /** When the server last took a copy, or 0. */
  at: number;
  /** True until the server knows that a pet restored here belongs to this phone now. */
  claim: boolean;
  /** Whether the player has been shown the code. */
  told: boolean;
}

export type Fetched = Save | 'bad-code' | 'offline';

const random = (length: number): string => {
  let text = '';
  while (text.length < length) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // Skip the uneven end of the range, so that every letter is equally likely.
    if (byte! < 256 - (256 % ALPHABET.length)) text += ALPHABET[byte! % ALPHABET.length];
  }
  return text;
};
/** Four words, every one as likely as any other. */
function randomCode(): string {
  const words: string[] = [];
  while (words.length < WORDS) {
    const [n] = crypto.getRandomValues(new Uint16Array(1));
    const word = CODE_WORDS[n! % CODE_WORDS.length]!;
    if (n! < 65536 - (65536 % CODE_WORDS.length) && !words.includes(word)) words.push(word);
  }
  return words.join('-');
}

/** Dots are easily left out when typing, or missing from the keyboard. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
const spelling = new Map(CODE_WORDS.map((word) => [plain(word), word]));

/** Forgives lower case, missing dots, any spaces and dashes, and a whole message pasted with the code in it. Null if there's no code. */
export function tidyCode(text: string): string | null {
  const clean = plain(text).replace(/[\u2010-\u2015\u2212]/g, '-');
  for (const part of [clean, ...clean.split(/\s+/)]) {
    const words = part.split(/[^A-Z0-9]+/).filter(Boolean).map((word) => spelling.get(word));
    if (words.length === WORDS && words.every(Boolean)) return words.join('-');
  }
  for (const part of [clean, ...clean.split(/\s+/)]) {
    const code = part.replace(/[\s-]/g, '');
    if (code.length === LENGTH && [...code].every((c) => ALPHABET.includes(c)) && (part === clean || part.includes('-'))) return code;
  }
  return null;
}
const isOld = (code: string) => !code.includes('-');
export const prettyCode = (code: string) => (isOld(code) ? code.replace(/(.{4})(?=.)/g, '$1-') : code);

/** One half of what the code turns into names the copy, the other locks it. The server only ever sees the first. */
async function keysOf(code: string): Promise<{ id: string; key: CryptoKey }> {
  const bytes = new TextEncoder();
  const secret = await crypto.subtle.importKey('raw', bytes.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes.encode(SALT), iterations: ROUNDS }, secret, 512));
  return {
    id: [...bits.slice(0, 32)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    key: await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}
const toText = (bytes: Uint8Array) => { let text = ''; for (const b of bytes) text += String.fromCharCode(b); return btoa(text); };
const toBytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** What goes into the copy. Neither the player's age nor anything that would give it away. */
export const portable = (save: Save): Save => ({ ...save, adult: null, pet: withoutTreats(save.pet), life: { day: 0, month: 0 } });

/** Keeps a locked copy of the game on the server without being asked, and opens one with its code. */
export class Vault {
  private keys: { code: string; made: ReturnType<typeof keysOf> } | null = null;
  private running: Promise<boolean> | null = null;
  private quietUntil = 0;
  /** True if the last attempt to reach the server failed. */
  offline = false;

  constructor(
    private readonly url: string,
    private readonly store: Store,
    private readonly key: string,
    private readonly now: () => number = Date.now,
    private readonly send: typeof fetch = (...args) => fetch(...args),
  ) {}

  /** Read afresh each time, since another tab may have changed it. */
  private get lock(): Lock {
    try {
      const { on, code, phone, at, claim, told } = JSON.parse(this.store.getItem(this.key) ?? '') as Partial<Lock>;
      if (tidyCode(code ?? '') === code && typeof phone === 'string' && phone.length === 16) {
        return { on: on !== false, code: code!, phone, at: Number.isFinite(at) ? at! : 0, claim: claim === true, told: told === true };
      }
    } catch {
      // None yet.
    }
    return this.keep({ on: true, code: randomCode(), phone: random(16), at: 0, claim: false, told: false });
  }

  private keep(lock: Lock): Lock {
    try {
      this.store.setItem(this.key, JSON.stringify(lock));
    } catch {
      // Storage full or blocked. There's no pet to keep either.
    }
    return lock;
  }

  get on(): boolean {
    return this.lock.on;
  }
  get code(): string {
    return prettyCode(this.lock.code);
  }
  /** From before there were words. */
  get oldCode(): boolean {
    return isOld(this.lock.code);
  }
  /** True when there's a copy, but the player hasn't been shown the code that opens it. */
  get unseen(): boolean {
    const { on, at, told } = this.lock;
    return on && at > 0 && !told;
  }
  seen(): void {
    const { lock } = this;
    if (!lock.told) this.keep({ ...lock, told: true });
  }
  /** When the server last took a copy, or 0. */
  get savedAt(): number {
    return this.lock.at;
  }

  private async post<T>(path: string, body: object): Promise<T | null> {
    const text = JSON.stringify(body);
    try {
      const reply = await this.send(this.url + path, {
        // Goes through even if the game is closed meanwhile. Browsers only promise that for small ones.
        method: 'POST', body: text, keepalive: text.length < 60_000, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const answer = await reply.json() as T & { error?: string };
      this.offline = answer.error !== undefined;
      return this.offline ? null : answer;
    } catch {
      this.offline = true;
      return null;
    }
  }

  private keysFor(code: string): ReturnType<typeof keysOf> {
    if (this.keys?.code !== code) this.keys = { code, made: keysOf(code) };
    return this.keys.made;
  }

  /** Saves a copy if the last one is older than this. Returns whether there's a fresh one now. */
  async update(save: Save, olderThan = EVERY): Promise<boolean> {
    const { on, at } = this.lock;
    const now = this.now();
    // A clock that has gone backwards mustn't stop the copies.
    if (!on || (now >= at && now - at < olderThan) || (olderThan > 0 && now < this.quietUntil)) return false;
    // There's nothing to lose yet.
    if (save.pet.stage === 'egg' && save.generation === 1) return false;
    return (this.running ??= this.deliver(save).finally(() => { this.running = null; }));
  }

  private async deliver(save: Save): Promise<boolean> {
    try {
      // The second round is for a pet that lives on another phone by now: this one starts a copy of its own.
      for (let round = 0; round < 2; round++) {
        const { code, phone, claim } = this.lock;
        const { id, key } = await this.keysFor(code);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(portable(save)))));
        const request: BackupRequest = { id, phone, data: `${toText(iv)}.${toText(locked)}`, ...(claim && { claim }) };
        const reply = await this.post<{ ok?: true; moved?: true }>('/backup', request);
        const { lock } = this;
        // Turned off, or another pet restored, in the meantime.
        if (!lock.on || lock.code !== code) return false;
        if (!reply) {
          this.quietUntil = this.now() + PAUSE;
          return false;
        }
        if (!reply.moved) {
          this.keep({ ...lock, at: this.now(), claim: false });
          return true;
        }
        this.keep({ ...lock, code: randomCode(), at: 0, claim: false, told: false });
      }
    } catch (error) {
      // An old browser, or a page without https. The long code still works.
      console.warn('no backup', error);
      this.quietUntil = this.now() + PAUSE;
    }
    return false;
  }

  /** Opens the copy a code belongs to. Its pet carries on from where the copy was made, as if no time had passed. */
  async fetch(text: string): Promise<Fetched> {
    const code = tidyCode(text);
    if (!code) return 'bad-code';
    try {
      const { id, key } = await keysOf(code);
      const reply = await this.post<{ data: string | null }>('/restore', { id });
      if (!reply) return 'offline';
      if (!reply.data) return 'bad-code';
      const [iv, locked] = reply.data.split('.');
      const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(iv!) }, key, toBytes(locked!));
      const save = parseSave(new TextDecoder().decode(open));
      if (!save) return 'bad-code';
      const waiting = save.holiday === null && (isAlive(save.pet) || save.pet.stage === 'egg');
      return waiting ? { ...save, pet: { ...resume(save.pet, this.now()), sleep: save.pet.sleep } } : save;
    } catch (error) {
      console.warn('no copy', error);
      return 'bad-code';
    }
  }

  /** From now on this phone keeps the copy up to date, and the one the pet came from no longer does. */
  adopt(text: string): void {
    const code = tidyCode(text);
    if (code) this.keep({ ...this.lock, on: true, code, at: 0, claim: true, told: true });
  }

  turnOn(): void {
    this.keep({ ...this.lock, on: true });
  }

  /** Deletes the copy, too. Returns false if the server couldn't be reached. */
  async turnOff(): Promise<boolean> {
    await this.running; // or it might arrive after this
    const { code, phone } = this.lock;
    const { id } = await this.keysFor(code);
    if (!await this.post('/backup/off', { id, phone })) return false;
    // A later copy gets a new code, so that an old note never opens it by surprise.
    this.keep({ on: false, code: randomCode(), phone, at: 0, claim: false, told: false });
    return true;
  }

  /** Swaps the code for one made of words. The old one stops working. Returns false if the server couldn't be reached. */
  async renew(save: Save): Promise<boolean> {
    if (!await this.turnOff()) return false;
    this.turnOn();
    await this.update(save, 0);
    return true;
  }
}
