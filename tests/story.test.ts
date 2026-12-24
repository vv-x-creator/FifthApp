import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deliver } from '../server/notify';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { pickAntic } from '../src/app/antics';
import { newSave, parseSave, type Save } from '../src/app/save';
import { packArt } from '../src/art';
import { Screen } from '../src/display/screen';
import { drawTrick, TRICK_MS } from '../src/display/tricks';
import { FamilyClient } from '../src/family/client';
import { KEEP_STORIES, STORY_PAGES, TRICKS } from '../src/family/protocol';
import type { Purpose, Sender } from '../src/family/wall-window';
import type { Button } from '../src/games/types';
import { setLanguage, t } from '../src/i18n';
import { FORMS, type Pet } from '../src/sim/pet';
import { SIGNS, tidyTricks } from '../src/tricks';
import { choose, pick } from './menu';

const NOON = new Date(2026, 5, 10, 12).getTime();
const DAY = 86_400_000;
const ART = packArt(Array.from({ length: 1024 }, (_, i) => i % 33 === 0));
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

function phone(name: string, pet: Partial<Pet> = {}) {
  const save = { ...newSave(clock, 'en'), introduced: true, surprise: { day: 1e6, feted: 99 }, cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher', 'scarf'] as Save['outfits'] };
  save.pet = { ...save.pet, name, stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 50, hunger: 90, energy: 90, ...pet };
  save.daily = { day: Math.floor(NOON / DAY), tasks: [], done: [] };
  const windows: { write: Sender | null; draw: Sender | null; why: (Purpose | undefined)[] } = { write: null, draw: null, why: [] };
  const app = new App({ openWrite: (send, why) => { windows.write = send; windows.why.push(why); }, openDraw: (why, send) => { windows.draw = send; windows.why.push(why); }, save, now: () => clock, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const files = new Map<string, string>();
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const net = { up: true };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const wait = (ms: number) => { for (let at = 0; at < ms; at += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, windows, net, wait, press };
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
  return { status: reply.status, body: await reply.json() as { now: number; late?: boolean; pages: { text: string; from: string; story: number }[]; story?: number } };
};
let ids = 0;
const page = (text: string, story = 1, art: string | null = null) => ({ page: { id: `page-${String(++ids).padStart(6, '0')}`, story, text, art } });

describe('tricks', () => {
  const teach = (p: Phone, name: string, sign: string) => { choose(p.app, 'more', 'MY PET', 'TRICKS', name); p.wait(100); p.press(sign); };

  it('are learned in three lessons, with less and less help', () => {
    const p = phone('LUNA');
    teach(p, 'BACKFLIP', '');
    expect(p.app.describe()).toBe('BACKFLIP. GIVE THIS SIGN A B A B B. 0/5. LESSON 1/3  C BACK');
    p.press('ABB'); // a mistake
    expect(p.app.describe()).toContain('HMM? TRY AGAIN A B A B B. 0/5');
    p.press('ABABB');
    expect(p.app.pet).toMatchObject({ tricks: { flip: 1 }, energy: 80 });
    p.press('C'); // too early to leave
    p.wait(TRICK_MS + 100);
    expect(p.app.describe()).toBe('BACKFLIP. GOOD START!');
    p.press('C');
    expect(p.app.describe()).toBe('TRICKS menu: BACKFLIP 1/3');
    p.press('B');
    expect(p.app.describe()).toContain('A B A B B');
    p.wait(3000);
    expect(p.app.describe()).toContain('REMEMBER THE SIGN? 0/5');
    p.press(SIGNS.flip);
    p.wait(TRICK_MS + 100);
    expect(p.app.describe()).toContain('ALMOST THERE!');
    p.press('BB');
    expect(p.app.describe()).toBe('BACKFLIP. REMEMBER THE SIGN? 0/5. LESSON 3/3  C BACK');
    p.press(SIGNS.flip);
    p.wait(TRICK_MS + 100);
    expect(p.app.describe()).toBe('BACKFLIP. IT KNOWS THE TRICK!');
    p.press('B');
    expect(p.app.describe()).toBe('TRICKS menu: BACKFLIP KNOWS');
    // No more today, but what it knows can be shown for free.
    pick(p.app, 'BOW');
    expect(p.app.describe()).toBe('MORE TOMORROW');
    p.press('A');
    const { energy } = p.app.pet;
    pick(p.app, 'BACKFLIP');
    p.wait(TRICK_MS + 100);
    p.press('B');
    expect(p.app.pet).toMatchObject({ energy, tricks: { flip: 3 } });
    clock += DAY;
    p.app.setPet({ ...p.app.pet, energy: 90, hunger: 90, lastTick: clock });
    pick(p.app, 'BOW');
    expect(p.app.describe()).toContain('LESSON 1/3');
    expect(parseSave(JSON.stringify(p.app.save))).toEqual(p.app.save);
  });

  it.each([[{ stage: 'egg' }, 'STILL AN EGG'], [{ stage: 'baby', ageMinutes: 1 }, 'TOO YOUNG'], [{ energy: 5 }, 'TOO TIRED'], [{ sick: true }, 'TOO SICK'], [{ sleep: 'nap', energy: 20 }, 'ASLEEP']] as [Partial<Pet>, string][])('wait until the pet is up to it: %j', (pet, why) => {
    const p = phone('LUNA', pet);
    if (pet.stage === 'egg') choose(p.app, 'more', 'MY PET', 'TRICKS');
    else teach(p, 'BOW', '');
    expect(p.app.describe()).toBe(why);
  });

  it('are shown at home', () => {
    const { app } = phone('LUNA', { happy: 90, tricks: { spin: 3, bow: 2 } });
    expect(Array.from({ length: 8 }, (_, i) => pickAntic(app.pet, i))).toContain('trick');
    expect(Array.from({ length: 8 }, (_, i) => pickAntic({ ...app.pet, tricks: { bow: 2 } }, i))).not.toContain('trick');
  });

  it('are shown on a visit, and seen on the other phone', async () => {
    const [a, b] = await twoPhones({ tricks: { juggle: 3, bow: 1 } });
    choose(a.app, 'more', 'FAMILY', 'VISIT', 'VILLE');
    a.wait(2000);
    await settle();
    await b.family.beat();
    b.wait(100);
    b.press('B');
    a.press('B');
    pick(a.app, 'SHOW A TRICK');
    expect(a.app.describe()).toBe('TRICKS menu: JUGGLING');
    a.press('B');
    expect(a.app.describe()).toBe('JUGGLING');
    await settle();
    await b.family.beat();
    b.wait(100);
    expect(b.app.describe()).toBe('ÄITI: LOOK AT ME!');
    b.wait(4000);
    // The host has nothing to show yet.
    b.press('B');
    pick(b.app, 'WITH ÄITI', 'SHOW A TRICK');
    expect(b.app.describe()).toBe('NO TRICKS YET');
  });

  it('survive a damaged save, and look like something at every moment', () => {
    expect(tidyTricks({ spin: 9, bow: -1, roll: 'x', fly: 3, flip: 2 })).toEqual({ spin: 3, flip: 2 });
    expect(tidyTricks(null)).toEqual({});
    expect(new Set(Object.values(SIGNS)).size).toBe(TRICKS.length);
    const { pet } = phone('LUNA').app;
    for (const trick of TRICKS) for (const form of FORMS) for (const skill of [1, 3]) for (let at = 0; at <= TRICK_MS; at += 250) {
      const s = new Screen();
      drawTrick(s, { ...pet, form, worn: ['santa'] }, trick, 48, 79, at, 1, skill);
      expect(s.pixels.reduce((n, on) => n + on, 0), `${trick} ${at}`).toBeGreaterThan(15);
      for (let x = 0; x < 96; x++) expect(s.pixels[79 * 96 + x], `${trick} ${form} ${at}`).toBe(0); // stays above the floor
    }
  });
});

describe('the story', () => {
  const open = async (p: Phone) => { p.app.home(); choose(p.app, 'more', 'FAMILY', 'STORY'); await settle(); p.wait(50); };

  it('grows by a sentence and a picture from each in turn', async () => {
    const [a, b] = await twoPhones();
    await open(a);
    expect(a.app.describe()).toBe(`STORY 1. ${t().story.openings[0]} A READ  C BACK`);
    a.press('A');
    expect(a.app.describe()).toBe('STORY 1. WHAT HAPPENED NEXT? 8 PAGES LEFT B GO ON  C BACK');
    a.press('B');
    expect(await a.windows.write!('THE MAP LED TO THE CELLAR.')).toBeNull();
    expect(a.app.describe()).toBe('A PICTURE? menu: DRAW A PICTURE');
    a.press('B');
    expect(a.windows.why).toEqual(['story', 'story']);
    a.net.up = false;
    expect(await a.windows.draw!(ART)).toBe('offline');
    a.net.up = true;
    expect(await a.windows.draw!(ART)).toBeNull();
    expect(a.app.describe()).toBe('IN THE STORY!');
    a.press('A');
    expect(a.app.describe()).toBe('STORY 1. ÄITI 1/1: THE MAP LED TO THE CELLAR. (A DRAWING) A NEXT B MORE C BACK');
    a.press('AB');
    expect(a.app.describe()).toBe("IT'S OTHERS' TURN");

    clock += 60_000;
    await b.family.beat();
    b.wait(50);
    expect(b.app.describe()).toContain('THE STORY GOES ON!');
    b.press('B');
    pick(b.app, 'STORY');
    await settle();
    b.wait(50);
    b.press('A');
    expect(b.app.describe()).toContain('ÄITI 1/1');
    expect(b.family.storyUnread).toBe(false);
    b.press('B');
    expect(b.app.describe()).toContain('A DRAWING, ÄITI. PRESS A BUTTON');
    b.wait(4000);
    b.press('BAB');
    await b.windows.write!('IT WAS DARK.');
    pick(b.app, 'NO PICTURE');
    await settle();
    expect(b.app.describe()).toBe('IN THE STORY!');
    b.press('A');
    expect(b.app.describe()).toContain('VILLE 2/2: IT WAS DARK. A NEXT B MORE C BACK');
    // One's own page can be taken back.
    b.press('B');
    pick(b.app, 'REMOVE', 'YES');
    await settle();
    expect(b.family.storyPages(1).map(({ text }) => text)).toEqual(['THE MAP LED TO THE CELLAR.']);
  });

  it('ends after eight pages, and the next one begins', async () => {
    const [a, b] = await twoPhones();
    for (let i = 1; i < STORY_PAGES; i++) expect((await ask(i % 2 ? a : b, '/story', page(`PART ${i}`))).body).toMatchObject({ now: 1 });
    clock += 1000;
    expect((await ask(b, '/story', page('THE LAST'))).body).toMatchObject({ now: 2 });
    expect((await ask(a, '/story', page('TOO LATE'))).body).toMatchObject({ now: 2, late: true });
    // Whoever wasn't there reads the end first.
    a.app.update({ storySeen: NOON });
    await open(a);
    expect(a.app.describe()).toContain('STORY 1. VILLE 8/8: THE LAST');
    a.press('A');
    expect(a.app.describe()).toBe('STORY 1. THE END ÄITI, VILLE A START B MORE C BACK');
    a.press('B');
    pick(a.app, 'THE NEW STORY');
    await settle();
    expect(a.app.describe()).toBe(`STORY 2. ${t().story.openings[1]} A READ  B OLD  C BACK`);
    a.press('B');
    pick(a.app, 'STORY 1');
    expect(a.app.describe()).toBe(`STORY 1. ${t().story.openings[0]} A READ  C BACK`);
    a.press('CCC');
    expect(a.app.describe()).toBe('FAMILY menu: STORY');
  });

  it('keeps to turns, makes sense of what it is sent, and stays in the family', async () => {
    const [a, b] = await twoPhones();
    const c = phone('OUTO');
    await c.family.join('Outo', null);
    const first = page('FIRST');
    await ask(a, '/story', first);
    expect((await ask(a, '/story', first)).body).toMatchObject({ pages: [{ text: 'FIRST' }] }); // sent again
    expect((await ask(a, '/story', first)).body.late).toBeUndefined();
    expect((await ask(a, '/story', page('AGAIN ME'))).body).toMatchObject({ late: true, pages: [{ text: 'FIRST' }] });
    for (const bad of [page(''), page('X'.repeat(61)), page('WWW.X.FI'), page('OK', 0), page('OK', 1, 'x'), { page: null }, { page: { ...page('OK').page, id: 3 } }]) expect((await ask(b, '/story', bad)).status, JSON.stringify(bad)).toBe(400);
    expect((await ask(b, '/story', page('WRONG STORY', 2))).body.late).toBe(true);
    await ask(c, '/story', { remove: first.page.id });
    expect((await ask(c, '/story', {})).body).toEqual({ now: 1, pages: [] });
    expect((await ask(c, '/here', { host: null })).body.story).toBe(0);
    expect((await ask(b, '/here', { host: null })).body.story).toBe(NOON);
    // A day without the others is long enough.
    clock += DAY;
    expect((await ask(a, '/story', page('ME AGAIN'))).body.pages).toHaveLength(2);
    // Whoever leaves takes their pages along.
    await ask(b, '/story', page('BY VILLE'));
    expect(await a.family.leave()).toBeNull();
    expect((await ask(b, '/story', {})).body.pages.map(({ text }) => text)).toEqual(['BY VILLE']);
  });

  it('keeps only the latest finished ones, also through the cleaning', async () => {
    const [a, b] = await twoPhones();
    for (let n = 1; n <= KEEP_STORIES + 2; n++) for (let i = 0; i < STORY_PAGES; i++) await ask(i % 2 ? a : b, '/story', page(`S${n}`, n));
    const at = Math.ceil(clock / 3_600_000) * 3_600_000;
    await deliver(env, at);
    const { now, pages } = (await ask(a, '/story', {})).body;
    expect(now).toBe(KEEP_STORIES + 3);
    expect([...new Set(pages.map(({ story }) => story))]).toEqual([3, 4, 5, 6, 7, 8]);
    await a.family.leave();
    await b.family.leave();
    expect((await env.DB.prepare('SELECT (SELECT COUNT(*) FROM pages) + (SELECT COUNT(*) FROM stories) AS n').bind().first<{ n: number }>())!.n).toBe(0);
  });
});
