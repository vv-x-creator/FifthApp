import { afterEach, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { fromCode, newSave, parseSave, toCode, type Save } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { cardOf, FamilyClient } from '../src/family/client';
import type { FamilyView } from '../src/family/protocol';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import { advance, type Pet } from '../src/sim/pet';
import { choose } from './menu';

const NOON = new Date(2026, 5, 3, 12).getTime();
const DAY = 86_400_000;
afterEach(() => setLanguage('fi'));

function play(changes: Partial<Pet> = {}, given?: Save, start = NOON) {
  const save = given ?? newSave(NOON, 'en');
  if (!given) save.outfits = ['shades']; // so that the beach has nothing new
  if (!given) save.pet = { ...save.pet, name: 'LUNA', stage: 'teen', teenForm: 'tidy', ageMinutes: 3 * 1440, pace: 1, hunger: 60, happy: 60, energy: 90, ...changes };
  const state = { now: start, saved: null as string | null };
  const app = new App({ save, now: () => state.now, persist: (s) => { state.saved = JSON.stringify(s); }, beep: () => {} });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  return { app, state, press, wait, leave: () => { choose(app, 'more', 'MY PET', 'HOLIDAY'); press('B'); wait(2300); } };
}

it('keeps a pet exactly as it was, however long the holiday', () => {
  const game = play();
  game.leave();
  expect(game.app.describe()).toBe('LUNA is on holiday at the beach, 1 DAY. B: call it home.');
  const before = game.app.pet;
  game.state.now += 60 * DAY; // would have died of old age or neglect
  game.wait(200);
  expect(game.app.pet).toEqual(before);
  expect(game.app.describe()).toContain('61 DAYS');
  game.press('BB');
  expect(game.app.describe()).toBe('HOME AGAIN!');
  expect(game.app.save.holiday).toBeNull();
  const { lastTick, awakeUntil, sleep, ...rest } = game.app.pet;
  expect(before).toMatchObject(rest);
  expect([lastTick, sleep]).toEqual([game.state.now, 'awake']);
  // Life goes on at the normal pace.
  game.state.now += 60 * 60_000;
  game.wait(50);
  expect(game.app.pet.hunger).toBeCloseTo(before.hunger - 10, 0);
});

it('stays on holiday when the game is closed, updated or moved to a new phone', () => {
  const game = play();
  game.leave();
  for (const save of [parseSave(game.state.saved)!, fromCode(toCode(game.app.save))!]) {
    const later = play({}, save, NOON + 30 * DAY);
    later.wait(100);
    expect(later.app.describe()).toContain('on holiday');
    expect(later.app.pet).toEqual(game.app.pet);
  }
});

it('still accepts older saves, and ignores a nonsense holiday', () => {
  const { holiday, ...old } = play().app.save;
  expect(holiday).toBeNull();
  expect(parseSave(JSON.stringify(old))).toMatchObject({ holiday: null, pet: { name: 'LUNA' } });
  expect(parseSave(JSON.stringify({ ...old, holiday: 'x' }))!.holiday).toBeNull();
  expect(parseSave(JSON.stringify({ ...old, pet: { ...old.pet, stage: 'dead' }, holiday: 5 }))!.holiday).toBeNull();
});

it('asks before bringing the pet home', () => {
  const game = play();
  game.leave();
  game.press('B');
  expect(game.app.describe()).toContain('Press B again');
  game.press('C');
  game.press('B');
  game.wait(4100);
  game.press('B');
  expect(game.app.onHoliday).toBe(true);
});

it('wakes a pet that left asleep, and lets one that comes home at night go to bed', () => {
  const game = play({ sleep: 'night' }, undefined, NOON);
  const night = play({}, undefined, NOON);
  night.leave();
  night.state.now = new Date(2026, 5, 9, 23).getTime();
  night.press('BB');
  expect(night.app.pet.sleep).toBe('awake');
  expect(advance(night.app.pet, night.state.now + 40 * 60_000).sleep).toBe('night');
  game.leave();
  game.press('BB');
  expect(game.app.pet.sleep).toBe('awake');
});

it('keeps an egg at home', () => {
  const game = play({ stage: 'egg', teenForm: null, ageMinutes: 0 });
  game.leave();
  expect(game.app.onHoliday).toBe(false);
});

it('opens the menu during a holiday and returns to the beach', () => {
  const game = play();
  game.leave();
  game.press('A');
  expect(game.app.describe()).toContain('TASKS');
  game.press('AAAAAA'); // nowhere to go from here: back to the first
  expect(game.app.describe()).toContain('TASKS');
  game.press('C');
  expect(game.app.describe()).toContain('on holiday');
});

it('shows relatives who is away, and holds visitors until the pet is home', () => {
  const game = play();
  const card = { name: 'PULLA', stage: 'adult', teenForm: null, form: 'good' } as const;
  const view: FamilyView = {
    code: 'ABCDEFGH', me: 'member-0001', week: 1, scores: [], inbox: [{ id: 'visit-0001', from: 'member-0002', kind: 'cake' }],
    members: [{ id: 'member-0001', nick: 'ÄITI', card }, { id: 'member-0002', nick: 'VILLE', card: { ...card, away: true } }],
  };
  const files = new Map([['view', JSON.stringify(view)]]);
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: () => {} };
  game.app.family = new FamilyClient(game.app, 'https://x.test', store, 'view', (async () => { throw new TypeError('offline'); }) as typeof fetch);
  choose(game.app, 'more', 'MY PET', 'HOLIDAY');
  game.press('B');
  game.app.update({ family: { id: 'member-0001', token: 't', nick: 'ÄITI', scores: [], visits: [], taken: [], visited: {}, wins: [], since: 0, stays: [], guests: {}, duels: [], parts: [], friends: {}, cards: [], throws: [] } });
  expect(cardOf(game.app.save).away).toBe(true);
  game.wait(3000);
  expect(game.app.describe()).toContain('on holiday');
  game.press('BB');
  expect(cardOf(game.app.save)).not.toHaveProperty('away');
  game.press('A'); // skips the way home
  game.wait(100);
  expect(game.app.describe()).toBe('VILLE: BROUGHT A CAKE');
  game.wait(1000);
  game.press('A');
  choose(game.app, 'more', 'FAMILY', 'VISIT');
  game.press('B');
  expect(game.app.describe()).toBe('ON HOLIDAY');
});
