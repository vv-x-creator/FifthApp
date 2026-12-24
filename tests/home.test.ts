import { afterEach, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { newSave, parseSave, type Save } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { cardOf } from '../src/family/client';
import { homeOf } from '../src/family/guest';
import { isCard } from '../src/family/protocol';
import { BubblesSession } from '../src/games/bubbles';
import { TowerSession } from '../src/games/tower';
import type { Button, GameContext } from '../src/games/types';
import { HOME_ITEMS, priceOf, tidyHome, toggleHome } from '../src/home';
import { setLanguage } from '../src/i18n';
import { makeRng } from '../src/sim/rng';
import type { Pet } from '../src/sim/pet';
import { choose, pick } from './menu';

const JUNE = new Date(2026, 5, 3, 12).getTime();
afterEach(() => setLanguage('fi'));

function play(changes: Partial<Save> = {}, pet: Partial<Pet> = {}) {
  const fresh = newSave(JUNE, 'en');
  const save: Save = { ...fresh, ...changes, pet: { ...fresh.pet, name: 'LUNA', stage: 'child', ageMinutes: 300, pace: 1, happy: 50, ...pet } };
  const state = { now: JUNE };
  const app = new App({ save, now: () => state.now, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  return { app, state, press, wait, open: () => choose(app, 'more', 'HOME') };
}

it('sells things for the home, and puts them in place', () => {
  const { app, press, open } = play({ coins: 25 });
  open();
  expect(app.describe()).toBe('HOME: 25 COINS menu: GO OUTSIDE');
  pick(app, 'FURNISH');
  expect(app.describe()).toBe('STRIPES 1/21: PRICE 10, YOURS 25. A NEXT  B BUY  C BACK');
  press('B');
  expect(app.save).toMatchObject({ coins: 15, home: { owned: ['stripes'], placed: ['stripes'] } });
  press('AB'); // the other wallpaper takes its place
  expect(app.save).toMatchObject({ coins: 5, home: { owned: ['stripes', 'dots'], placed: ['dots'] } });
  press('AB');
  expect(app.describe()).toBe('WIN MORE COINS');
  expect(app.save.coins).toBe(5);
  press('B'); // only closes the message
  press('A'.repeat(19) + 'B');
  expect(app.save.home.placed).toEqual(['stripes']);
  press('B');
  expect(app.save.home).toMatchObject({ owned: ['stripes', 'dots'], placed: [] });
  expect(app.save.coins).toBe(5);
});

it('lets the pet out, for joy once a day', () => {
  const { app, state, press, wait, open } = play({ home: { owned: ['swing'], placed: ['swing'], day: 0 } });
  open();
  press('B');
  expect(app.describe()).toBe('GARDEN. A PLAY B PLANT C BACK');
  press('A');
  expect(app.pet.happy).toBe(60);
  wait(5000);
  press('A');
  wait(5000);
  expect(app.pet.happy).toBe(60);
  press('C');
  expect(app.describe()).toContain('GO OUTSIDE');
  state.now += 86_400_000;
  app.setPet({ ...app.pet, lastTick: state.now, happy: 50 });
  press('BA');
  expect(app.pet.happy).toBe(60);
});

it('keeps sleeping and sick pets inside', () => {
  for (const [changes, why] of [[{ sleep: 'nap', energy: 20 }, 'ASLEEP'], [{ sick: true }, 'TOO SICK'], [{ stage: 'egg', ageMinutes: 0 }, 'STILL AN EGG']] as const) {
    const { app, press, open } = play({}, changes);
    open();
    press('B');
    expect(app.describe()).toBe(why);
  }
});

it('draws every thing, by itself and with the rest', () => {
  for (const month of [0, 5]) for (const hour of [12, 23]) for (const item of HOME_ITEMS) {
    const { app, state, press, wait, open } = play({ coins: 999, home: { owned: [...HOME_ITEMS], placed: [item], day: 0 }, outfits: ['santa', 'garland'] });
    state.now = new Date(2026, month, 3, hour).getTime();
    app.setPet({ ...app.pet, lastTick: state.now, sleep: 'awake' });
    wait(100);
    open();
    press('B');
    wait(100);
  }
});

it('knows what belongs where, whatever a save says', () => {
  expect(tidyHome(['sofa', 'bed', 'lamp', 'rocket', 7])).toEqual(['sofa', 'lamp']);
  expect(tidyHome(null)).toEqual([]);
  expect(toggleHome(['sofa', 'lamp'], 'bed')).toEqual(['lamp', 'bed']);
  expect(HOME_ITEMS.every((item) => priceOf(item) > 0)).toBe(true);
  const read = (home: unknown) => parseSave(JSON.stringify({ ...newSave(0), home }))!.home;
  expect(read(undefined)).toEqual({ owned: [], placed: [], day: 0 });
  expect(read({ owned: ['sofa', 'x', 'sofa'], placed: ['sofa', 'bed'], day: 'x' })).toEqual({ owned: ['sofa'], placed: ['sofa'], day: 0 });
  const save = { ...newSave(0), home: { owned: [...HOME_ITEMS], placed: tidyHome(HOME_ITEMS), day: 0 } };
  const card = cardOf(save);
  expect(isCard(card)).toBe(true);
  expect(homeOf({ id: 'x', nick: 'X', card })).toEqual(save.home.placed);
});

const ctx = (seed: number): GameContext => ({ rng: makeRng(seed), beep: () => {}, pet: newSave(0).pet });

it('bubbles: an idle player loses, a careful one wins', () => {
  for (let seed = 0; seed < 20; seed++) {
    const idle = new BubblesSession(ctx(seed));
    for (let t = 0; t < 120_000 && !idle.result; t += 16) idle.tick(16);
    expect(idle.result).toEqual({ score: 0, won: false });
    const good = new BubblesSession(ctx(seed));
    for (let t = 0; t < 40_000 && !good.result; t += 16) {
      good.tick(16);
      for (const b of [...good.bubbles]) if (!b.spiky && Math.abs(b.y - 28) < 4 && !good.bubbles.some((o) => o.spiky && o.lane === b.lane && o.y > b.y - 0.1 && Math.abs(o.y - 28) <= 9 && o.y < b.y)) good.press('ABC'[b.lane] as Button);
    }
    expect(good.score).toBeGreaterThan(20);
  }
});

it('bubbles: spiky ones cost a life', () => {
  const game = new BubblesSession(ctx(1));
  game.bubbles = [{ lane: 1, y: 28, spiky: true }];
  game.press('A');
  expect(game.lives).toBe(3);
  game.press('B');
  expect(game.lives).toBe(2);
});

it('tower: exact drops keep the width, others lose what sticks out', () => {
  const game = new TowerSession(ctx(1));
  const drop = (off: number) => {
    for (let i = 0; i < 2000 && Math.abs(game.moving - game.top.x - off) > 0.6; i++) game.tick(8);
    game.press();
  };
  drop(0);
  expect(game.top.width).toBe(44);
  drop(10);
  expect(game.top.width).toBeLessThan(35);
  expect(game.score).toBe(2);
  for (let i = 0; i < 10; i++) drop(0);
  expect(game.score).toBe(12);
  game.draw(new Screen());
  const idle = new TowerSession(ctx(1));
  for (let t = 0; t < 600_000 && !idle.result; t += 50) idle.tick(50);
  expect(idle.result).not.toBeNull();
});
