import { afterEach, expect, it } from 'vitest';
import { ANTIC_MS, pickAntic } from '../src/app/antics';
import { App } from '../src/app/app';
import { drawHobby } from '../src/app/hobbies';
import { newSave, nextGeneration, parseSave } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { cardOf } from '../src/family/client';
import { GAMES } from '../src/games';
import type { Button } from '../src/games/types';
import { HOBBIES, nextSkill, practise } from '../src/hobby';
import { setLanguage } from '../src/i18n';
import type { Pet } from '../src/sim/pet';

const NOON = new Date(2026, 5, 3, 12).getTime();
afterEach(() => setLanguage('fi'));
function play(pet: Partial<Pet> = {}) {
  const save = newSave(NOON, 'en');
  save.pet = { ...save.pet, name: 'LUNA', stage: 'child', ageMinutes: 300, pace: 1, happy: 50, hunger: 90, energy: 90, ...pet };
  save.surprise = { day: 1e6, feted: 0 };
  save.outfits = ['bow'];
  const app = new App({ save, now: () => NOON, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  return { app, press, wait };
}

it('takes up what the player does most with it, and gets better', () => {
  const { app, press, wait } = play();
  for (let i = 0; i < 5; i++) app.recordScore('jump', 1);
  for (let i = 0; i < 6; i++) app.recordScore('memory', 1);
  wait(100);
  expect(app.describe()).toBe('A NEW HOBBY! MUSIC: BEGINNER');
  expect(app.pet).toMatchObject({ hobby: 'music', skill: 1, happy: 75 });
  wait(1200);
  press('B');
  expect(app.describe()).toContain('Your child LUNA');
  expect(cardOf(app.save).hobby).toBe('music');
  // A hobby is for life, whatever else there is to do.
  for (let i = 0; i < 60; i++) app.recordScore('jump', 1);
  wait(100);
  expect(app.describe()).toContain('Your child LUNA');
  for (let i = 0; i < 39; i++) app.recordScore('memory', 1);
  wait(100);
  expect(app.describe()).toBe('GETTING BETTER! MUSIC: SKILLED');
  wait(1200);
  press('B');
  wait(100);
  expect(app.describe()).toBe('GETTING BETTER! MUSIC: MASTER');
  wait(1200);
  press('B');
  wait(100);
  expect(app.describe()).toContain('Your child LUNA');
  press('AAAAAAAB' + 'A');
  expect(app.describe()).toContain('HOBBY: MUSIC, MASTER.');
  expect(parseSave(JSON.stringify(app.save))).toEqual(app.save);
  expect(nextGeneration(app.save, NOON).pet).toMatchObject({ hobby: null, skill: 0, practice: {} });
});

it('learns something from every game, but nothing as an egg or a baby', () => {
  const { app } = play();
  for (const { id } of GAMES) expect(Object.keys(practise(app.pet, `play:${id}`).practice), id).toHaveLength(1);
  // Nothing that only adults do shows in it.
  for (const id of ['play:darts', 'win:jump', 'meal']) expect(practise(app.pet, id)).toBe(app.pet);
  expect(practise({ ...app.pet, stage: 'egg' }, 'play:jump').practice).toEqual({});
  expect(nextSkill({ ...app.pet, stage: 'baby', practice: { music: 50 } })).toBeNull();
});

it('forgives damaged saves', () => {
  const { app } = play();
  for (const [broken, fixed] of [
    [{ practice: null, hobby: 7, skill: 2 }, { practice: {}, hobby: null, skill: 0 }],
    [{ practice: { music: 'x', football: 3, chess: 5 }, hobby: 'football', skill: 99 }, { practice: { football: 3 }, hobby: 'football', skill: 3 }],
  ] as const) expect(parseSave(JSON.stringify({ ...app.save, pet: { ...app.pet, ...broken } }))!.pet).toMatchObject(fixed);
});

it('shows every hobby at every level', () => {
  const { app } = play();
  for (const hobby of HOBBIES) {
    const pictures = new Set([1, 2, 3].map((skill) => {
      let all = '';
      for (let time = 0; time < ANTIC_MS; time += 100) { const s = new Screen(); drawHobby(s, app.pet, hobby, skill, 40, 79, time); all += s.pixels.join(''); }
      return all;
    }));
    expect(pictures.size, hobby).toBe(3);
  }
  expect([0, 1, 2, 3].map((round) => pickAntic({ ...app.pet, happy: 80, hobby: 'music', skill: 1 }, round))).toContain('hobby');
  expect(pickAntic({ ...app.pet, hunger: 5, hobby: 'music' }, 1)).toBe('hungry');
});
