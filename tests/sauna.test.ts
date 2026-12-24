import { afterEach, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { COSY, SaunaScene, TOO_HOT } from '../src/app/sauna';
import { newSave, type Save } from '../src/app/save';
import { Screen } from '../src/display/screen';
import type { Button } from '../src/games/types';
import { MESSAGES, setLanguage } from '../src/i18n';
import { act, newEgg, type Pet } from '../src/sim/pet';
import { choose } from './menu';

const SUMMER = new Date(2026, 6, 1, 12).getTime();
const WINTER = new Date(2026, 1, 1, 12).getTime();
afterEach(() => setLanguage('fi'));

function play(changes: Partial<Save> = {}, pet: Partial<Pet> = {}, now = SUMMER) {
  const save: Save = {
    ...newSave(now, 'en'), adult: false, ...changes,
    pet: { ...newEgg(now, 5), name: 'LUNA', stage: 'adult', form: 'good', ageMinutes: 7000, pace: 1, energy: 80, happy: 40, hunger: 60, hygiene: 40, ...pet },
  };
  const app = new App({ save, now: () => now, persist: () => {}, beep: () => {}, bigMoments: () => true });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  return { app, press, wait, enter: () => choose(app, 'more', 'HOME', 'SAUNA') };
}
type Game = ReturnType<typeof play>;
/** Throws water whenever it gets too cool, as a careful player would. */
function bathe({ app, press, wait }: Game, ms: number) {
  for (let t = 0; t < ms; t += 250) {
    if (app.scene instanceof SaunaScene && app.scene.heat < COSY.from + 8) press('A');
    wait(250);
  }
}

it.each([[SUMMER, 'INTO THE LAKE!'], [WINTER, 'INTO THE ICY WATER!']])('is a joy when kept cosy, and ends in the water', (now, words) => {
  const game = play({}, {}, now);
  game.enter();
  expect(game.app.describe()).toBe('SAUNA: could be warmer. A THROW WATER  C OUT');
  expect(game.app.pet.energy).toBe(70);
  bathe(game, 20_000);
  expect(game.app.describe()).toContain('just right');
  game.press('C');
  expect(game.app.describe()).toBe(words);
  expect(game.app.pet).toMatchObject({ happy: 65, hygiene: 100, health: 100 });
  game.wait(4700);
  expect(game.app.describe()).toBe('WHAT A SAUNA!');
});

it('is over at once if there is too much steam, without doing harm', () => {
  const game = play();
  game.enter();
  for (let i = 0; i < 8 && game.app.scene instanceof SaunaScene; i++) { game.press('A'); game.wait(600); }
  expect(game.app.describe()).toBe('TOO MUCH STEAM!');
  game.wait(4300);
  expect(game.app.describe()).toContain('Your adult LUNA');
  expect(game.app.pet.health).toBe(100);
  expect(game.app.pet.happy).toBeGreaterThanOrEqual(40);
  expect(game.app.pet.happy).toBeLessThan(47);
});

it('gives nothing for just popping in, and ends by itself', () => {
  const game = play();
  game.enter();
  game.press('C');
  expect(game.app.pet).toMatchObject({ happy: 40, hygiene: 40 });
  const idle = play();
  idle.enter();
  idle.wait(66_000);
  expect(idle.app.describe()).toContain('Your adult LUNA');
});

it('is for everyone who is well and awake', () => {
  for (const stage of ['baby', 'child', 'teen', 'adult'] as const) expect(act({ ...newEgg(0, 1), stage }, 'sauna').refused).toBeNull();
  const refused = (changes: Partial<Pet>) => act({ ...newEgg(0, 1), stage: 'adult', ...changes }, 'sauna').refused;
  expect([{ stage: 'egg' as const }, { sick: true }, { energy: 10 }, { sleep: 'nap' as const }].map(refused)).toEqual(['STILL AN EGG', 'TOO SICK', 'TOO TIRED', 'ASLEEP']);
});

it('serves beer to adults with a grown-up pet, and tells nobody else', () => {
  for (const [adult, stage] of [[false, 'adult'], [null, 'adult'], [true, 'teen']] as const) {
    const game = play({ adult }, { stage, form: null, teenForm: 'tidy' });
    game.enter();
    expect(game.app.describe()).not.toMatch(/beer/i);
    game.press('B');
    expect(game.app.pet.drunk).toBe(0);
  }
  const game = play({ adult: true });
  game.enter();
  expect(game.app.describe()).toContain('B BEER');
  game.press('BB');
  expect(game.app.pet.drunk).toBe(30); // one sip at a time
  game.wait(2000);
  game.press('B');
  game.wait(2000);
  game.press('B');
  expect(game.app.pet.sleep).toBe('nap');
  game.wait(1900);
  expect(game.app.describe()).toBe('OUT LIKE A LIGHT');
});

it('heats up faster for a drunk, and eases a hangover', () => {
  const heatAfterOne = (drunk: number) => {
    const { app, enter, press } = play({ adult: true }, { drunk });
    enter();
    press('A');
    return (app.scene as SaunaScene).heat;
  };
  expect(heatAfterOne(60)).toBeGreaterThan(heatAfterOne(0));
  const game = play({ adult: true }, { hangover: 180 });
  game.enter();
  bathe(game, 20_000);
  game.press('C');
  expect(game.app.pet.hangover).toBeLessThanOrEqual(90);
});

it('can be kept cosy, but not by mashing', () => {
  expect(TOO_HOT).toBeGreaterThan(COSY.to);
  for (const { sauna } of Object.values(MESSAGES)) expect(`${sauna.keys} ${Object.values(sauna.state)} ${sauna.title}`).not.toMatch(/beer|olut/i);
});
