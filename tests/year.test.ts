import { afterEach, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { newSave, parseSave, type Save } from '../src/app/save';
import { drawYearCard, reviewOf, turnYear, yearToReview, yearToTell } from '../src/app/year';
import type { YearLog, YearReview } from '../src/app/year-log';
import { Screen } from '../src/display/screen';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import { posing, type Photo } from '../src/photo';
import type { Pet } from '../src/sim/pet';
import { choose } from './menu';

const DAY = 86_400_000;
const at = (...date: [number, number, number]) => new Date(...date, 12).getTime();
const dayOf = (time: number) => Math.floor(time / DAY);
afterEach(() => setLanguage('fi'));

function play(start: number, changes: Partial<Save> = {}, pet: Partial<Pet> = {}) {
  const state = { now: start };
  const save: Save = { ...newSave(start, 'en'), introduced: true, surprise: { day: 1e6, feted: 99 }, outfits: ['bow', 'garland', 'party', 'balloon', 'santa', 'fisher', 'scarf'] as Save['outfits'], ...changes };
  save.pet = { ...save.pet, name: 'LUNA', stage: 'adult', form: 'good', ageMinutes: 5 * 1440, pace: 1, happy: 60, hunger: 90, energy: 90, ...pet };
  save.daily = { day: dayOf(start), tasks: [], done: [] };
  const shared: unknown[] = [];
  const app = new App({ save, now: () => state.now, persist: () => {}, beep: () => {}, hourOf: () => 12, openShare: (what) => { shared.push(what); } });
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  return { app, state, shared, wait, press: (keys: string) => { for (const k of keys) app.press(k as Button); } };
}
const old: YearLog = { of: 0, whole: true, first: 1, games: 0, visits: 0, told: 0, last: null };

it('looks back at the year at its end, once, also for those who began before years were counted', () => {
  const { app, wait, press, shared } = play(at(2026, 11, 29), { year: old, generation: 3, highScores: { jump: 12 } });
  const photo: Photo = { kind: 'bestie', day: dayOf(at(2026, 11, 20)), generation: 2, pet: posing(app.pet), guests: [posing(app.pet)] };
  app.update({ photos: [photo, { ...photo, kind: 'duel' }], gifts: [{ kind: 'cake', nick: 'MUMMO', day: photo.day }] as never, book: { perch: 2 } });
  wait(200);
  expect(app.save.year).toMatchObject({ of: 2026, whole: false });
  expect(app.scene.constructor.name).toBe('HomeScene'); // not yet
  // It can be found in the album already.
  choose(app, 'more', 'MY PET', 'ALBUM', 'YOUR YEAR 2026');
  expect(app.describe()).toContain("YOUR YEAR 2026. LET'S SEE WHAT IT WAS LIKE!");
  wait(1000);
  const pages: string[] = [];
  for (let i = 0; i < 6; i++) { press('B'); wait(1500); pages.push(app.describe()); }
  expect(pages[0]).toContain('YOU RAISED 3 PETS');
  expect(pages[1]).toMatch(/YOUR RECORDS\. .*12/);
  expect(pages[1]).not.toContain('PLAYED'); // nobody counted from the beginning
  expect(pages[2]).toContain('1 GIFT RECEIVED');
  expect(pages[3]).toContain('1/36 THINGS FOUND');
  expect(pages[4]).toContain('BEST FRIENDS 20.12.2026');
  expect(pages[5]).toContain('B SHARE');
  press('B');
  expect(shared).toEqual([expect.objectContaining({ of: 2026, raised: 3 })]);
  press('A');
  expect(app.describe()).toContain('BEST FRIENDS');
  press('C');
  expect(app.describe()).toBe('ALBUM menu: YOUR YEAR 2026');
});

it('shows by itself around New Year, and starts counting again', () => {
  const { app, wait, press, state } = play(at(2026, 11, 30), { year: old, generation: 2 });
  wait(1000);
  expect(app.describe()).toContain('YOUR YEAR 2026');
  press('C');
  wait(1000);
  expect(app.scene.constructor.name).toBe('HomeScene');
  state.now = at(2027, 0, 2);
  app.setPet({ ...app.pet, stage: 'adult', ageMinutes: 5 * 1440, hunger: 90, energy: 90, poops: 0, sick: false, lastTick: state.now });
  wait(300);
  expect(app.save.year).toMatchObject({ of: 2027, whole: true, games: 0, first: 2, last: { of: 2026, raised: 2 } });
  expect(app.scene.constructor.name).toBe('HomeScene'); // seen already
  app.recordScore('jump', 4);
  app.recordScore('jump', 2);
  expect(app.save.year.games).toBe(2);
  // The old one stays in the album until the next one is ready.
  expect(yearToReview(app.save, at(2027, 10, 1))!.of).toBe(2026);
  expect(yearToReview(app.save, at(2027, 11, 28))).toMatchObject({ of: 2027, games: 2, raised: 1 });
});

it('waits for whoever comes back only in January, but not for longer', () => {
  const save = (now: number) => { const made = { ...newSave(now), generation: 2, year: old }; made.pet = { ...made.pet, stage: 'adult', form: 'good' }; return made; };
  const january = save(at(2027, 0, 20));
  january.year = turnYear(january, at(2027, 0, 20))!;
  expect(yearToTell(january, at(2027, 0, 20))).toMatchObject({ of: 2026, raised: 2 });
  expect(yearToTell(january, at(2027, 1, 1))).toBeNull();
  // Years without the game have no review.
  expect(turnYear({ ...january, year: { ...january.year, of: 2027 } }, at(2029, 0, 3))!.last).toBeNull();
  // Nor do those who have just begun.
  const beginner = newSave(at(2026, 11, 31));
  beginner.pet = { ...beginner.pet, stage: 'baby', ageMinutes: 60 };
  expect(yearToTell(beginner, at(2026, 11, 31))).toBeNull();
});

it('counts pets by the year', () => {
  const save = newSave(at(2027, 5, 1));
  save.year = { ...save.year, first: 4 };
  save.generation = 6;
  expect(reviewOf(save).raised).toBe(2); // the egg isn't raised yet
  save.pet = { ...save.pet, stage: 'child' };
  expect(reviewOf(save).raised).toBe(3);
  save.pet = { ...save.pet, stage: 'dead' };
  expect(turnYear(save, at(2028, 0, 1))!.first).toBe(7);
});

it('survives a save, and draws for anyone at any moment', () => {
  const { app } = play(at(2026, 11, 30));
  const review = reviewOf(app.save);
  const save = { ...app.save, year: { ...app.save.year, last: { ...review, games: 1200, visits: 40, goals: 9, gifts: 60, finds: 33 } } };
  expect(parseSave(JSON.stringify(save))!.year).toEqual(save.year);
  expect(parseSave(JSON.stringify({ ...save, year: { ...save.year, last: { of: 2026 } } }))!.year.last).toBeNull();
  expect(parseSave(JSON.stringify({ ...save, year: { ...save.year, last: { ...review, pets: [{ stage: 'x' }], photo: 5 } } }))!.year.last).toMatchObject({ pets: [], photo: null });
  const bare: YearReview = { of: 2026, raised: 0, pets: [], gifts: 0, goals: 0, games: null, visits: null, finds: 0, photo: null };
  for (const one of [bare, save.year.last!, { ...review, pets: Array(5).fill(review.pets[0]) }]) { const s = new Screen(); drawYearCard(s, one); expect(s.pixels.some(Boolean)).toBe(true); }
});
