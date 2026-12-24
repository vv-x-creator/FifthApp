import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { newSave, nextGeneration, parseSave, type Save } from '../src/app/save';
import { nextOutfit } from '../src/app/wardrobe';
import { bodyOf, drawPet, hatRows } from '../src/display/pet-view';
import { Screen } from '../src/display/screen';
import { cardOf } from '../src/family/client';
import { isCard } from '../src/family/protocol';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import { OUTFITS, tidyOutfits, toggleOutfit } from '../src/outfits';
import { FORMS, TEEN_FORMS, type Pet } from '../src/sim/pet';
import { choose } from './menu';

const day = (month: number, date: number) => new Date(2026, month - 1, date, 12).getTime();
afterEach(() => setLanguage('fi'));

function play(changes: Partial<Save> = {}, pet: Partial<Pet> = {}, now = day(6, 3)) {
  const fresh = newSave(now, 'en');
  const save: Save = { ...fresh, ...changes, pet: { ...fresh.pet, name: 'LUNA', stage: 'adult', form: 'good', ageMinutes: 7000, pace: 1, ...pet } };
  const state = { now };
  const app = new App({ save, now: () => state.now, persist: () => {}, beep: () => {}, hourOf: () => 12 });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  return { app, state, press, wait };
}

it('gives everyone a Santa hat at Christmas, to keep', () => {
  const save = newSave(0);
  expect([day(11, 30), day(12, 1), day(12, 24), day(1, 6), day(1, 7)].map((now) => nextOutfit(save, now))).toEqual([null, 'santa', 'santa', 'santa', null]);
  const game = play({}, {}, day(12, 24));
  game.wait(100);
  expect(game.app.describe()).toBe('Something new to wear: SANTA HAT. B: put it on. C: not now.');
  game.wait(700);
  game.press('B');
  expect(game.app.pet.worn).toEqual(['santa']);
  game.wait(200);
  expect(game.app.describe()).toContain('Your adult LUNA');
  expect(parseSave(JSON.stringify(game.app.save))).toMatchObject({ outfits: ['santa'], pet: { worn: ['santa'] } });
});

it('leaves it in the closet if not wanted, without asking again', () => {
  const game = play({}, {}, day(12, 24));
  game.wait(800);
  game.press('C');
  game.wait(200);
  expect(game.app.pet.worn).toEqual([]);
  expect(game.app.save.outfits).toEqual(['santa']);
  expect(game.app.describe()).toContain('Your adult LUNA');
});

it('waits for the egg to hatch', () => {
  const game = play({}, { stage: 'egg', form: null }, day(12, 24));
  game.wait(200);
  expect(game.app.save.outfits).toEqual([]);
});

it('rewards what has been done, also before outfits existed', () => {
  const next = (changes: Partial<Save>) => nextOutfit({ ...newSave(0), ...changes }, day(6, 3));
  expect(next({})).toBeNull();
  expect(next({ highScores: { jump: 3, catch: 1 } })).toBeNull();
  expect(next({ highScores: { jump: 3, catch: 1, rps: 2 } })).toBe('bow');
  expect(next({ highScores: { 'rps-streak': 4 } })).toBeNull();
  expect(next({ highScores: { 'rps-streak': 5 } })).toBe('tophat');
  expect(next({ forms: ['good', 'ok', 'wild'] })).toBeNull();
  expect(next({ forms: ['good', 'ok', 'wild', 'tidy'] })).toBe('crown');
  expect(next({ gotGift: true })).toBe('scarf');
  expect(next({ wonWeeks: [2900] })).toBe('balloon');
  expect(next({ wonWeeks: [2900], outfits: ['balloon'] })).toBeNull();
  expect(next({ wonWeeks: [1, 2, 3, 4], outfits: ['balloon', 'cap'] })).toBe('viking');
});

it('hands over sunglasses at the beach', () => {
  const game = play();
  choose(game.app, 'more', 'MY PET', 'HOLIDAY');
  game.press('B');
  game.wait(2100);
  expect(game.app.describe()).toContain('on holiday');
  game.wait(1000);
  expect(game.app.describe()).toContain('SUNGLASSES');
  game.press('B');
  expect(game.app.onHoliday).toBe(true);
  expect(game.app.pet.worn).toEqual(['shades']);
  expect(game.app.describe()).toContain('on holiday');
});

it('puts things on and off in the wardrobe, one per place', () => {
  const game = play({ outfits: ['santa', 'crown', 'scarf'] });
  choose(game.app, 'more', 'MY PET', 'OUTFITS');
  expect(game.app.describe()).toBe('OUTFITS 1/17: SANTA HAT, IN THE CLOSET');
  game.press('B');
  expect(game.app.describe()).toBe('OUTFITS 1/17: SANTA HAT, WEARING IT');
  game.press('A');
  expect(game.app.describe()).toBe('OUTFITS 2/17: ????, PLAY 3 KINDS OF GAMES');
  game.press('B');
  expect(game.app.describe()).toBe('NOT EARNED YET');
  game.press('A' + 'AA' + 'B' + 'AA' + 'B'); // the crown, then the scarf
  expect(game.app.pet.worn).toEqual(['crown', 'scarf']);
  game.press('B');
  expect(game.app.pet.worn).toEqual(['crown']);
});

it('passes outfits on to the next pet, and shows them to relatives', () => {
  const { save } = play({ outfits: ['santa'] }, { worn: ['santa'] }).app;
  expect(nextGeneration(save, 0)).toMatchObject({ outfits: ['santa'], pet: { stage: 'egg', worn: ['santa'] } });
  expect(cardOf(save).worn).toEqual(['santa']);
  expect(isCard(cardOf(save))).toBe(true);
  expect(isCard({ ...cardOf(save), worn: ['jetpack'] })).toBe(true); // from a newer version
  expect(isCard({ ...cardOf(save), worn: 'santa' })).toBe(false);
});

it('copes with odd lists', () => {
  expect(tidyOutfits(['jetpack', 'santa', 'crown', 'scarf', 7])).toEqual(['santa', 'scarf']);
  expect(tidyOutfits('santa')).toEqual([]);
  expect(toggleOutfit(['santa', 'scarf'], 'bow')).toEqual(['scarf', 'bow']);
  const { save } = play().app;
  expect(parseSave(JSON.stringify({ ...save, outfits: ['santa', 'x', 'santa'], pet: { ...save.pet, worn: null } }))).toMatchObject({ outfits: ["santa"], pet: { worn: [] } });
  expect(parseSave(JSON.stringify({ ...save, outfits: 'all', pet: { ...save.pet, worn: ['x'] } }))).toMatchObject({ outfits: [], pet: { name: 'LUNA', worn: [] } });
});

describe('drawing', () => {
  const looks: Partial<Pet>[] = [{ stage: 'baby' }, { stage: 'child' }, ...TEEN_FORMS.map((teenForm) => ({ stage: 'teen' as const, teenForm })), ...FORMS.map((form) => ({ stage: 'adult' as const, form }))];
  it('shows every outfit on every body, without covering the eyes with a hat', () => {
    for (const look of looks) {
      const base = { ...newSave(0).pet, ...look };
      const plain = new Screen();
      drawPet(plain, base, 48, 80, { mood: 'happy' });
      const { eyeY, sprite } = bodyOf(base)!;
      for (const item of OUTFITS) {
        const dressed = new Screen();
        drawPet(dressed, { ...base, worn: [item] }, 48, 80, { mood: 'happy' });
        expect([...dressed.pixels], `${item} on ${JSON.stringify(look)}`).not.toEqual([...plain.pixels]);
        if (item === 'scarf' || item === 'balloon' || item === 'shades') continue;
        const eyes = (80 - sprite.length + eyeY) * 96;
        expect([...dressed.pixels.slice(eyes)]).toEqual([...plain.pixels.slice(eyes)]);
        expect(hatRows({ ...base, worn: [item] })).toBeLessThanOrEqual(8);
      }
    }
  });
});
