import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deliver } from '../server/notify';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { newSave, type Save } from '../src/app/save';
import { packArt } from '../src/art';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import { eggGoal } from '../src/family/egg-hunt';
import { cropSize, drawGarden } from '../src/family/garden';
import { EGGS_A_DAY, gardenAt, huntYear, STORY_PAGES, yardDay } from '../src/family/protocol';
import { bookStory, drawBook, type StoryBook } from '../src/family/story-book';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';
import { choose, pick } from './menu';

const DAY = 86_400_000;
const at = (month: number, day: number) => Date.UTC(2027, month - 1, day, 10);
const PALM_SUNDAY = at(3, 21);
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = at(2, 10); });
afterEach(() => setLanguage('fi'));

function phone(name: string, pet: Partial<Pet> = {}) {
  const save = { ...newSave(clock, 'en'), introduced: true, surprise: { day: 1e6, feted: 99 }, cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 }, year: { of: 2027, whole: true, first: 1, games: 0, visits: 0, told: 2030, last: null }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher', 'scarf'] as Save['outfits'] };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...pet };
  const shared: unknown[] = [];
  const app = new App({ openShare: (what) => shared.push(what), save, now: () => clock, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const files = new Map<string, string>();
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const net = { up: true };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  /** A new day: time stands still for the pet. */
  const wake = () => app.setPet({ ...app.pet, lastTick: clock });
  return { app, family, net, wait, press, wake, shared };
}
type Phone = ReturnType<typeof phone>;
const settle = () => new Promise((done) => setTimeout(done, 60));
async function twoPhones(pet: Partial<Pet> = {}) {
  const [a, b] = [phone('LUNA', pet), phone('PULLA')];
  expect(await a.family.join('Äiti', null)).toBeNull();
  expect(await b.family.join('Ville', a.family.code)).toBeNull();
  await a.family.sync();
  return [a, b] as const;
}
const ask = async (p: Phone, path: string, body: object) => {
  const reply = await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body), headers: { Authorization: `Bearer ${p.app.save.family!.token}` } }), env, clock);
  return { status: reply.status, body: await reply.json() as { water: { member: string; count: number; day: number }[]; eggs: { member: string; count: number }[] } };
};
const yard = (p: Phone, ...rows: string[]) => { p.app.home(); choose(p.app, 'more', 'FAMILY', 'SHARED YARD'); p.press('B'); for (const row of rows) pick(p.app, row); };
const setTo = (time: number, ...phones: Phone[]) => { clock = time; phones.forEach((p) => p.wake()); };

describe('the circus', () => {
  it("shows everyone's trick, the player's own last, and is a joy once a day", async () => {
    const [a, b] = await twoPhones({ tricks: { bow: 3, flip: 3, spin: 1 } });
    b.app.setPet({ ...b.app.pet, tricks: { juggle: 3 } });
    await b.family.sync();
    await a.family.sync();
    expect(a.family.relatives[0]!.card.act).toBe('juggle');
    yard(a, 'CIRCUS', 'MY OWN ACT');
    expect(a.app.describe()).toContain('BACKFLIP *');
    pick(a.app, 'BOW');
    expect(a.app.save.act).toBe('bow');
    pick(a.app, 'START THE SHOW');
    expect(a.app.describe()).toBe('CIRCUS: WELCOME TO THE SHOW!. A SKIP B CLAP C LEAVE');
    a.press('BB');
    a.wait(2500);
    expect(a.app.describe()).toMatch(/^VILLE: JUGGL/);
    a.wait(4000);
    expect(a.app.describe()).toMatch(/^ÄITI: BOW/);
    const { coins, pet } = a.app.save;
    a.wait(4000);
    expect(a.app.describe()).toBe('CIRCUS: THANK YOU, THANK YOU!. B CLAP  C LEAVE');
    expect(a.app.save.coins).toBe(coins + 5);
    expect(a.app.pet.happy).toBeGreaterThan(pet.happy);
    a.press('C');
    pick(a.app, 'START THE SHOW');
    for (let i = 0; i < 3; i++) { a.wait(400); a.press('A'); }
    a.wait(100);
    expect(a.app.describe()).toContain('THANK YOU');
    expect(a.app.save.coins).toBe(coins + 5);
  });

  it('lets a pet that knows no tricks have a go, and leaves eggs and travellers out', async () => {
    const [a, b] = await twoPhones();
    expect(a.family.relatives[0]!.card.act).toBeUndefined();
    b.app.update({ holiday: clock });
    await b.family.sync();
    await a.family.sync();
    yard(a, 'CIRCUS', 'MY OWN ACT');
    expect(a.app.describe()).toMatch(/CIRCUS menu|TRICK/);
    a.press('B');
    a.app.home();
    yard(a, 'CIRCUS', 'START THE SHOW');
    a.wait(2500);
    expect(a.app.describe()).toContain('ÄITI: GIVES IT A TRY...');
  });

  it('ignores tricks from a newer version', async () => {
    const [a, b] = await twoPhones();
    b.app.setPet({ ...b.app.pet, tricks: { spin: 3 } });
    await b.family.sync();
    await a.family.sync();
    a.family.relatives[0]!.card.act = 'teleport';
    yard(a, 'CIRCUS', 'START THE SHOW');
    a.wait(2500);
    expect(a.app.describe()).toContain('VILLE: GIVES IT A TRY...');
  });
});

describe('the egg hunt', () => {
  it('knows when it is Easter', () => {
    expect([at(3, 20), PALM_SUNDAY, at(3, 28), at(3, 29), at(3, 30)].map((ms) => huntYear(yardDay(ms)))).toEqual([null, 2027, 2027, 2027, null]);
  });

  const hunt = (p: Phone, eggs: number) => {
    for (let i = 0; i < eggs; i++) {
      p.wait(2000);
      const spot = p.app.describe().at(-1)!;
      expect('ABC').toContain(spot);
      p.press(spot);
      p.wait(1500);
    }
  };

  it('hides five eggs a day and counts them together', async () => {
    const [a, b] = await twoPhones();
    yard(a);
    expect(a.app.describe()).not.toContain('EGG HUNT');
    setTo(PALM_SUNDAY, a, b);
    a.app.home();
    a.wait(3000);
    expect(a.app.save.spring.eggs).toBe(2027);
    expect(a.app.describe()).toContain('EGGS IN THE YARD!');
    a.wait(5000);
    yard(a, 'EGG HUNT');
    a.wait(2000);
    expect(a.app.describe()).toMatch(/^EGG HUNT 0\/5\. WHERE IS THE EGG\? [ABC]$/);
    const wrong = 'ABC'['ABC'.indexOf(a.app.describe().at(-1)!) ? 0 : 1]!;
    a.press(wrong);
    expect(a.app.describe()).toContain('JUST A CHICK');
    a.wait(1000);
    expect(a.app.save.hunt.found).toBe(0);
    hunt(a, 2);
    a.app.home(); // what has been found stays found
    yard(a, 'EGG HUNT');
    expect(a.app.describe()).toContain('2/5');
    hunt(a, 3);
    await settle();
    expect(a.app.describe()).toBe('EGG HUNT 5/5. MORE TOMORROW! TOGETHER 5/20');
    a.wait(800);
    a.press('A');
    expect(a.app.describe()).toContain('EGG HUNT');
    expect((await ask(b, '/yard', {})).body.eggs).toEqual([{ member: a.app.save.family!.id, count: 5 }]);
  });

  it('gives everyone a golden egg once enough have been found, also those found offline the day before', async () => {
    const [a, b] = await twoPhones();
    for (let day = 0; day < 2; day++) {
      setTo(PALM_SUNDAY + day * DAY, a, b);
      for (const p of [a, b]) { p.net.up = !(p === b && day === 0); yard(p, 'EGG HUNT'); hunt(p, EGGS_A_DAY); await settle(); }
    }
    expect((await ask(a, '/yard', {})).body.eggs.map(({ count }) => count)).toEqual([10, 10]);
    const { coins } = b.app.save;
    b.wait(1000);
    expect(b.app.describe()).toContain('TOGETHER 20/20 GOLDEN EGG! COINS +30');
    expect(b.app.save).toMatchObject({ coins: coins + 30, spring: { golden: 2027 } });
    b.app.home();
    yard(b, 'EGG HUNT');
    await settle();
    b.wait(2000);
    expect(b.app.save.coins).toBe(coins + 30);
  });

  it('believes no nonsense', async () => {
    const [a] = await twoPhones();
    setTo(PALM_SUNDAY, a);
    const today = yardDay(clock);
    for (const eggs of [{ day: today, found: 6 }, { day: today, found: 0 }, { day: 'x', found: 1 }, 5, null]) expect((await ask(a, '/yard', { eggs })).status).toBe(400);
    expect((await ask(a, '/yard', { water: 7 })).status).toBe(400);
    expect((await ask(a, '/yard', { eggs: { day: today + 1, found: 5 } })).body.eggs).toEqual([]);
    expect((await ask(a, '/yard', { eggs: { day: today - 1, found: 5 } })).body.eggs).toEqual([]);
    for (const found of [2, 2, 1, 4]) await ask(a, '/yard', { eggs: { day: today, found } });
    expect((await ask(a, '/yard', {})).body.eggs[0]!.count).toBe(4);
    expect(eggGoal(1)).toBe(10);
  });
});

describe('the garden', () => {
  it('has its seasons', () => {
    expect([[3, 31], [4, 1], [6, 30], [7, 1], [9, 30], [10, 1]].map(([m, d]) => gardenAt(at(m!, d!)).phase)).toEqual(['rest', 'grow', 'grow', 'ripe', 'ripe', 'rest']);
    expect([0, 13, 14, 39, 40, 99].map((n) => cropSize(n, 40))).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('is watered by everyone once a day', async () => {
    const [a, b] = await twoPhones();
    yard(a, 'OUR GARDEN');
    expect(a.app.describe()).toContain('THE GARDEN IS RESTING SOWING ON 1 APRIL');
    a.press('BA');
    a.press('C');
    expect((await ask(a, '/yard', { water: true })).body.water).toEqual([]);
    setTo(at(4, 3), a, b);
    yard(a, 'OUR GARDEN');
    await settle();
    expect(a.app.describe()).toBe('OUR GARDEN: WATER IT, PLEASE! 0/40. A WHO B WATER C BACK');
    a.press('BB');
    await settle();
    a.wait(2000);
    expect(a.app.describe()).toBe('OUR GARDEN: WATERED TODAY 1/40. A WHO B WATER C BACK');
    a.press('B');
    a.wait(3000);
    await ask(a, '/yard', { water: true });
    await ask(b, '/yard', { water: true });
    a.app.home();
    yard(a, 'OUR GARDEN');
    await settle();
    a.press('A');
    expect(a.app.describe()).toMatch(/ÄITI 1/);
    expect(a.app.describe()).toMatch(/VILLE 1/);
    setTo(clock + DAY, a);
    expect((await ask(a, '/yard', { water: true })).body.water.find(({ member }) => member === a.app.save.family!.id)!.count).toBe(2);
  });

  it('says so when the server is out of reach', async () => {
    const [a] = await twoPhones();
    setTo(at(5, 3), a);
    a.net.up = false;
    yard(a, 'OUR GARDEN');
    await settle();
    expect(a.app.describe()).toContain('OUR GARDEN: NO CONNECTION');
    a.press('B');
    expect(a.app.save.pet.happy).toBeLessThan(60);
  });

  it('is harvested once by everyone', async () => {
    const [a, b] = await twoPhones();
    for (let day = 0; day < 20; day++) { clock = at(4, 1) + day * DAY; for (const p of [a, b]) await ask(p, '/yard', { water: true }); }
    setTo(at(7, 2), a, b);
    a.wait(3000);
    expect(a.app.save.spring.ripe).toBe(2027);
    for (const p of [a, b]) {
      yard(p, 'OUR GARDEN');
      await settle();
      expect(p.app.describe()).toContain('A HUGE CROP IS RIPE! 40/40. A WHO B HARVEST C BACK');
      const { coins } = p.app.save;
      p.press('B');
      expect(p.app.save.coins).toBe(coins + 50);
      p.wait(2000);
      p.press('B');
      expect(p.app.save.coins).toBe(coins + 50);
    }
  });

  it('forgets who leaves, and last year', async () => {
    const [a, b] = await twoPhones();
    setTo(at(5, 1), a, b);
    for (const p of [a, b]) await ask(p, '/yard', { water: true });
    await b.family.leave();
    expect((await ask(a, '/yard', {})).body.water).toHaveLength(1);
    await deliver(env, Date.UTC(2028, 0, 2, 10));
    clock = at(5, 2);
    expect((await ask(a, '/yard', {})).body.water).toEqual([]);
  });

  it('draws at every size', () => {
    for (let part = 0; part <= 1; part += 0.05) { const s = new Screen(); drawGarden(s, part, 500); expect(s.pixels.some(Boolean)).toBe(true); }
  });
});

it('makes a picture book of a finished story', async () => {
  const [a, b] = await twoPhones();
  const art = packArt(Array.from({ length: 1024 }, (_, i) => i % 5 === 0));
  for (let i = 0; i < STORY_PAGES; i++) await ask(i % 2 ? b : a, '/story', { page: { id: `page-${i}xxxxx`, story: 1, text: `PAGE NUMBER ${i}`, art: i === 2 ? art : null } });
  choose(a.app, 'more', 'FAMILY', 'STORY');
  await settle();
  a.app.update({ storySeen: 0 });
  a.app.home();
  choose(a.app, 'more', 'FAMILY', 'STORY');
  await settle();
  for (let i = 0; i < 12 && !a.app.describe().includes('THE END'); i++) a.press('A');
  a.press('B');
  pick(a.app, 'SAVE AS A BOOK');
  const book = a.shared[0] as StoryBook;
  expect(book).toMatchObject({ story: 1, writers: ['ÄITI', 'VILLE'] });
  expect(book.pages).toHaveLength(STORY_PAGES);
  expect(drawBook(book)).toHaveLength(STORY_PAGES + 1);
  expect(bookStory(book)).toContain('Story 1');
  a.press('C');
  expect(a.app.describe()).toContain('THE END');
});
