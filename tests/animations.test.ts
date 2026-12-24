import { afterEach, expect, it } from 'vitest';
import { ANTIC_MS, drawAntic, pickAntic, rhythm } from '../src/app/antics';
import { App } from '../src/app/app';
import { newSave, type Save } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import type { FamilyView } from '../src/family/protocol';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import { newEgg, type Pet } from '../src/sim/pet';
import { choose } from './menu';

afterEach(() => setLanguage('fi'));

function play(pet: Partial<Pet> = {}, { big = true, month = 6, changes = {} as Partial<Save> } = {}) {
  const now = new Date(2026, month - 1, 10, 12).getTime();
  const fresh = newSave(now, 'en');
  const save: Save = { ...fresh, ...changes, pet: { ...fresh.pet, name: 'LUNA', stage: 'adult', form: 'good', ageMinutes: 7000, pace: 1, happy: 80, hunger: 80, ...pet } };
  const sounds: string[] = [];
  const app = new App({ save, now: () => now, persist: () => {}, beep: (name) => sounds.push(name), hourOf: () => 12, bigMoments: () => big });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  return { app, press, wait, sounds };
}

it('pauses its walk for each antic, and carries on from the same spot', () => {
  expect(rhythm(8999).since).toBeNull();
  expect(rhythm(9000)).toEqual({ walked: 9000, round: 0, since: 0 });
  expect(rhythm(9000 + ANTIC_MS)).toEqual({ walked: 9000, round: 1, since: null });
});

it('shows what it needs before it plays', () => {
  const pet: Pet = { ...newEgg(0, 1), stage: 'child', hunger: 80, happy: 80, energy: 80, hygiene: 80 };
  const antics = (changes: Partial<Pet>) => [0, 1, 2].map((round) => pickAntic({ ...pet, ...changes }, round));
  expect(antics({})).toEqual(['dance', 'chase', 'spin']);
  expect(antics({ hunger: 10, energy: 10 })).toEqual(['hungry', 'yawn', 'hungry']);
  expect(antics({ happy: 10 })).toEqual(['bored', 'bored', 'bored']);
  expect(antics({ hygiene: 10 })).toEqual(['flies', 'flies', 'flies']);
  expect(antics({ happy: 50 })).toEqual(['look', 'chase', 'look']);
});

it('always keeps the pet on the screen during an antic', () => {
  for (const antic of ['dance', 'chase', 'spin', 'hungry', 'bored', 'yawn', 'flies', 'look'] as const) {
    for (let since = 0; since < ANTIC_MS; since += 100) {
      const s = new Screen();
      drawAntic(s, { ...newEgg(0, 1), stage: 'adult', form: 'round' }, antic, 54, 79, since, true);
      expect(s.pixels.reduce((sum, on) => sum + on, 0)).toBeGreaterThan(100);
    }
  }
});

it('acts out medicine, bedtime and scolding, and returns to the same icon', () => {
  const cases: [Partial<Pet>, string, string, string][] = [
    [{ sick: true }, 'AAAAAB', 'ALL BETTER!', 'medicine'],
    [{ energy: 30 }, 'AAAAB', 'NIGHT NIGHT', 'sleep'],
    [{ sleep: 'nap', energy: 50 }, 'AAAAB', 'WAKEY WAKEY', 'sleep'],
    [{ stage: 'child', form: null, ageMinutes: 200, tantrum: 20 }, 'AAAAAAB', 'LESSON LEARNED', 'scold'],
    [{ stage: 'child', form: null, ageMinutes: 200 }, 'AAAAAAB', 'WHAT DID I DO?', 'scold'],
  ];
  for (const [pet, keys, words, icon] of cases) {
    const game = play(pet);
    game.press(keys);
    game.wait(1500);
    expect(game.app.describe()).toBe(words);
    game.wait(1600);
    expect(game.app.describe()).toContain(`Selected: ${icon}`);
  }
});

it('unwraps a new outfit over the page, or lets you skip to it', () => {
  const game = play({}, { month: 12 });
  game.wait(100);
  expect(game.app.scene.moment).toMatchObject({ kind: 'present', words: 'SANTA HAT' });
  game.press('B'); // too early to be meant
  expect(game.app.scene.moment).toBeDefined();
  game.wait(1000);
  game.press('B');
  expect(game.app.scene.moment).toBeUndefined();
  expect(game.app.pet.worn).toEqual([]);
  game.wait(700);
  game.press('B');
  expect(game.app.pet.worn).toEqual(['santa']);
  expect(play({}, { month: 12, big: false }).app.scene.moment).toBeUndefined();
});

it.each(['cake', 'play'] as const)('unwraps a gift once the guest is there, but not a mere visit (%s)', (kind) => {
  const card = { name: 'PULLA', stage: 'adult', teenForm: null, form: 'good' } as const;
  const view: FamilyView = {
    code: 'ABCDEFGH', me: 'member-0001', week: 1, scores: [], inbox: [{ id: 'visit-0001', from: 'member-0002', kind }],
    members: [{ id: 'member-0001', nick: 'ÄITI', card }, { id: 'member-0002', nick: 'VILLE', card }],
  };
  const family = { id: 'member-0001', token: 't', nick: 'ÄITI', scores: [], visits: [], taken: [], visited: {}, wins: [], since: 0, stays: [], guests: {}, duels: [], parts: [], friends: {}, cards: [], throws: [] };
  // Has the scarf already, which would otherwise come next.
  const game = play({}, { changes: { family, outfits: ['scarf'] } });
  const store = { getItem: () => JSON.stringify(view), setItem: () => {} };
  game.app.family = new FamilyClient(game.app, 'https://x.test', store, 'view', (async () => { throw new TypeError('offline'); }) as typeof fetch);
  game.wait(1000);
  expect(game.app.scene.moment).toBeUndefined();
  game.wait(1000);
  if (kind === 'cake') expect(game.app.scene.moment).toMatchObject({ kind: 'present', title: 'VILLE', words: 'BROUGHT A CAKE' });
  else expect(game.app.scene.moment).toBeUndefined();
  game.wait(4000);
  expect(game.app.scene.moment).toBeUndefined();
  expect(game.sounds.filter((sound) => sound === 'burst')).toHaveLength(kind === 'cake' ? 1 : 0);
  expect(game.app.describe()).toContain('VILLE');
  game.press('A');
  expect(game.app.describe()).toContain('Your adult LUNA');
});

it('flies to its holiday and back', () => {
  const game = play({}, { changes: { outfits: ['shades'] } });
  choose(game.app, 'more', 'MY PET', 'HOLIDAY');
  game.press('B');
  expect(game.app.scene.moment).toMatchObject({ kind: 'leave' });
  game.wait(3100);
  expect(game.app.scene.moment).toBeUndefined();
  game.press('BB');
  expect(game.app.scene.moment).toMatchObject({ kind: 'return' });
  expect(game.app.onHoliday).toBe(false);
  game.wait(3000);
  expect(game.app.scene.moment).toBeUndefined();
  expect(game.app.describe()).toContain('Your adult LUNA');
});
