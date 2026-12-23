import { expect, it } from 'vitest';
import { App } from '../src/app/app';
import { fromCode, loadSave, newSave, parseSave, toCode, type Save } from '../src/app/save';
import { drawShareCard, shareText } from '../src/app/share-card';
import { GLYPHS } from '../src/display/font';
import { Screen } from '../src/display/screen';
import { GAMES } from '../src/games';
import type { Button } from '../src/games/types';
import type { Pet } from '../src/sim/pet';

const MIN = 60_000;

function setup(changes: Partial<Pet> = {}) {
  const clock = { now: 0 };
  const save = newSave(0);
  save.pet = { ...save.pet, stage: 'teen', ageMinutes: 3 * 1440, pace: 1, ...changes };
  let stored: Save = save;
  const app = new App({ save, now: () => clock.now, persist: (s) => { stored = s; }, beep: () => {}, hourOf: () => 12 });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 16) { app.tick(16); app.draw(new Screen()); } };
  return { app, clock, press, wait, stored: () => stored };
}

it('feeds a meal through the menu and saves it', () => {
  const { app, press, wait, stored } = setup({ hunger: 20 });
  press('ABB');
  expect(app.pet.hunger).toBe(55);
  expect(stored().pet.hunger).toBe(55);
  wait(2500);
  expect(app.describe()).toContain('Selected: feed');
});

it('sums up a long absence, but not a short one', () => {
  const { app, clock, press, wait } = setup({ hunger: 40, poopIn: 60 });
  clock.now = 20 * MIN;
  wait(16);
  expect(app.describe()).toContain('Your teen');
  clock.now = 380 * MIN;
  wait(16);
  expect(app.describe()).toMatch(/away, 6H 0M: .*IS HUNGRY.*MADE \d POOP/);
  press('A');
  expect(app.describe()).toContain('Your teen');
});

it('shows growth first and the absence after', () => {
  const { app, clock, wait } = setup({ stage: 'baby', ageMinutes: 1 });
  clock.now = 180 * MIN;
  wait(16);
  expect(app.describe()).toBe('It grew up!');
  wait(4000);
  expect(app.describe()).toContain('While you were away');
});

it('remembers forms and past pets in the album', () => {
  const { app, clock, press, wait } = setup({ stage: 'teen', ageMinutes: 4 * 1440 - 1, careMinutes: 1e6, careTotal: 9e7, discipline: 80 });
  clock.now = MIN;
  wait(16);
  expect(app.save.forms).toEqual(['good']);
  clock.now = 7 * 1440 * MIN;
  wait(16);
  expect(app.save.past).toMatchObject([{ generation: 1, stage: 'adult', form: 'good' }]);
  press('B');
  press('AAAAAAAABB');
  expect(app.describe()).toContain('ALBUM 1/9: ???');
  press('AAA');
  expect(app.describe()).toBe('ALBUM 4/9: HOPPER, CARE AND MANNERS');
  press('AAAAAA');
  expect(app.describe()).toContain('PAST PET NO.1: HOPPER');
  wait(16);
  press('A');
  expect(app.describe()).toContain('ALBUM 1/9');
});

it('changes sound and shell from the menu', () => {
  const { app, press, stored } = setup();
  press('AAAAAAAABAAB');
  expect(app.describe()).toBe('MORE menu: SOUND OFF');
  press('AB');
  expect(stored()).toMatchObject({ muted: true, shell: 'blue' });
});

it('round-trips a backup code and rejects broken ones', () => {
  const save: Save = { ...newSave(5), forms: ['round'], shell: 'mint' };
  const code = toCode(save);
  expect(fromCode(` ${code.slice(0, 40)}\n${code.slice(40)} `)).toEqual(save);
  for (const bad of ['', 'hello', 'PET1-', 'PET1-%%%', code.slice(0, -30)]) expect(fromCode(bad)).toBeNull();
});

it('still loads saves from the first version', () => {
  const { shell: _s, forms: _f, past: _p, pet, ...rest } = newSave(5);
  const { snacks: _n, wins: _w, discipline: _d, tantrum: _t, teenForm: _tf, pace: _pa, ...oldPet } = pet;
  expect(parseSave(JSON.stringify({ ...rest, pet: { ...oldPet, hunger: 33 } }))?.pet).toMatchObject({ hunger: 33, wins: 0, pace: 1 });
});

it('gives pets from before manners a fair start', () => {
  const { discipline: _d, tantrum: _t, teenForm: _tf, ...old } = newSave(5).pet;
  const load = (stage: string) => parseSave(JSON.stringify({ ...newSave(5), pet: { ...old, stage } }))!.pet;
  expect(load('baby')).toMatchObject({ discipline: 0, tantrum: 0, teenForm: null });
  expect(load('teen').discipline).toBe(50);
});

it('only hints at when the pet grows next', () => {
  const about = (changes: Partial<Pet>) => {
    const { app, press } = setup(changes);
    press('AAAAAAABA');
    return app.describe();
  };
  const child = (minutesLeft: number) => about({ stage: 'child', ageMinutes: 2 * 1440 - minutesLeft });
  expect(child(30 * 60)).toBe('Stage child, age 0 DAYS, grows: NOT SOON.');
  expect(child(20 * 60)).toBe('Stage child, age 1 DAY, grows: IN A WHILE.');
  expect(child(3 * 60)).toContain('grows: SOON');
  expect(child(20)).toContain('grows: ANY MOMENT');
  expect(about({ stage: 'adult', form: 'ok', ageMinutes: 5 * 1440 })).toContain('FULLY GROWN');
});

it('describes the pet for sharing', () => {
  const text = (changes: Partial<Pet>) => {
    const { app } = setup(changes);
    drawShareCard(new Screen(), app.save);
    return shareText(app.save);
  };
  expect(text({ stage: 'egg', ageMinutes: 0 })).toContain('is about to hatch');
  expect(text({ stage: 'baby', ageMinutes: 60 })).toContain('My pixel pet hatched today!');
  expect(text({ stage: 'child', ageMinutes: 1500 })).toContain('My pixel pet is 1 day old!');
  expect(text({ stage: 'adult', teenForm: 'wild', form: 'round', ageMinutes: 9000 })).toContain('My pixel pet Dumpling is 6 days old!');
});

it('scolds from the menu, fairly or not', () => {
  const { app, press } = setup({ tantrum: 60 });
  expect(app.describe()).toContain('throwing a tantrum');
  press('AAAAAAB');
  expect(app.describe()).toBe('LESSON LEARNED');
  press('A');
  press('B');
  expect(app.describe()).toBe('WHAT DID I DO?');
  expect(app.pet.discipline).toBe(20);
});

it('says so when a snack spoils the pet', () => {
  const { app, press } = setup({ tantrum: 60 });
  press('ABAB');
  expect(app.describe()).toBe('SPOILED IT!');
});

it('explains a refusal', () => {
  const { app, press } = setup({ hunger: 100 });
  press('ABB');
  expect(app.describe()).toBe('NOT HUNGRY');
});

it.each(GAMES.map((g, i) => [g.title, i] as const))('plays %s from menu to result and back', (title, index) => {
  const { app, press, wait } = setup({ happy: 20, energy: 50, hunger: 50 });
  press('AAB' + 'A'.repeat(index) + 'B');
  expect(app.describe()).toContain(title);
  press('B');
  expect(app.pet.energy).toBe(40);
  for (let i = 0; i < 200 && app.scene.busy; i++) wait(1000);
  expect(app.describe()).toMatch(/You (win|lose)/);
  expect(app.pet.happy).toBeGreaterThan(20);
  wait(600);
  press('B');
  expect(app.describe()).toContain('Selected: play');
});

it('keeps locked games locked', () => {
  const { app, press } = setup({ stage: 'baby', ageMinutes: 1 });
  press('AABAB');
  expect(app.describe()).toBe('WHEN OLDER');
});

it('hatches on screen', () => {
  const { app, clock, wait } = setup({ stage: 'egg', ageMinutes: 0 });
  clock.now = 6 * MIN;
  wait(16);
  expect(app.describe()).toBe('It hatched!');
});

it('keeps scores and mute when a new egg follows a death', () => {
  const { app, clock, press, wait } = setup();
  app.update({ highScores: { jump: 12 }, muted: true });
  clock.now = 6 * 1440 * MIN;
  wait(16);
  expect(app.pet.stage).toBe('dead');
  press('B');
  expect(app.pet.stage).toBe('egg');
  expect(app.save).toMatchObject({ generation: 2, highScores: { jump: 12 }, muted: true });
});

it('survives damaged saves and keeps a copy', () => {
  const good = newSave(5);
  expect(parseSave(JSON.stringify(good))).toEqual(good);
  const bad = ['{', 'null', '{"version":1}', JSON.stringify({ ...good, pet: { ...good.pet, hunger: null } })];
  for (const text of bad) expect(parseSave(text)).toBeNull();
  const store = new Map([['k', '{']]);
  const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  expect(loadSave(fake, 'k', 0).pet.stage).toBe('egg');
  expect(store.get('k-damaged')).toBe('{');
});

it('has well-formed glyphs for every help text', () => {
  for (const glyph of Object.values(GLYPHS)) expect(glyph).toMatch(/^[0-7]{5}$/);
  for (const game of GAMES) for (const c of (game.title + game.help.join('')).replaceAll(' ', '')) expect(GLYPHS[c], c).toBeDefined();
});
