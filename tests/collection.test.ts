import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { type BookPage, BOOK, BOOK_ITEMS, FIND_KINDS, FISH_KINDS, giftIn, nextFind, nextFish, tidyBook, asGift } from '../src/book';
import { newSave, parseSave, toCode, fromCode, type Save } from '../src/app/save';
import { BOOK_SPRITES } from '../src/display/finds';
import { Screen } from '../src/display/screen';
import { drawYardItem } from '../src/display/yard-view';
import { cardOf, FamilyClient } from '../src/family/client';
import { isGreeting } from '../src/family/greetings';
import { isCard, isView, weekOf, type Weekend } from '../src/family/protocol';
import type { Button } from '../src/games/types';
import { setLanguage, t } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { makeRng } from '../src/sim/rng';
import { tidyYard, toggleYard, YARD_ITEMS } from '../src/yard';
import { choose, pick } from './menu';

const NOON = new Date(2026, 5, 3, 12).getTime();
const DAY = 86_400_000;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => { setLanguage('fi'); vi.restoreAllMocks(); });

function phone(name: string, changes: Partial<Save> = {}, pet: Partial<Pet> = {}) {
  const save: Save = { ...newSave(clock, 'en'), cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 }, surprise: { day: 1e6, feted: 99 }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher'], coins: 100, ...changes };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...pet };
  // No tasks for today, so that they can't interrupt.
  save.daily = { day: Math.floor(NOON / DAY), tasks: [], done: [] };
  const files = new Map<string, string>();
  const app = new App({ save, now: () => clock, persist: (s) => { files.set('save', JSON.stringify(s)); }, beep: () => {}, hourOf: () => 12 });
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const net = { up: true };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, net, files, wait, press, saved: () => parseSave(files.get('save')!)! };
}
type Phone = ReturnType<typeof phone>;
const settle = () => new Promise((done) => setTimeout(done, 60));
async function twoPhones(a = phone('LUNA'), b = phone('PULLA')): Promise<[Phone, Phone]> {
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b];
}

// --- The collection ---

it('has a picture that fits for everything there is to collect', () => {
  expect(new Set(BOOK_ITEMS).size).toBe(36);
  expect(new Set(BOOK_ITEMS.map((item) => BOOK_SPRITES[item].join('\n'))).size).toBe(36);
  for (const item of BOOK_ITEMS) {
    expect(BOOK_SPRITES[item].length, item).toBeLessThanOrEqual(14);
    for (const row of BOOK_SPRITES[item]) { expect(row.length, item).toBeLessThanOrEqual(20); expect(row).toMatch(/^[#o.]+$/); }
  }
});

it('brings up every fish sooner or later, but some much more rarely', () => {
  const rng = makeRng(7);
  const count = (month: number) => {
    const caught = Object.fromEntries(FISH_KINDS.map((fish) => [fish, 0])) as Record<string, number>;
    for (let i = 0; i < 20_000; i++) caught[nextFish(rng, new Date(2026, month, 15).getTime())]!++;
    return caught;
  };
  const summer = count(6);
  for (const fish of FISH_KINDS) expect(summer[fish], fish).toBeGreaterThan(80);
  expect(summer.perch!).toBeGreaterThan(summer.goldfish! * 12);
  expect(count(0).burbot!).toBeGreaterThan(summer.burbot! * 3);
  expect(nextFish(() => 0.999999999, NOON)).toBe('boot');
});

it('finds what is still missing more often than not', () => {
  const rng = makeRng(3);
  const book = Object.fromEntries(FIND_KINDS.slice(1).map((item) => [item, 1]));
  const found = Array.from({ length: 1000 }, () => nextFind(rng, book));
  expect(found.filter((item) => item === FIND_KINDS[0]).length).toBeGreaterThan(550);
  expect(new Set(found).size).toBe(FIND_KINDS.length);
});

it('keeps only what it knows of a book, and loads books from newer versions', () => {
  expect(tidyBook({ perch: 3, boot: 0, roach: -1, pike: 1.5, dragon: 2, leaf: 100, __proto__: 1 })).toEqual({ perch: 3 });
  for (const damaged of [null, 5, 'x', [1, 2]]) expect(tidyBook(damaged)).toEqual({});
  const save = { ...newSave(NOON), book: { perch: 2 }, yard: { owned: ['gnome' as const, 'well' as const], placed: ['well' as const], day: 5 } };
  expect(fromCode(toCode(save))).toEqual(save);
  const odd = { ...save, yard: { owned: ['gnome', 'spaceship'], placed: ['spaceship', 'well', 'gnome'], day: 'x' } };
  expect(parseSave(JSON.stringify(odd))!.yard).toEqual({ owned: ['gnome'], placed: ['gnome'], day: 0 });
});

it('collects what is caught in the fishing game', () => {
  const { app, press, wait, saved } = phone('LUNA');
  choose(app, 'play', 'FISHING');
  press('B');
  // A perfect angler: pulls exactly when the float goes under.
  const session = (app.scene as unknown as { session: { phase: string; score: number } }).session;
  for (let i = 0; i < 4000 && session.score < 5; i++) { app.tick(16); if (session.phase === 'bite') press('B'); }
  expect(Object.values(app.save.book).reduce((sum, n) => sum + n, 0)).toBe(5);
  expect(saved().book).toEqual(app.save.book);
  wait(100);
});

it('finds one thing in the garden each day, and keeps the harvest', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const { app, press, wait } = phone('LUNA', { patch: { seed: 'pumpkin', growth: 6, day: 0 } });
  choose(app, 'more', 'HOME', 'GO OUTSIDE');
  press('A');
  expect(app.describe()).toContain('GARDEN.');
  wait(2000);
  expect(app.describe()).toContain('NEW: FEATHER');
  wait(3000);
  press('A');
  wait(3000);
  expect(app.describe()).toContain('GARDEN.');
  expect(app.save.book).toEqual({ feather: 1 });
  wait(3000);
  press('BB');
  expect(app.describe()).toContain('WHAT A HARVEST!');
  expect(app.save.book).toEqual({ feather: 1, pumpkin: 1 });
  clock += DAY;
  app.setPet({ ...app.pet, lastTick: clock });
  press('CA');
  wait(2000);
  expect(app.describe()).toContain('NEW: ACORN');
  expect(app.save.book.feather).toBe(1);
});

it('shows the book, and pays once for a full page', () => {
  const book = Object.fromEntries(BOOK.fish.slice(1).map((fish) => [fish, 1]));
  const { app, press, wait } = phone('LUNA', { book });
  choose(app, 'more', 'MY PET', 'ALBUM');
  pick(app, 'COLLECTION');
  expect(app.describe()).toBe('COLLECTION menu: FISH 11/12');
  press('B');
  expect(app.describe()).toBe('FISH: NOT FOUND YET. A NEXT  B LOOK  C BACK');
  press('B');
  expect(app.describe()).toBe('NOT FOUND YET. GO FISHING. C BACK');
  press('B' + 'A' + 'B');
  expect(app.describe()).toBe('ROACH. YOU HAVE 1. B GIVE AWAY  C BACK');
  press('B');
  expect(app.describe()).toBe('INVITE FAMILY FIRST');
  press('CCCCCC');
  expect(app.collect('perch')).toBe(true);
  expect(app.save.coins).toBe(150);
  expect(app.describe()).toContain('PAGE FULL! +50');
  expect(app.collect('perch')).toBe(false);
  expect(app.save.coins).toBe(150);
  // Every page and picture can be looked at.
  for (const page of Object.keys(BOOK) as BookPage[]) for (const item of BOOK[page]) app.collect(item);
  for (const row of ['FISH', 'NATURE']) {
    app.home();
    choose(app, 'more', 'MY PET', 'ALBUM', 'COLLECTION', row);
    for (let i = 0; i < 12; i++) { press('B'); wait(200); press('CA'); }
  }
  wait(100);
});

it('gives what there is to spare to a relative, once a day', async () => {
  const [a, b] = await twoPhones(phone('LUNA', { book: { pike: 3, leaf: 1 } }));
  choose(a.app, 'more', 'MY PET', 'ALBUM', 'COLLECTION', 'FISH');
  a.press('AAAA' + 'B' + 'B');
  expect(a.app.describe()).toBe('TO WHOM? menu: VILLE');
  a.press('B');
  expect(a.app.describe()).toBe('GIFT SENT!');
  a.wait(1700);
  expect(a.app.describe()).toBe('PIKE. YOU HAVE 2. B GIVE AWAY  C BACK');
  a.press('BB');
  expect(a.app.describe()).toBe('AGAIN TOMORROW');
  expect(a.app.save.book.pike).toBe(2);
  // It doesn't use up the day's greeting.
  expect(a.family.canGreet(a.family.relatives[0]!)).toBe(true);
  await settle();
  expect(a.app.save.family!.cards).toEqual([]);

  await b.family.sync();
  b.wait(100);
  expect(b.app.describe()).toBe('ÄITI: GAVE YOU THIS: NEW: PIKE');
  expect(b.saved().book).toEqual({ pike: 1 });
  expect(b.app.pet.happy).toBe(60);
  await settle();
  b.wait(1000);
  b.press('B');
  b.wait(200);
  expect(b.app.describe()).toContain('PULLA');
  expect(b.app.save.book).toEqual({ pike: 1 });
  expect(b.family.canGive(b.family.relatives[0]!)).toBe(true);
  // The last one stays.
  expect(b.family.give(b.family.relatives[0]!, 'pike')).toBe(false);
  clock += DAY;
  expect(a.family.give(a.family.relatives[0]!, 'leaf')).toBe(false);
  expect(a.family.give(a.family.relatives[0]!, 'pike')).toBe(true);
  expect(a.app.save.book).toEqual({ pike: 1, leaf: 1 });
});

it('keeps a gift given offline, and one from a newer game for later', async () => {
  const [a, b] = await twoPhones(phone('LUNA', { book: { boot: 2 } }));
  a.net.up = false;
  a.family.give(a.family.relatives[0]!, 'boot');
  await settle();
  expect(a.saved().family!.cards).toMatchObject([{ text: 'gift:boot' }]);
  a.net.up = true;
  await a.family.sync();
  await b.family.sync();
  expect(b.family.nextTreasure()).toMatchObject({ item: 'boot' });
  (b.family.view!.cards![0] as { text: string }).text = 'gift:unicorn';
  expect([b.family.nextTreasure(), b.family.nextCard()]).toEqual([null, null]);
  b.wait(300);
  expect(b.app.save.family!.taken).toEqual([]);
});

it('sends gifts in words that older games leave alone', () => {
  for (const item of BOOK_ITEMS) {
    expect(asGift(item).length).toBeLessThanOrEqual(20);
    expect(giftIn(asGift(item))).toBe(item);
    expect(isGreeting(asGift(item))).toBe(false);
  }
  expect([giftIn('hug'), giftIn('gift:'), giftIn('pike')]).toEqual([null, null, null]);
});

it('says on the phone what came: a card or something for the collection', async () => {
  const [a, b] = await twoPhones(phone('LUNA', { book: { boot: 3 } }));
  await env.DB.batch([env.DB.prepare('INSERT INTO phones (id, endpoint, p256dh, auth, language, name, "offset", member, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind('p', 'https://fcm.googleapis.com/x', '', '', 'fi', 'PULLA', 0, b.app.save.family!.id, clock)]);
  const list = async () => (await env.DB.prepare('SELECT kind, who FROM notes').all<{ kind: string; who: string }>()).results.map(({ kind, who }) => `${kind} ${who}`);
  a.family.give(a.family.relatives[0]!, 'boot');
  await settle();
  expect(await list()).toEqual(['treasure ÄITI']);
  clock += 1000;
  a.family.greet(a.family.relatives[0]!, 'hug');
  await settle();
  expect(await list()).toEqual(['card ÄITI']);
});

// --- The shared yard ---

it('has room for three things, the oldest giving way', () => {
  expect(toggleYard(['gnome', 'bench', 'well'], 'windmill')).toEqual(['bench', 'well', 'windmill']);
  expect(toggleYard(['gnome', 'bench'], 'gnome')).toEqual(['bench']);
  expect(tidyYard(['gnome', 'gnome', 'rocket', 'bench'])).toEqual(['gnome', 'bench']);
  expect([tidyYard(undefined), tidyYard('gnome')]).toEqual([[], []]);
});

it('shows everyone what a player has brought to the yard', async () => {
  const [a, b] = await twoPhones();
  choose(a.app, 'more', 'FAMILY', 'SHARED YARD');
  expect(a.app.describe()).toBe("THE FAMILY'S YARD: GOALS MAKE IT GROW. A NEXT B CHOOSE C BACK");
  a.press('B');
  pick(a.app, 'SHAKE THE TREE');
  a.wait(300);
  // Members come in the order of their names on every phone.
  a.press('A');
  const mine = a.app.describe().includes('VILLE') ? 2 : 1;
  if (mine === 2) a.press('A');
  expect(a.app.describe()).toBe("THE FAMILY'S YARD: ÄITI. A NEXT B FURNISH C BACK");
  a.press('B');
  expect(a.app.describe()).toBe('GNOME 1/13: PRICE 10, YOURS 100. A NEXT  B BUY  C BACK');
  a.press('B');
  expect(a.app.save).toMatchObject({ coins: 90, yard: { owned: ['gnome'], placed: ['gnome'] } });
  a.press('AB');
  expect(a.app.save.yard.placed).toEqual(['gnome', 'mailbox']);
  a.press('B');
  expect(a.app.describe()).toBe('MAILBOX 2/13: IN THE ATTIC. A NEXT B PLACE C BACK');
  a.press('A'.repeat(9) + 'B');
  a.press('C');
  expect(a.app.describe()).toContain("YARD: ÄITI");
  await settle();
  await b.family.sync();
  choose(b.app, 'more', 'FAMILY', 'SHARED YARD');
  while (!b.app.describe().includes('ÄITI')) b.press('A');
  expect(b.app.describe()).toContain('ÄITI (GNOME');
});

it('greets a relative there, with a joy once a day', async () => {
  const [a, b] = await twoPhones();
  const go = (p: Phone, who: string) => { p.app.home(); choose(p.app, 'more', 'FAMILY', 'SHARED YARD'); while (!p.app.describe().includes(who)) p.press('A'); };
  go(a, 'VILLE');
  const before = a.app.pet.happy;
  const greet = () => { a.press('B'); pick(a.app, 'SAY HELLO'); };
  greet();
  expect(a.app.pet.happy).toBeGreaterThan(before);
  a.wait(3500);
  const after = a.app.pet.happy;
  greet();
  a.wait(500);
  expect(a.app.pet.happy).toBeLessThanOrEqual(after);
  // Nobody to greet while the relative is on holiday.
  b.app.startHoliday();
  await settle();
  await a.family.sync();
  a.wait(4000);
  a.press('B');
  expect(a.app.describe()).toBe('ON HOLIDAY');
  // The relative has gone altogether.
  await b.family.leave();
  await a.family.sync();
  a.wait(2000);
  expect(a.app.describe()).toContain("YARD: ÄITI.");
  // And then the family itself.
  await a.family.leave();
  a.wait(500);
  expect(a.app.describe()).toContain('LUNA');
});

it('draws the yard at every time of year, whatever stands there', async () => {
  const [a] = await twoPhones();
  const week = weekOf(clock);
  const seen = new Set<string>();
  for (const [month, hour] of [[0, 23], [3, 12], [5, 12], [9, 21], [11, 15]] as const) {
    clock = new Date(2026, month, 6, hour).getTime();
    a.app.setPet({ ...a.app.pet, lastTick: clock, hunger: 90, sleep: 'awake' });
    a.app.update({ weekends: { told: week, won: [week - 1, week] }, wonWeeks: [week], yard: { owned: [...YARD_ITEMS], placed: YARD_ITEMS.slice(month, month + 3), day: 0 } });
    a.app.home();
    choose(a.app, 'more', 'FAMILY', 'SHARED YARD');
    for (let i = 0; i < 3; i++) { a.wait(1000); const s = new Screen(); a.app.draw(s); seen.add(s.pixels.join('')); a.press('A'); }
  }
  expect(seen.size).toBe(15);
  for (const item of YARD_ITEMS) for (const time of [0, 777, 1555]) {
    const s = new Screen();
    drawYardItem(s, item, 48, 74, time, clock);
    const ink = [...s.pixels].flatMap((on, i) => (on ? [i % 96] : []));
    expect(ink.length, item).toBeGreaterThan(20);
    expect(Math.min(...ink), item).toBeGreaterThanOrEqual(34);
    expect(Math.max(...ink), item).toBeLessThanOrEqual(62);
  }
});

it('sells some things only in season', async () => {
  const [a] = await twoPhones();
  choose(a.app, 'more', 'FAMILY', 'SHARED YARD');
  while (!a.app.describe().includes('FURNISH')) a.press('A');
  a.press('B' + 'A'.repeat(11));
  expect(a.app.describe()).toContain('SOLD AT CHRISTMAS');
  a.press('B');
  expect(a.app.describe()).toBe('NOT SOLD RIGHT NOW');
  a.wait(1700);
  a.app.update({ coins: 3 });
  a.press('AA' + 'B');
  expect(a.app.describe()).toBe('WIN MORE COINS');
  expect(a.app.save.yard.owned).toEqual([]);
});

it('puts nothing about the yard on the card of a player without one, and lets odd cards through', () => {
  const { app } = phone('LUNA');
  expect(cardOf(app.save)).not.toHaveProperty('yard');
  const card = { name: 'X', stage: 'teen', teenForm: 'wild', form: null };
  expect([isCard({ ...card, yard: ['rocket'] }), isCard({ ...card, yard: 'well' }), isCard({ ...card, yard: Array(6).fill('well') })]).toEqual([true, false, false]);
  const weekend: Weekend = { goal: null, parts: [], won: [] };
  expect(isView({ code: 'X', me: 'aaaaaaaa', week: 1, members: [{ id: 'aaaaaaaa', nick: 'A', card: { ...card, yard: ['rocket'] } }], scores: [], inbox: [], weekend })).toBe(true);
  expect(t().yard.names.gnome).toBe('GNOME');
});
