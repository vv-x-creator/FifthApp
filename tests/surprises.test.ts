import { afterEach, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { newSave, nextGeneration, parseSave, remember, type Save } from '../src/app/save';
import { surpriseOf } from '../src/app/surprises';
import { Screen } from '../src/display/screen';
import { drawPet } from '../src/display/pet-view';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import { act, advance, FORMS, inheritance, rewardPlay, TEEN_FORMS, tidyTraits, TRAITS, type Pet } from '../src/sim/pet';
import { choose } from './menu';

afterEach(() => setLanguage('fi'));
const dayOf = (now: number) => { const d = new Date(now); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000; };
/** The first day from June on, or from another month, that has this in store. */
function find(kind: ReturnType<typeof surpriseOf>, month = 5, hour = 12): number {
  for (let d = 1; ; d++) {
    const at = new Date(2026, month, d, hour);
    if (at.getMonth() !== month) throw new Error(`no ${kind} in month ${month}`);
    if (surpriseOf(dayOf(at.getTime()), 1) === kind) return at.getTime();
  }
}
function play(now: number, changes: Partial<Save> = {}, pet: Partial<Pet> = {}) {
  const fresh = newSave(now, 'en');
  const save: Save = { ...fresh, outfits: ['santa'], ...changes, pet: { ...fresh.pet, name: 'LUNA', stage: 'adult', form: 'ok', ageMinutes: 7000, pace: 1, happy: 50, ...pet } };
  const state = { now };
  const app = new App({ save, now: () => state.now, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  return { app, state, press, wait };
}

it('has something in store on some days, but not most', () => {
  const kinds = Array.from({ length: 1000 }, (_, i) => surpriseOf(20_000 + i, 1));
  for (const kind of ['star', 'visitor', 'treasure'] as const) {
    const share = kinds.filter((k) => k === kind).length;
    expect(share).toBeGreaterThan(70);
    expect(share).toBeLessThan(170);
  }
});

it('lets a lost hedgehog in, once a day, when the pet is left to itself', () => {
  const game = play(find('visitor'));
  game.wait(5000);
  expect(game.app.describe()).toContain('Your adult LUNA');
  game.wait(2500);
  expect(game.app.describe()).toBe('A LOST HEDGEHOG! A TAKE HOME  B FEED');
  game.press('B');
  expect(game.app.save.coins).toBe(26);
  expect(game.app.pet.happy).toBeCloseTo(62);
  game.press('B'); // no second helping
  expect(game.app.save.coins).toBe(26);
  game.wait(3000);
  game.press('A');
  game.wait(20_000);
  expect(game.app.describe()).toContain('Your adult LUNA');
});

it('has a bird at the door in winter, that can be shown home or turned away', () => {
  const game = play(find('visitor', 1));
  game.wait(7500);
  expect(game.app.describe()).toContain('BULLFINCH');
  game.press('A');
  game.wait(3000);
  expect(game.app.save.coins).toBe(26);
  const other = play(find('visitor', 1));
  other.wait(7500);
  other.press('C');
  expect(other.app.save.coins).toBe(20);
  expect(other.app.describe()).toContain('Your adult LUNA');
});

it('grants a wish on a shooting star, after dark only', () => {
  const noon = play(find('star'));
  noon.wait(9000);
  expect(noon.app.describe()).toContain('Your adult LUNA');
  const night = play(find('star', 5, 21));
  night.wait(7500);
  expect(night.app.describe()).toBe('A SHOOTING STAR! B MAKE A WISH');
  night.press('B');
  expect(night.app.save.coins).toBe(26);
  night.wait(1500);
  night.press('B');
  expect(night.app.describe()).toContain('Your adult LUNA');
});

it('takes five digs to find a treasure', () => {
  const game = play(find('treasure'));
  game.wait(7500);
  game.press('AAAA');
  expect(game.app.save.coins).toBe(20);
  game.press('A');
  expect(game.app.save.coins).toBe(26);
  game.wait(1500);
  game.press('A');
  expect(game.app.describe()).toContain('Your adult LUNA');
});

it('leaves sleeping and sick pets alone', () => {
  for (const pet of [{ sleep: 'nap', energy: 10 }, { sick: true }] as Partial<Pet>[]) {
    const game = play(find('treasure'), {}, pet);
    game.wait(9000);
    expect(game.app.describe()).toContain('Your adult LUNA');
  }
});

it('celebrates each pet once, when it is a week old', () => {
  const now = new Date(2026, 5, 3, 12).getTime();
  const game = play(now, {}, { ageMinutes: 7 * 1440 });
  game.wait(1500);
  expect(game.app.describe()).toBe('ONE WEEK OLD! ANY BUTTON: BLOW');
  game.press('A');
  game.wait(1600);
  expect(game.app.save).toMatchObject({ coins: 35, surprise: { feted: 1 } });
  game.press('A');
  game.wait(200);
  expect(game.app.describe()).toBe('Something new to wear: PARTY HAT. B: put it on. C: not now.');
  expect(nextGeneration(game.app.save, now).surprise.feted).toBe(1);
});

it('passes traits on from pets that lived to old age', () => {
  const dead: Pet = { ...newSave(0).pet, stage: 'dead', causeOfDeath: 'age', form: 'sporty' };
  expect(inheritance(dead)).toEqual(['quick']);
  expect(inheritance({ ...dead, traits: ['kind', 'tough'] })).toEqual(['quick', 'kind']);
  expect(inheritance({ ...dead, traits: ['quick', 'tough'] })).toEqual(['quick', 'tough']);
  expect(inheritance({ ...dead, causeOfDeath: 'neglect' })).toEqual([]);
  expect(inheritance({ ...dead, form: null })).toEqual([]);
  expect(FORMS.map((form) => inheritance({ ...dead, form })[0])).toEqual(expect.arrayContaining([...TRAITS]));
  expect(tidyTraits(['quick', 'wings', 'quick', 'kind', 'brave'])).toEqual(['quick', 'kind']);
  const next = nextGeneration({ ...newSave(0), pet: dead }, 0);
  expect(next.pet.traits).toEqual(['quick']);
  expect(parseSave(JSON.stringify(next))!.pet.traits).toEqual(['quick']);
});

it('makes a small difference, and only for the better', () => {
  const pet: Pet = { ...newSave(0).pet, stage: 'child', ageMinutes: 300, pace: 1, energy: 80, happy: 50 };
  const heir = (...traits: Pet['traits']) => ({ ...pet, traits });
  expect(act(heir('quick'), 'play').pet.energy).toBeGreaterThan(act(pet, 'play').pet.energy);
  expect(rewardPlay(heir('lively'), false).happy).toBeGreaterThan(rewardPlay(pet, false).happy);
  const later = (p: Pet) => advance(p, 5 * 3_600_000, () => 12);
  expect(later(heir('cuddly')).happy).toBeGreaterThan(later(pet).happy);
  const starving = (p: Pet) => later({ ...p, hunger: 0 });
  expect(starving(heir('brave')).health).toBeGreaterThan(starving(pet).health);
});

it('draws every trait on every body', () => {
  const pet = newSave(0).pet;
  const picture = (p: Pet) => { const s = new Screen(); drawPet(s, p, 48, 79, { scale: 2 }); return [...s.pixels].join(''); };
  const looks: Partial<Pet>[] = [{ stage: 'baby' }, { stage: 'child' }, ...TEEN_FORMS.map((teenForm) => ({ stage: 'teen' as const, teenForm })), ...FORMS.map((form) => ({ stage: 'adult' as const, form }))];
  for (const look of looks) for (const trait of TRAITS) expect(picture({ ...pet, ...look, traits: [trait] }), `${trait} ${JSON.stringify(look)}`).not.toBe(picture({ ...pet, ...look }));
});

it('shows the generations in the family tree', () => {
  const now = new Date(2026, 5, 3, 12).getTime();
  let save = play(now, {}, { form: 'good', stage: 'dead', causeOfDeath: 'age', ageMinutes: 9 * 1440 }).app.save;
  save = nextGeneration(remember(save), now);
  const { app, press } = play(now, { past: save.past, generation: 2 }, { name: 'PIP', traits: save.pet.traits });
  choose(app, 'more', 'MY PET', 'ALBUM', 'FAMILY TREE');
  expect(app.describe()).toBe('FAMILY TREE: 2. PIP (KIND); 1. LUNA (NOTHING INHERITED)');
  app.draw(new Screen());
  press('CC');
  expect(app.describe()).toBe('MY PET menu: ALBUM');
  const egg = play(now, { past: save.past, generation: 2, pet: save.pet });
  egg.app.setPet(save.pet);
  choose(egg.app, 'more', 'MY PET', 'ALBUM', 'FAMILY TREE');
  expect(egg.app.describe()).toBe('FAMILY TREE: 2. - (???); 1. LUNA (NOTHING INHERITED)');
});
