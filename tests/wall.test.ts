import { afterEach, beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { fromCode, newSave, parseSave, toCode, type Save } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { packArt, thumbnail, unpackArt } from '../src/art';
import { deliver } from '../server/notify';
import { ART_LENGTH, hasLink, isWallPost, WALL_LENGTH } from '../src/family/protocol';
import { tidyMessage, wrap } from '../src/family/wall-text';
import type { Sender } from '../src/family/wall-window';
import { choose, pick } from './menu';

const NOON = new Date(2026, 5, 10, 12).getTime();
const DAY = 86_400_000;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

function phone(name: string, pet: Partial<Pet> = {}) {
  const save = { ...newSave(clock, 'en'), surprise: { day: 1e6, feted: 99 }, cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher', 'scarf'] as Save['outfits'] };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...pet };
  save.daily = { day: Math.floor(NOON / DAY), tasks: [], done: [] };
  /** Stands in for the windows for writing and drawing. */
  const windows: { write: Sender | null; draw: Sender | null } = { write: null, draw: null };
  const app = new App({ openWrite: (send) => { windows.write = send; }, openDraw: (_purpose, send) => { windows.draw = send; }, save, now: () => clock, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const files = new Map<string, string>();
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const asked: string[] = [];
  const net = { up: true };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    asked.push(new URL(url).pathname);
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, windows, store, send, asked, net, wait, press };
}
const settle = () => new Promise((done) => setTimeout(done, 60));
async function twoPhones() {
  const [a, b] = [phone('LUNA'), phone('PULLA')];
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b] as const;
}

const ART = packArt(Array.from({ length: 1024 }, (_, i) => i % 33 === 0 || i % 32 === 5));
type Phone = ReturnType<typeof phone>;
const ask = async (p: Phone, path: string, body: object) => {
  const reply = await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { Authorization: `Bearer ${p.app.save.family!.token}` } }), env, clock);
  return { status: reply.status, body: await reply.json() as { posts?: { body: string; hearts: string[] }[]; error?: string } };
};
const post = (body: string, kind = 'text', id = Math.random().toString(36).slice(2).padEnd(12, '0')) => ({ post: { id, kind, body } });
const openWall = async (p: Phone) => { p.app.home(); choose(p.app, 'more', 'FAMILY', 'WALL'); await settle(); p.wait(50); };

it('shows what the family writes, with hearts, and only to the family', async () => {
  const [a, b] = await twoPhones();
  const c = phone('OUTO');
  await c.family.join('Outo', null);
  await openWall(b);
  expect(b.app.describe()).toBe('WALL: NOTHING HERE YET. WRITE THE FIRST ONE!. B WRITE  C BACK');
  b.press('B');
  pick(b.app, 'WRITE');
  expect(await b.windows.write!('SAUNA IS WARM (AT 7)!')).toBeNull();
  expect(b.app.describe()).toBe('ON THE WALL!');
  b.press('A');
  expect(b.app.describe()).toMatch(/^WALL 1\/1\. VILLE, 10\.6\. 12:00: SAUNA IS WARM \(AT 7\)!\. /);

  // The other phone hears of it, once.
  await a.family.beat();
  a.wait(50);
  expect(a.app.describe()).toBe('NEWS ON THE WALL!');
  a.wait(4000);
  await a.family.beat();
  a.wait(50);
  expect(a.app.describe()).toContain('Your adult LUNA');
  a.press('B');
  pick(a.app, 'WALL');
  await settle();
  a.wait(50);
  expect(a.app.describe()).toContain('SAUNA IS WARM');
  expect(a.family.wallUnread).toBe(false);
  a.press('BB'); // a heart comes first
  await settle();
  expect(a.app.describe()).toBe('HEART GIVEN!');
  a.press('A');
  expect(a.app.describe()).toContain('. <3 ÄITI. ');
  await b.family.beat();
  expect(b.family.wallUnread).toBe(false); // one's own is no news
  // A ready-made one, a picture, and taking one's own away.
  clock += 1000;
  a.press('B');
  pick(a.app, 'READY-MADE', 'THANK YOU!');
  await settle();
  clock += 1000;
  a.press('AB');
  pick(a.app, 'PICTURE', 'SUN');
  await settle();
  a.press('A');
  expect(a.app.describe()).toMatch(/^WALL 1\/3\. ÄITI, .*: SUN\. /);
  a.press('A');
  expect(a.app.describe()).toContain('2/3. ÄITI');
  a.press('B');
  pick(a.app, 'REMOVE', 'YES');
  await settle();
  expect(a.family.wall.map((p) => p.body)).toEqual(['sun', 'SAUNA IS WARM (AT 7)!']);

  await c.family.readWall();
  expect(c.family.wall).toEqual([]);
  expect((await ask(c, '/here', { host: null })).body).toMatchObject({ wall: 0 });
});

it('keeps friends from other families away from the wall', async () => {
  const [a] = await twoPhones();
  const c = phone('OUTO');
  await c.family.join('Outo', null);
  const code = await a.family.friendCode() as { code: string };
  expect(await c.family.befriend(code.code)).toBeNull();
  const mine = post('FAMILY ONLY');
  await ask(a, '/wall', mine);
  expect((await ask(c, '/wall', {})).body.posts).toEqual([]);
  // Nor can they touch what's on it.
  await ask(c, '/wall', { heart: { id: mine.post.id, on: true } });
  await ask(c, '/wall', { remove: mine.post.id });
  expect((await ask(a, '/wall', {})).body.posts).toMatchObject([{ body: 'FAMILY ONLY', hearts: [] }]);
});

it('refuses nonsense, links and too much, and repeats change nothing', async () => {
  const [a, b] = await twoPhones();
  for (const bad of [post(''), post('  '), post('X'.repeat(61)), post('<script>;'), post('LOOK AT WWW.BAD'), post('GO TO EVIL.COM/X'), post('rocket', 'sign'), post('AAA', 'art'), post('X', 'video'), { post: null }, { post: { kind: 'text', body: 'X' } }]) {
    expect((await ask(a, '/wall', bad)).status, JSON.stringify(bad)).toBe(400);
  }
  const hello = post('HELLO');
  await ask(a, '/wall', hello);
  await ask(a, '/wall', hello);
  // Hearts: one from each, none for oneself; only one's own may be removed.
  for (const p of [a, b, b]) await ask(p, '/wall', { heart: { id: hello.post.id, on: true } });
  await ask(b, '/wall', { remove: hello.post.id });
  const { posts } = (await ask(a, '/wall', {})).body;
  expect(posts).toMatchObject([{ body: 'HELLO', hearts: [b.app.save.family!.id] }]);
  await ask(b, '/wall', { heart: { id: hello.post.id, on: false } });
  expect((await ask(a, '/wall', {})).body.posts![0]!.hearts).toEqual([]);
  for (let i = 0; i < 39; i++) await ask(a, '/wall', post(`N${i}`));
  expect(await ask(a, '/wall', post('ONE MORE'))).toMatchObject({ status: 429, body: { error: 'slow-down' } });
  expect(await a.family.toWall('text', 'ONE MORE')).toBe('slow-down');
  expect((await ask(b, '/wall', post('STILL FINE'))).status).toBe(200);
});

it('forgets the wall after a month, and whoever leaves', async () => {
  const [a, b] = await twoPhones();
  const old = post('OLD');
  await ask(a, '/wall', old);
  await ask(b, '/wall', { heart: { id: old.post.id, on: true } });
  await ask(b, '/wall', post('FROM VILLE'));
  await b.family.leave();
  expect((await ask(a, '/wall', {})).body.posts).toMatchObject([{ body: 'OLD', hearts: [] }]);
  const rows = async () => (await env.DB.prepare('SELECT id FROM wall').bind().all()).results.length;
  clock += 31 * DAY;
  expect((await ask(a, '/wall', {})).body.posts).toEqual([]);
  expect(await rows()).toBe(1);
  await deliver(env, Math.ceil(clock / 3_600_000) * 3_600_000);
  expect(await rows()).toBe(0);
});

it('writes offline-safe: the message stays in the window until it has gone', async () => {
  const [a] = await twoPhones();
  await openWall(a);
  a.press('B');
  pick(a.app, 'WRITE');
  a.net.up = false;
  expect(await a.windows.write!('HELLO')).toBe('offline');
  a.net.up = true;
  expect(await a.windows.write!('HELLO')).toBeNull();
  expect(a.family.wall).toHaveLength(1);
});

it('makes a message fit the pixel font, and the bubble', () => {
  expect(tidyMessage('  Hei  kaikki! 😂 Nähdään “pian” ❤️ ')).toBe('HEI KAIKKI! :D NÄHDÄÄN "PIAN" <3');
  expect(tidyMessage('Café & crème; 100% 🚀')).toBe('CAFE + CREME, 100%');
  expect(tidyMessage('🚀🚀')).toBe('');
  expect(tidyMessage('ä'.repeat(200))).toHaveLength(WALL_LENGTH);
  for (const text of ['x'.repeat(60), 'a '.repeat(30), `a ${'b'.repeat(21)} a ${'b'.repeat(21)} a cccccccccc`, 'eleven char '.repeat(5), 'Emoji 😀 (ok) = "1%"']) {
    const tidy = tidyMessage(text);
    expect(isWallPost({ id: 'x'.repeat(8), kind: 'text', body: tidy }), tidy).toBe(true);
    const lines = wrap(tidy, 21);
    expect(lines.length).toBeLessThanOrEqual(5);
    expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(21);
    expect(lines.join('').replaceAll(' ', '')).toBe(tidy.replaceAll(' ', ''));
  }
  for (const link of ['HTTPS://X', 'WWW.X', 'KATSO KISSA.FI', 'A.COM/B']) expect(hasLink(link), link).toBe(true);
  for (const text of ['HEI.TULEN KOHTA', 'KYLLÄ.SE ON', 'KLO 12.30', 'NO...', 'KIVA.FIINIÄ']) expect(hasLink(text), text).toBe(false);
});

it('packs drawings and draws them again', () => {
  const pixels = Array.from({ length: 1024 }, (_, i) => (i * 7919) % 5 < 2);
  expect(packArt(pixels)).toHaveLength(ART_LENGTH);
  expect(unpackArt(packArt(pixels))).toEqual(pixels);
  expect(thumbnail(packArt(pixels.map(() => true)))).toEqual(Array(16).fill('#'.repeat(16)));
});

it('gives a drawing, kept on the shelf and hung at home', async () => {
  const [a, b] = await twoPhones();
  choose(a.app, 'more', 'FAMILY', 'VISIT', 'VILLE');
  a.wait(1500);
  a.press('B');
  pick(a.app, 'DRAW A GIFT');
  expect(await a.windows.draw!(ART)).toBeNull();
  expect(a.app.describe()).toBe('GIFT SENT!');
  a.press('AB');
  pick(a.app, 'DRAW A GIFT');
  expect(a.app.describe()).toBe('AGAIN TOMORROW');
  await settle();
  await b.family.sync();
  b.wait(50);
  expect(b.app.describe()).toBe('ÄITI: DREW YOU A PICTURE!');
  b.wait(1500);
  b.press('B');
  await settle();
  await b.family.sync();
  const gift = { kind: 'drawing', nick: 'ÄITI', day: b.app.today, art: ART };
  expect(b.app.save.gifts).toEqual([gift]);
  b.app.home();
  choose(b.app, 'more', 'MY PET', 'ALBUM', 'GIFTS');
  b.press('B');
  expect(b.app.describe()).toBe('DRAWING, ÄITI. B SHOW  C BACK');
  b.press('B');
  expect(b.app.save.shown).toEqual(gift);
  b.app.home();
  b.wait(100);
  expect(fromCode(toCode(b.app.save))!.shown).toEqual(gift);
  expect(parseSave(JSON.stringify({ ...b.app.save, gifts: [{ ...gift, art: 'short' }, gift], shown: { ...gift, art: undefined } }))).toMatchObject({ gifts: [gift], shown: null });
  // In the news, without the picture; and gone from the server once it has been received.
  await a.family.readNews();
  expect(a.family.news).toContainEqual(expect.objectContaining({ kind: 'drawing', what: '' }));
  await deliver(env, Math.ceil(clock / 3_600_000) * 3_600_000);
  expect((await env.DB.prepare('SELECT id FROM drawings').bind().all()).results).toEqual([]);
});

it('hangs a drawing on the wall', async () => {
  const [a] = await twoPhones();
  await openWall(a);
  a.press('B');
  pick(a.app, 'DRAW');
  expect(await a.windows.draw!(ART)).toBeNull();
  a.press('A');
  a.wait(100);
  expect(a.app.describe()).toContain(': A DRAWING. ');
});
