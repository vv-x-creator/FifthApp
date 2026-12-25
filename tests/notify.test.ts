import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deliver } from '../server/notify';
import { authorization, encrypt, fromBase64Url, newServerKeys, toBase64Url } from '../server/push';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { newSave } from '../src/app/save';
import { FamilyClient } from '../src/family/client';
import { MESSAGES } from '../src/i18n';
import { Notifier, type PushBrowser } from '../src/notify/client';
import { forecast, forecastTexts } from '../src/notify/forecast';
import { afterNight, isPushAddress, isReminder, TEXTS } from '../src/notify/protocol';
import { advance, newEgg, type Pet } from '../src/sim/pet';

const HOUR = 3_600_000;
const NOON = new Date(2026, 5, 3, 12).getTime();
const offset = new Date(NOON).getTimezoneOffset();
const grown = (changes: Partial<Pet> = {}): Pet =>
  ({ ...newEgg(NOON, 5), name: 'LUNA', stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, hunger: 90, happy: 90, energy: 90, ...changes });

describe('push standards', () => {
  it('encrypts exactly like the example in RFC 8291', async () => {
    const pub = fromBase64Url('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
    const xy = { x: toBase64Url(pub.slice(1, 33)), y: toBase64Url(pub.slice(33)) };
    const curve = { name: 'ECDH', namedCurve: 'P-256' };
    const jwk = { kty: 'EC', crv: 'P-256', ...xy };
    const pair = {
      publicKey: await crypto.subtle.importKey('jwk', jwk, curve, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, curve, true, ['deriveBits']),
    };
    const sealed = await encrypt('When I grow up, I want to be a watermelon', {
      p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    }, pair, fromBase64Url('DGv6ra1nlYgDCS1FRnbzlw'));
    expect(toBase64Url(sealed)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });

  it('signs in a way the push service can check', async () => {
    const keys = await newServerKeys();
    const [, token, k] = /^vapid t=(\S+), k=(\S+)$/.exec(await authorization('https://fcm.googleapis.com/fcm/send/x', keys, 'https://a.test/', NOON))!;
    const [head, claims, signature] = token!.split('.') as [string, string, string];
    const key = await webcrypto.subtle.importKey('raw', fromBase64Url(k!), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromBase64Url(signature), new TextEncoder().encode(`${head}.${claims}`))).toBe(true);
    expect(JSON.parse(atob(claims))).toEqual({ aud: 'https://fcm.googleapis.com', exp: NOON / 1000 + 12 * 3600, sub: 'https://a.test/' });
  });

  it('only accepts addresses of real push services', () => {
    const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
    const ok = (endpoint: string) => isPushAddress({ endpoint, ...keys });
    expect(['https://fcm.googleapis.com/fcm/send/abc', 'https://web.push.apple.com/Q', 'https://updates.push.services.mozilla.com/w', 'https://db5p.notify.windows.com/w'].map(ok)).toEqual([true, true, true, true]);
    expect(['http://fcm.googleapis.com/x', 'https://evil.test/', 'https://fcm.googleapis.com.evil.test/', 'https://evilpush.apple.com/', 'https://fcm.googleapis.com:8080/', 'nonsense'].map(ok)).toEqual(Array(6).fill(false));
    expect(isPushAddress({ endpoint: 'https://web.push.apple.com/Q', p256dh: 'x', auth: 'y' })).toBe(false);
    expect(isPushAddress(null)).toBe(false);
  });
});

describe('forecast', () => {
  it('foresees exactly what the game will show', () => {
    for (let seed = 0; seed < 25; seed++) {
      const pet = grown({ seed });
      const plan = forecast(pet, offset);
      const hungry = plan.find((r) => r.kind === 'hungry')!;
      expect(advance(pet, hungry.at - 60_000).hunger).toBeGreaterThanOrEqual(25);
      expect(advance(pet, hungry.at).hunger).toBeLessThan(25);
      const sick = plan.find((r) => r.kind === 'sick');
      if (sick) expect(advance(pet, sick.at).sick).toBe(true);
    }
  });

  it('mentions each need once, never at night, and stops at the end', () => {
    for (let seed = 0; seed < 50; seed++) {
      // Young enough that old age doesn't come first.
      const plan = forecast(grown({ seed, ageMinutes: 4 * 1440 }), offset);
      const kinds = plan.map((r) => r.kind);
      expect(new Set(kinds).size).toBe(kinds.length);
      expect(kinds).toContain('danger');
      expect(kinds.length).toBeLessThanOrEqual(5);
      for (const { at } of plan) expect(new Date(at).getHours()).toSatisfy((h: number) => h >= 8 && h < 22);
    }
  });

  it('leaves out what the player already saw', () => {
    expect(forecast(grown({ hunger: 10, sick: true }), offset).map((r) => r.kind)).not.toEqual(expect.arrayContaining(['hungry']));
    expect(forecast({ ...grown(), stage: 'dead' }, offset)).toEqual([]);
  });

  it('announces hatching and growing', () => {
    const kinds = forecast(newEgg(NOON, 3), offset);
    expect(kinds[0]).toEqual({ kind: 'hatched', at: NOON + 5 * 60_000 });
    expect(kinds.filter((r) => r.kind === 'grown').length).toBeGreaterThanOrEqual(1);
  });

  it('moves the night to the morning, in the phone\'s own time', () => {
    const helsinki = -180;
    const at = (h: number, m = 0) => Date.UTC(2026, 5, 3, h, m) + helsinki * 60_000;
    expect(afterNight(at(21, 59), helsinki)).toBe(at(21, 59));
    expect(afterNight(at(22), helsinki)).toBe(at(32));
    expect(afterNight(at(3, 20), helsinki)).toBe(at(8));
    expect(afterNight(at(8), helsinki)).toBe(at(8));
  });
});

describe('drunk texts', () => {
  const at = (h: number) => new Date(2026, 5, 3, h).getTime();
  it('come a few times while it sobers up, and once with the headache', () => {
    expect(forecastTexts(grown(), offset)).toEqual([]);
    expect(forecastTexts(grown({ drunk: 30 }), offset).map((t) => [t.kind, (t.at - NOON) / 60_000])).toEqual([['drunk', 16], ['drunk', 55]]);
    const party = forecastTexts(grown({ drunk: 60, hangover: 180 }), offset);
    expect(party.map((t) => t.kind)).toEqual(['drunk', 'drunk', 'drunk', 'hungover']);
    expect(party.every(isReminder)).toBe(true);
    // Fast asleep at first.
    expect(forecastTexts(grown({ drunk: 90, hangover: 360, sleep: 'nap', energy: 100 }), offset).map((t) => t.kind)).toEqual(['drunk', 'drunk', 'hungover']);
  });
  it('stay the same however often they are planned', () => {
    const pet = grown({ drunk: 60, hangover: 180 });
    const plan = forecastTexts(pet, offset);
    for (const minutes of [1, 7, 20]) expect(forecastTexts(advance(pet, NOON + minutes * 60_000), offset)).toEqual(plan);
  });
  it('never come at night', () => {
    const night = grown({ drunk: 60, hangover: 180, lastTick: at(21) + 45 * 60_000, awakeUntil: at(24) });
    const texts = forecastTexts(night, offset);
    expect(texts.map((t) => [t.kind, new Date(t.at).getHours()])).toEqual([['hungover', 8]]);
  });
  it('have as many words as there are numbers', () => {
    for (const { push } of Object.values(MESSAGES)) {
      expect(push.drunk).toHaveLength(TEXTS);
      expect(new Set([...push.drunk, ...push.hungover]).size).toBe(TEXTS + push.hungover.length);
    }
    for (const which of [-1, TEXTS, 1.5, '1', undefined]) expect(isReminder({ kind: 'drunk', at: NOON, which })).toBe(false);
  });
});

describe('from phone to phone', () => {
  let env: Env;
  let clock: number;
  let answer: number;
  let shown: { phone: string; title: string; body: string; tag: string; at: number }[];
  const readers = new Map<string, (sealed: Uint8Array) => Promise<string>>();
  beforeEach(() => {
    clock = NOON;
    answer = 201;
    shown = [];
    readers.clear();
    env = {
      DB: memoryDatabase(),
      send: (async (to: string, options: RequestInit) => {
        if (answer === 0) throw new TypeError('unreachable');
        if (answer < 300) shown.push({ phone: to.split('/').pop()!, at: clock, ...JSON.parse(await readers.get(to)!(options.body as Uint8Array)) });
        return new Response(null, { status: answer });
      }) as typeof fetch,
    };
  });

  /** A browser with real keys, that reads messages as RFC 8291 says. Written apart from the server's code. */
  async function browser(id: string): Promise<PushBrowser & { state: { permission: NotificationPermission; address: boolean } }> {
    const curve = { name: 'ECDH', namedCurve: 'P-256' };
    const pair = await webcrypto.subtle.generateKey(curve, true, ['deriveBits']) as webcrypto.CryptoKeyPair;
    const mine = Buffer.from(await webcrypto.subtle.exportKey('raw', pair.publicKey));
    const auth = Buffer.from(webcrypto.getRandomValues(new Uint8Array(16)));
    const endpoint = `https://web.push.apple.com/${id}`;
    const { hkdfSync, createDecipheriv } = await import('node:crypto');
    readers.set(endpoint, async (sealed) => {
      const data = Buffer.from(sealed);
      const [salt, theirs, body] = [data.subarray(0, 16), data.subarray(21, 86), data.subarray(86)];
      const shared = Buffer.from(await webcrypto.subtle.deriveBits({ name: 'ECDH', public: await webcrypto.subtle.importKey('raw', theirs, curve, false, []) }, pair.privateKey, 256));
      const secret = Buffer.from(hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), mine, theirs]), 32));
      const key = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: aes128gcm\0', 16));
      const decipher = createDecipheriv('aes-128-gcm', key, Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: nonce\0', 12)));
      decipher.setAuthTag(body.subarray(-16));
      const plain = Buffer.concat([decipher.update(body.subarray(0, -16)), decipher.final()]);
      expect(plain.at(-1)).toBe(2);
      return plain.subarray(0, -1).toString();
    });
    const state = { permission: 'default' as NotificationPermission, address: false };
    return {
      state,
      supported: true,
      permission: () => state.permission,
      ask: async () => (state.permission = state.permission === 'default' ? 'granted' : state.permission),
      address: async (key) => {
        if (key) state.address = true;
        return state.address ? { endpoint, p256dh: mine.toString('base64url'), auth: auth.toString('base64url') } : null;
      },
      forget: async () => { state.address = false; },
    };
  }

  async function phone(id: string, changes: Partial<Pet> = {}, language: 'fi' | 'en' = 'fi') {
    const files = new Map<string, string>();
    const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
    const net = { up: true, posts: 0 };
    const send = (async (url: string, options: RequestInit) => {
      if (!net.up) throw new TypeError('offline');
      net.posts++;
      return handle(new Request(url, { method: 'POST', body: options.body, headers: options.headers }), env, clock);
    }) as typeof fetch;
    const app = new App({ save: { ...newSave(NOON, language), pet: grown({ name: id.toUpperCase(), ...changes }) }, now: () => clock, persist: () => {}, beep: () => {} });
    const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
    const web = await browser(id);
    const notifier = app.notifier = new Notifier(app, 'https://x.test', store, 'notify', web, send);
    return { app, family, notifier, web, net, store, send };
  }
  /** Lets time pass, with the server's clock running every minute. */
  async function pass(ms: number): Promise<void> {
    for (const end = clock + ms; clock < end;) await deliver(env, clock += 60_000);
  }

  /** Until after the evening's news, even if they had to wait for a while. */
  const evening = () => pass(new Date(2026, 5, 3, 20, 5).getTime() - clock);
  const news = () => shown.filter((n) => n.tag === 'news');
  const today = (who: string, day: number) => shown.filter((n) => n.phone === who && new Date(n.at).getDate() === day);

  it('greets at once, then calls when the pet is hungry', async () => {
    const luna = await phone('luna', { hygiene: 100, poopIn: 900 });
    expect(await luna.notifier.turnOn()).toBeNull();
    expect(shown).toMatchObject([{ phone: 'luna', title: 'LUNA', body: MESSAGES.fi.push.hello, tag: 'pet' }]);
    const hungry = forecast(luna.app.pet, offset).find((r) => r.kind === 'hungry')!.at;
    await pass(hungry - clock - 60_000);
    expect(shown.map((n) => n.body)).not.toContain(MESSAGES.fi.push.hungry);
    await pass(60_000);
    expect(shown.at(-1)!.body).toBe(MESSAGES.fi.push.hungry);
    await pass(3 * 24 * HOUR);
    expect(shown.filter((n) => n.body === MESSAGES.fi.push.hungry)).toHaveLength(1);
    expect(shown.length).toBeLessThanOrEqual(6);
    expect(shown.map((n) => n.body)).toContain(MESSAGES.fi.push.sad);
  });

  it("reminds of a relative's birthday on its morning, once, and not after a change of mind", async () => {
    const [luna, pulla] = [await phone('luna'), await phone('pulla')];
    await luna.family.join('Äiti', null);
    await pulla.family.join('Ville', luna.family.code);
    await luna.notifier.turnOn();
    await pulla.notifier.turnOn();
    const wish = MESSAGES.fi.push.named.birthday('VILLE');
    const wishes = () => shown.filter((n) => n.body === wish);
    pulla.app.update({ birthday: '06-05' });
    await pulla.family.sync();
    for (let i = 0; i < 3; i++) await luna.family.sync();
    expect((await env.DB.prepare("SELECT kind FROM notes WHERE key LIKE 'bday:%'").all()).results).toHaveLength(1);
    const morning = new Date(2026, 5, 5, 9).getTime();
    await pass(morning - clock - 60_000);
    expect(wishes()).toEqual([]);
    await pass(2 * 60_000);
    expect(wishes()).toMatchObject([{ phone: 'luna', title: 'LUNA', body: wish, tag: 'birthday-VILLE' }]);
    await luna.family.sync();
    await pass(HOUR);
    expect(wishes()).toHaveLength(1);
    // Another day replaces the plan, and no day drops it.
    const planned = async () => (await env.DB.prepare("SELECT due FROM notes WHERE key LIKE 'bday:%'").all<{ due: number }>()).results.map(({ due }) => new Date(due).getDate());
    pulla.app.update({ birthday: '06-20' });
    await pulla.family.sync();
    await luna.family.sync();
    expect(await planned()).toEqual([20]);
    pulla.app.update({ birthday: null });
    await pulla.family.sync();
    await luna.family.sync();
    expect(await planned()).toEqual([]);
    // Whoever leaves the family hears nothing more.
    pulla.app.update({ birthday: '06-20' });
    await pulla.family.sync();
    await luna.family.sync();
    expect(await planned()).toEqual([20]);
    await luna.family.leave();
    expect(await planned()).toEqual([]);
  });

  it('changes the plan when the pet is cared for, and only then', async () => {
    const luna = await phone('luna', { hunger: 30 });
    await luna.notifier.turnOn();
    const { posts } = luna.net;
    await luna.notifier.update();
    expect(luna.net.posts).toBe(posts);
    luna.app.do('meal');
    luna.app.do('meal');
    await luna.notifier.update();
    expect(luna.net.posts).toBe(posts + 1);
    await pass(3 * HOUR);
    expect(shown.map((n) => n.body)).not.toContain(MESSAGES.fi.push.hungry);
  });

  it('sends the plan later if there was no connection', async () => {
    const luna = await phone('luna', { hunger: 30 });
    await luna.notifier.turnOn();
    luna.net.up = false;
    luna.app.do('meal');
    await luna.notifier.update();
    luna.net.up = true;
    const { posts } = luna.net;
    await luna.notifier.update();
    expect(luna.net.posts).toBe(posts + 1);
  });

  it('sends no reminders during a holiday, and plans again after it', async () => {
    const luna = await phone('luna', { hunger: 30 });
    await luna.notifier.turnOn();
    shown = [];
    const planned = async () => (await env.DB.prepare('SELECT * FROM notes').all()).results.length;
    luna.app.startHoliday();
    await vi.waitFor(async () => expect(await planned()).toBe(0));
    await pass(3 * 24 * HOUR);
    expect(shown).toEqual([]);
    luna.app.endHoliday();
    await vi.waitFor(async () => expect(await planned()).toBeGreaterThan(0));
    await pass(2 * HOUR);
    expect(shown.map((n) => n.body)).toEqual([MESSAGES.fi.push.hungry]);
  });

  async function relatives() {
    const [luna, pulla] = [await phone('luna'), await phone('pulla', {}, 'en')];
    await luna.family.join('Äiti', null);
    await pulla.family.join('Ville', luna.family.code);
    await luna.family.sync();
    await pulla.notifier.turnOn();
    shown = [];
    return { luna, pulla, visit: async (kind: 'play' | 'cake') => { luna.family.visit(luna.family.relatives[0]!, kind); await new Promise((r) => setTimeout(r, 20)); } };
  }

  it('tells about a visitor once, in the receiver\'s language', async () => {
    const { visit, luna } = await relatives();
    await visit('play');
    await visit('cake');
    await luna.family.sync();
    await evening();
    expect(news()).toMatchObject([{ phone: 'pulla', title: 'PULLA', body: 'ÄITI brought me a cake!', tag: 'news' }]);
  });

  it('tells the family of the wall once, but not what is on it, nor whoever has already looked', async () => {
    const { luna, pulla } = await relatives();
    await luna.family.toWall('text', 'SECRET PARTY');
    await luna.family.toWall('sign', 'cake');
    await evening();
    expect(news()).toMatchObject([{ phone: 'pulla', title: 'PULLA', body: "ÄITI put something on the family's wall!", tag: 'news' }]);
    await luna.family.toWall('text', 'AGAIN');
    await pulla.family.readWall();
    await pass(24 * HOUR);
    expect(news()).toHaveLength(1);
  });

  it('tells the family that the story goes on, and when it ends', async () => {
    const { luna, pulla } = await relatives();
    await luna.family.toStory(1, 'A SECRET', null);
    await evening();
    expect(news()).toMatchObject([{ phone: 'pulla', title: 'PULLA', body: "ÄITI went on with the family's story. What happens next?", tag: 'news' }]);
    for (let i = 0; i < 6; i++) expect(await (i % 2 ? luna : pulla).family.toStory(1, 'MORE', null)).toBeNull();
    expect(await luna.family.toStory(1, 'TWICE IN A ROW', null)).toBe('late');
    expect(await pulla.family.toStory(1, 'THE END', null)).toBeNull();
    await luna.family.toStory(2, 'A NEW ONE', null);
    await pulla.family.readStory();
    await pass(24 * HOUR);
    expect(news()).toHaveLength(1); // read already
  });

  it('says nothing about visitors already met, or after leaving the family', async () => {
    const { visit, pulla } = await relatives();
    await visit('play');
    await pulla.family.sync(); // the game is open
    await pass(24 * HOUR);
    expect(news()).toEqual([]);
    await visit('cake');
    await pulla.family.leave();
    await pass(24 * HOUR);
    expect(news()).toEqual([]);
  });

  it('tells the others when the family reaches its goal', async () => {
    const { luna, pulla } = await relatives();
    for (let i = 0; i < 20; i++) luna.app.recordScore('left-right', 3, true);
    await new Promise((r) => setTimeout(r, 40));
    await evening();
    expect(news()).toMatchObject([{ phone: 'pulla', title: 'PULLA', body: 'Our family reached the goal of the week! Come and celebrate.', tag: 'news' }]);
    await pulla.family.sync();
    await luna.family.sync();
    await pass(24 * HOUR);
    expect(news()).toHaveLength(1);
  });

  it('sends what a tipsy pet has to say to its own player only', async () => {
    const { luna, pulla } = await relatives();
    await luna.notifier.turnOn();
    shown = [];
    luna.app.update({ adult: true });
    luna.app.do('drink');
    await luna.notifier.update();
    await pass(HOUR);
    const texts = shown.filter((n) => (MESSAGES.fi.push.drunk as string[]).includes(n.body));
    expect(texts).toHaveLength(1); // one a day is enough
    expect(texts.every((n) => n.phone === 'luna' && n.title === 'LUNA' && n.tag === 'text')).toBe(true);
    expect(shown.filter((n) => n.phone === 'pulla')).toEqual([]);
    expect(JSON.stringify(pulla.family.view)).not.toContain('drunk');
  });

  it('tells about pets in care, on both sides', async () => {
    const { luna, pulla } = await relatives();
    const settle = () => new Promise((r) => setTimeout(r, 40));
    luna.family.askToSit(luna.family.relatives[0]!);
    await settle();
    await pass(60_000);
    expect(shown).toMatchObject([{ phone: 'pulla', title: 'PULLA', body: 'ÄITI asks: could you look after my pet?', tag: 'visit-ÄITI' }]);
    shown = [];
    await luna.notifier.turnOn();
    shown = [];
    await pulla.family.sync();
    pulla.family.answer(pulla.family.asking[0]!.id, true);
    await settle();
    await pulla.notifier.update();
    await pass(60_000);
    expect(shown.map((n) => n.body)).toEqual(['VILLE hoitaa minua nyt!']);
    await pass(24 * HOUR);
    expect(shown.filter((n) => n.body === 'LUNA is in your care and needs something.')).toHaveLength(1);
    expect(shown.filter((n) => n.phone === 'luna')).toHaveLength(1); // the owner can relax
  });

  it('lets a visit at night wait until the next evening', async () => {
    const { visit } = await relatives();
    clock = new Date(2026, 5, 3, 23, 30).getTime();
    await visit('cake');
    await env.DB.prepare("DELETE FROM notes WHERE key LIKE 'plan:%'").all(); // its own pet needs nothing
    await pass(18.4 * HOUR);
    expect(news()).toEqual([]);
    await pass(2.2 * HOUR);
    expect(news()).toHaveLength(1);
  });

  /** Notes that are due at the same time, straight into the server. */
  const plan = async (phone: string, ...notes: [kind: string, who: string, due: number][]) => {
    const { id } = (await env.DB.prepare('SELECT id FROM phones WHERE endpoint LIKE ?').bind(`%/${phone}`).first<{ id: string }>())!;
    await env.DB.prepare('DELETE FROM notes WHERE phone = ?').bind(id).all();
    await env.DB.batch(notes.map(([kind, who, due], i) => env.DB.prepare('INSERT INTO notes (phone, key, kind, who, due) VALUES (?, ?, ?, ?, ?)').bind(id, `x:${i}`, kind, who, due)));
  };

  it('tells a whole day of news in one message', async () => {
    const luna = await phone('luna');
    await luna.notifier.turnOn();
    shown = [];
    const at = new Date(2026, 5, 3, 18).getTime();
    await plan('luna', ...Array.from({ length: 24 }, (_, i): [string, string, number] => [['wall', 'story', 'cake', 'throw', 'duel'][i % 5]!, ['ÄITI', 'VILLE', 'MUMMO', 'KAISA'][i % 4]!, at]), ['challenge', '', at]);
    await evening();
    expect(shown).toMatchObject([{ body: expect.stringMatching(/^Uutta: (\S+, ){2}\S+ ja 1 muuta\. Tule katsomaan!$/), tag: 'news', at }]);
    expect((await env.DB.prepare('SELECT * FROM notes').all()).results).toEqual([]);
  });

  it('disturbs three times a day at most, never twice in two hours, and loses nothing', async () => {
    const luna = await phone('luna');
    await luna.notifier.turnOn();
    shown = [];
    await plan('luna', ['hungry', '', NOON], ['sad', '', NOON], ['dirty', '', NOON], ['sick', '', NOON], ['grown', '', NOON], ['wall', 'ÄITI', new Date(2026, 5, 3, 18).getTime()]);
    await pass(60 * HOUR);
    expect(today('luna', 3)).toHaveLength(3);
    expect(shown).toHaveLength(6);
    for (let i = 1; i < shown.length; i++) expect(shown[i]!.at - shown[i - 1]!.at).toBeGreaterThanOrEqual(2 * HOUR);
    for (const { at } of shown) expect(new Date(at).getHours()).toSatisfy((h: number) => h >= 8 && h < 22);
  });

  it('always calls for a pet in danger, and asks a relative for help at once', async () => {
    const luna = await phone('luna');
    await luna.notifier.turnOn();
    shown = [];
    const { ask } = MESSAGES.fi.push.named;
    await plan('luna', ['hungry', '', NOON], ['ask', 'VILLE', NOON + 10 * 60_000], ['sad', '', NOON + HOUR], ['dirty', '', NOON + HOUR], ['danger', '', NOON + 4 * HOUR]);
    await pass(9 * HOUR);
    expect(shown.map((n) => n.body)).toEqual([MESSAGES.fi.push.hungry, ask('VILLE'), expect.any(String), MESSAGES.fi.push.danger]);
    expect(shown[1]!.at).toBe(NOON + 10 * 60_000);
    expect(shown[3]!.at).toBe(NOON + 4 * HOUR);
  });

  it('stops completely when turned off', async () => {
    const luna = await phone('luna');
    await luna.notifier.turnOn();
    await luna.notifier.turnOff();
    shown = [];
    await luna.notifier.update();
    await pass(24 * HOUR);
    expect(shown).toEqual([]);
    expect(luna.web.state.address).toBe(false);
    for (const table of ['phones', 'notes', 'pushes']) expect((await env.DB.prepare(`SELECT * FROM ${table}`).all()).results).toEqual([]);
  });

  it('tries again when the push service is down, and gives up on removed games', async () => {
    const luna = await phone('luna', { hunger: 25.05 });
    await luna.notifier.turnOn();
    shown = [];
    answer = 0;
    await pass(3 * 60_000);
    answer = 503;
    await pass(6 * 60_000);
    expect(shown).toEqual([]);
    answer = 201;
    await pass(15 * 60_000);
    expect(shown.map((n) => n.body)).toEqual([MESSAGES.fi.push.hungry]);
    answer = 410;
    await pass(48 * HOUR);
    expect((await env.DB.prepare('SELECT * FROM phones').all()).results).toEqual([]);
  });

  it('explains why it can\'t be turned on', async () => {
    const luna = await phone('luna');
    answer = 500;
    expect(await luna.notifier.turnOn()).toBe('offline');
    expect(luna.notifier.on).toBe(false);
    luna.web.state.permission = 'denied';
    expect(await luna.notifier.turnOn()).toBe('blocked');
    luna.web.supported = false;
    expect(await luna.notifier.turnOn()).toBe('unsupported');
  });

  it('is suggested once per phone', async () => {
    const luna = await phone('luna');
    expect(luna.notifier.shouldOffer()).toBe(true);
    luna.notifier.offered();
    expect(luna.notifier.shouldOffer()).toBe(false);
    expect(new Notifier(luna.app, 'https://x.test', luna.store, 'notify', luna.web, luna.send).shouldOffer()).toBe(false);
  });

  it('refuses nonsense', async () => {
    const good = { push: { endpoint: 'https://web.push.apple.com/a', p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }, language: 'fi', name: 'LUNA', offset: -180, plan: [] };
    const status = async (body: unknown) => (await handle(new Request('https://x.test/phone', { method: 'POST', body: JSON.stringify(body) }), env, clock)).status;
    expect(await status(good)).toBe(200);
    for (const change of [{ push: null }, { push: { ...good.push, endpoint: 'https://evil.test/' } }, { language: 'sv' }, { name: 'x'.repeat(11) }, { offset: 1e6 }, { plan: 'all' }]) {
      expect(await status({ ...good, ...change }), JSON.stringify(change)).toBe(400);
    }
  });
});
