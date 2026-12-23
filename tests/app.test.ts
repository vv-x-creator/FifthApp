import { expect, it } from 'vitest';
import { App } from '../src/app/app';
import { loadSave, newSave, parseSave, type Save } from '../src/app/save';
import { GLYPHS } from '../src/display/font';
import { Screen } from '../src/display/screen';
import { GAMES } from '../src/games';
import type { Button } from '../src/games/types';
import type { Pet } from '../src/sim/pet';

const MIN = 60_000;

function setup(changes: Partial<Pet> = {}) {
  const clock = { now: 0 };
  const save = newSave(0);
  save.pet = { ...save.pet, stage: 'teen', ageMinutes: 3 * 1440, ...changes };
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
