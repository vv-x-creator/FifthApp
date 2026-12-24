import { afterEach, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { DAILY_BONUS, DAILY_COINS, nextTasks } from '../src/app/daily';
import { IntroScene } from '../src/app/intro';
import { PLANTS } from '../src/app/patch';
import { drawPhoto, drawPhotoCard, photoStory } from '../src/app/photos';
import { QuizScene } from '../src/app/quiz';
import { fromCode, newSave, parseSave, toCode, type Save, type TaskId } from '../src/app/save';
import { openMore } from '../src/app/scenes';
import { onSale } from '../src/app/seasons';
import { Screen } from '../src/display/screen';
import { WEEKENDS } from '../src/family/protocol';
import { GAMES } from '../src/games';
import type { Button } from '../src/games/types';
import { HOME_ITEMS, seasonOf } from '../src/home';
import { MESSAGES, setLanguage } from '../src/i18n';
import { addPhoto, PHOTO_KINDS, posing, type Photo } from '../src/photo';
import type { Pet } from '../src/sim/pet';
import { choose } from './menu';
import { LATEST_NEWS } from '../src/app/releases';
import { WhatsNewScene } from '../src/app/whats-new';

const DAY = 86_400_000;
const JUNE = new Date(2026, 5, 3, 12).getTime(); // a Wednesday
afterEach(() => setLanguage('fi'));
const dayOf = (now: number) => { const d = new Date(now); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY; };

function play(changes: Partial<Save> = {}, pet: Partial<Pet> = {}, now = JUNE) {
  const fresh = newSave(now, 'en');
  const save: Save = { ...fresh, outfits: ['santa'], surprise: { day: dayOf(now), feted: 1 }, ...changes, pet: { ...fresh.pet, name: 'LUNA', stage: 'adult', form: 'good', ageMinutes: 6000, pace: 1, happy: 50, hunger: 50, energy: 90, ...pet } };
  save.outfits.push('party');
  const state = { now };
  const shared: (Photo | undefined)[] = [];
  const app = new App({ save, now: () => state.now, persist: () => {}, beep: () => {}, hourOf: () => 12, openShare: (what) => { shared.push(what as Photo); } });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const later = (days: number) => { state.now += days * DAY; app.setPet({ ...app.pet, lastTick: state.now }); wait(100); };
  return { app, state, shared, press, wait, later };
}
const tasks = (...all: TaskId[]): Partial<Save> => ({ daily: { day: dayOf(JUNE), tasks: all, done: [] } });

// --- Daily tasks ---

it('gives three different tasks a day that the pet can do', () => {
  for (const stage of ['baby', 'child', 'teen', 'adult'] as const) {
    const seen = new Set<string>();
    for (let d = 0; d < 60; d++) {
      const { app } = play({}, { stage, form: stage === 'adult' ? 'good' : null }, JUNE + d * DAY);
      const today = nextTasks(app);
      expect(new Set(today).size).toBe(3);
      today.forEach((task) => seen.add(task));
      for (const task of today) {
        const [, id] = task.split(':');
        if (id) expect(GAMES.find((game) => game.id === id)).toBeDefined();
        expect(task).not.toMatch(/visit|gift|water/); // no family, nothing planted
      }
    }
    expect(seen.size).toBeGreaterThan(stage === 'baby' ? 4 : 8);
  }
});

it('pays for each task once, and extra for all three', () => {
  const { app, press, wait } = play({ ...tasks('win:jump', 'meal', 'garden'), coins: 0 });
  app.did('sauna');
  expect(app.save.coins).toBe(0);
  press('ABB');
  press('B');
  expect(app.save.coins).toBe(DAILY_COINS);
  expect(app.describe()).toContain('TASK DONE! +3');
  wait(4000);
  expect(app.describe()).not.toContain('TASK DONE');
  app.did('meal');
  app.recordScore('jump', 2, false);
  expect(app.save.coins).toBe(DAILY_COINS);
  app.recordScore('jump', 9, true);
  app.did('garden');
  expect(app.save.coins).toBe(3 * DAILY_COINS + DAILY_BONUS);
  openMore(app, () => app.home());
  expect(app.describe()).toContain('TASKS 3/3');
  press('B');
  expect(app.describe()).toContain("TODAY'S TASKS: WIN: JUMP (done), SERVE A MEAL (done), PLAY IN THE GARDEN (done)");
});

it('counts an endless round as its game, and starts afresh the next day', () => {
  const { app, later } = play(tasks('win:rps', 'meal', 'garden'));
  app.recordScore('rps-streak', 4, true);
  expect(app.save.daily.done).toEqual(['win:rps']);
  later(1);
  expect(app.save.daily).toMatchObject({ day: dayOf(JUNE) + 1, done: [] });
  expect(app.save.daily.tasks).toHaveLength(3);
});

it('asks nothing of an egg or of a pet on holiday', () => {
  const egg = play({}, { stage: 'egg', ageMinutes: 0, form: null });
  egg.wait(200);
  expect(egg.app.save.daily.tasks).toEqual([]);
  const away = play({ holiday: JUNE });
  away.wait(200);
  expect(away.app.save.daily.tasks).toEqual([]);
  openMore(away.app, () => away.app.home());
  away.press('B');
  expect(away.app.describe()).toContain('NOTHING TO DO NOW');
});

// --- Photos ---

const photo = (changes: Partial<Photo> = {}): Photo => ({
  kind: 'party', day: 20_000, generation: 1, guests: [], pet: posing({ ...newSave(0).pet, name: 'LUNA', stage: 'adult', form: 'good', worn: ['crown'] }), ...changes,
});

it('takes a photo of hatching and growing, and names it afterwards', () => {
  const { app, state, wait } = play({ photos: [] }, { name: '', stage: 'egg', ageMinutes: 0, form: null });
  state.now += 6 * 60_000;
  wait(100);
  expect(app.save.photos).toMatchObject([{ kind: 'hatch', pet: { stage: 'baby', name: '' } }]);
  app.rename('MÖYKKY');
  expect(app.save.photos[0]!.pet.name).toBe('MÖYKKY');
  expect(app.pet.name).toBe('MÖYKKY');
  wait(8000);
  state.now += 130 * 60_000;
  wait(100);
  expect(app.save.photos.map((p) => p.kind)).toEqual(['hatch', 'grow']);
});

it('keeps photos through pets, backups and nonsense', () => {
  const photos = [photo({ kind: 'grow' }), photo({ kind: 'weekend', thing: 'snowman', guests: [photo().pet] })];
  const save = { ...newSave(5), photos };
  expect(fromCode(toCode(save))).toEqual(save);
  const { pet } = photo();
  const bad = [null, 7, { ...photo(), kind: 'selfie' }, { ...photo(), pet: null }, { ...photo(), pet: { ...pet, stage: 'dead' } }, { ...photo(), pet: { ...pet, name: '🐣' } }, { ...photo(), kind: 'weekend', thing: 'rocket' }, { ...photo(), guests: 3 }];
  expect(parseSave(JSON.stringify({ ...newSave(0), photos: [...bad, photo()] }))!.photos).toEqual([photo()]);
  expect(parseSave(JSON.stringify({ ...newSave(0), photos: 'x' }))!.photos).toEqual([]);
});

it('leaves eggs and graves out of the picture', () => {
  const { app } = play();
  const egg = { ...app.pet, stage: 'egg' as const, form: null };
  app.photograph('party', [egg, app.pet]);
  expect(app.save.photos).toMatchObject([{ kind: 'party', guests: [{ name: 'LUNA', stage: 'adult' }] }]);
  app.setPet({ ...app.pet, stage: 'dead' });
  app.photograph('duel');
  expect(app.save.photos).toHaveLength(1);
});

it('makes room by letting go of the most ordinary first', () => {
  let photos: Photo[] = [photo({ kind: 'hatch', day: 1 }), photo({ day: 2 })];
  for (let i = 3; i <= 40; i++) photos = addPhoto(photos, photo({ kind: 'grow', day: i }));
  expect(photos).toHaveLength(40);
  photos = addPhoto(photos, photo({ kind: 'bestie', day: 41 }));
  expect(photos).toHaveLength(40);
  expect(photos[0]!.kind).toBe('hatch');
  expect(photos.some((p) => p.kind === 'party')).toBe(false);
  photos = addPhoto(photos, photo({ kind: 'party', day: 42 }));
  photos = addPhoto(photos, photo({ kind: 'party', day: 42 }));
  expect(photos.filter((p) => p.kind === 'party')).toHaveLength(1);
});

it('leafs through the album, newest first, and shares a picture', () => {
  const { app, press, shared } = play({ photos: [photo({ kind: 'hatch' }), photo({ kind: 'duel', guests: [{ ...photo().pet, name: 'PULLA' }] })] });
  choose(app, 'more', 'MY PET', 'ALBUM', 'PHOTOS');
  expect(app.describe()).toBe('PHOTOS 1/2: WON A CONTEST LUNA + PULLA, 4.10.2024. A NEXT B SHARE C BACK');
  press('AB');
  expect(shared).toEqual([app.save.photos[0]]);
  press('C');
  expect(app.describe()).toBe('ALBUM menu: PHOTOS 2');
  const none = play();
  choose(none.app, 'more', 'MY PET', 'ALBUM', 'PHOTOS');
  expect(none.app.describe()).toContain('NO PHOTOS YET');
  none.press('B');
  expect(none.shared).toEqual([]);
});

it.each(['fi', 'en'] as const)('draws every kind of photo (%s)', (language) => {
  setLanguage(language);
  const long = { ...photo().pet, name: 'WWWWWWWWWW' };
  for (const kind of PHOTO_KINDS) {
    for (const thing of kind === 'weekend' ? WEEKENDS : [undefined]) {
      const picture = photo({ kind, pet: long, guests: [long, long], ...(thing && { thing }) });
      const s = new Screen();
      drawPhoto(s, picture);
      expect(s.pixels.some(Boolean)).toBe(true);
      drawPhotoCard(s, picture);
      expect(photoStory(picture)).not.toMatch(/undefined/);
    }
  }
});

// --- Something growing ---

it('grows a plant by watering it on different days, and forgives missed ones', () => {
  const { app, press, wait, later } = play({ coins: 10, daily: { day: dayOf(JUNE), tasks: ['water'], done: [] }, home: { owned: [], placed: [], day: dayOf(JUNE) } });
  choose(app, 'more', 'HOME', 'GO OUTSIDE');
  press('B');
  expect(app.describe()).toBe('STRAWBERRY: PRICE 3, YOURS 10. A NEXT  B SOW  C BACK');
  press('B');
  expect(app.save.patch).toEqual({ seed: 'strawberry', growth: 0, day: 0 });
  expect(app.save.coins).toBe(7);
  press('B');
  expect(app.save.daily.done).toEqual(['water']);
  wait(2000);
  press('B');
  expect(app.describe()).toContain('AGAIN TOMORROW');
  press('B');
  later(3);
  press('B');
  wait(2000);
  later(1);
  expect(app.describe()).toContain('WATER ONCE MORE');
  press('B');
  wait(2000);
  expect(app.describe()).toContain('READY TO PICK!');
  const { coins } = app.save;
  press('B');
  expect(app.save).toMatchObject({ patch: null, coins: coins + PLANTS.strawberry.pays });
  expect(app.describe()).toContain('WHAT A HARVEST!');
  press('C');
  expect(app.describe()).toContain('GARDEN');
});

// --- Decorations ---

it('sells decorations only in their season, but they can be used all year', () => {
  const sold = (month: number, day: number) => HOME_ITEMS.filter((item) => seasonOf(item) && onSale(seasonOf(item), new Date(2026, month, day, 12).getTime()));
  expect(sold(11, 24)).toEqual(['lights']);
  expect(sold(3, 5)).toEqual(['eggs']); // Easter Sunday
  expect(sold(4, 1)).toEqual(['streamers']);
  expect(sold(9, 20)).toEqual(['lanterns']);
  expect(sold(6, 5)).toEqual([]);
  const { app, press } = play({ coins: 99, home: { owned: ['lights'], placed: [], day: 0 } });
  const toLights = 'A'.repeat(HOME_ITEMS.indexOf('lights'));
  choose(app, 'more', 'HOME', 'FURNISH');
  press(toLights + 'B');
  expect(app.save.home.placed).toEqual(['lights']);
  press('A');
  expect(app.describe()).toContain('EASTER EGGS 19/21: SOLD AT EASTER');
  press('B');
  expect(app.describe()).toBe('NOT SOLD RIGHT NOW');
  expect(app.save.coins).toBe(99);
});

// --- The quiz ---

it('holds one quiz a week, and pays for it', () => {
  const { app, press, wait, later } = play({ adult: true, coins: 0, life: { day: dayOf(JUNE), month: 0 } });
  const enter = () => { const quiz = new QuizScene(app, () => app.home()); app.go(quiz); return quiz; };
  const quiz = enter();
  press('B');
  for (let i = 0; i < 6; i++) {
    expect(quiz.busy).toBe(true);
    wait(500);
    press('ABC'[quiz.right]!);
    wait(1800);
  }
  expect(quiz.score).toBe(6);
  expect(app.describe()).toMatch(/^YOU WON THE QUIZ! YOU 6, TUULA \d, RESKA \d\. \+21 COINS/);
  expect(app.save.coins).toBe(21);
  wait(1000);
  press('B');
  enter();
  press('B');
  expect(app.describe()).toBe('NEW QUIZ ON MONDAY');
  press('B');
  later(7);
  const slow = enter();
  press('B');
  wait(6 * 32_000); // falls asleep at the table
  expect(slow.busy).toBe(false);
  expect(slow.score).toBe(0);
});

// --- The introduction ---

it('introduces the game page by page, and can be read again', () => {
  const { app, press } = play();
  let done = 0;
  app.go(new IntroScene(app, () => { done++; app.home(); }));
  expect(app.save.introduced).toBe(false);
  press('B');
  press('A');
  expect(app.describe()).toContain('WELCOME!');
  press('BBBB');
  expect(app.describe()).toContain('HAVE FUN TOGETHER');
  expect(done).toBe(0);
  press('B');
  expect(done).toBe(1);
  expect(app.save.introduced).toBe(true);
  choose(app, 'more', 'SETTINGS', 'HOW TO PLAY');
  expect(app.describe()).toContain('WELCOME!');
  press('C');
  expect(app.describe()).toBe('SETTINGS menu: HOW TO PLAY');
});

it('says nothing in the introduction that would make anyone want to be older', () => {
  for (const { intro, whatsNew, daily, photos, weekend, patch, year, contest, feast, tricks, story, circus, hunt, garden } of Object.values(MESSAGES)) {
    const say = (value: unknown): string => typeof value === 'function' ? '' : typeof value === 'object' && value !== null ? Object.values(value).map(say).join(' ') : String(value);
    expect([intro, whatsNew, daily, photos, weekend, patch, year, contest, feast, tricks, story, circus, hunt, garden].map(say).join(' ')).not.toMatch(/IKÄ(SI|RAJA)|18|AIKUISILLE|BAARI|TIETOVISA|OLUT|\bVIINI|ADULTS|\bBAR\b|QUIZ|BEER|WINE/);
  }
});

it('tells of what is new after an update, once, and starts from the present', () => {
  const { app, press, wait } = play();
  app.update({ introduced: true });
  wait(100);
  expect(app.scene.constructor.name).toBe('HomeScene'); // a new player has nothing to catch up on
  app.update({ caughtUp: 0 });
  wait(100);
  expect(app.describe()).toBe('NEW IN THE GAME! 13 NEW THINGS. B NEXT  C SKIP');
  press('C'); // a leftover tap
  wait(1000);
  press('C'); // opens at once
  expect(app.save.caughtUp).toBe(0);
  press('B');
  expect(app.describe()).toMatch(/^THE FAMILY CIRCUS\. .* FAMILY > SHARED YARD\. B NEXT/);
  press('BA');
  expect(app.describe()).toContain('THE FAMILY CIRCUS');
  press('BBBBBBBBBBBB');
  expect(app.describe()).toContain('A BACK  B TO THE GAME');
  press('B');
  expect(app.save.caughtUp).toBe(LATEST_NEWS);
  wait(100);
  expect(app.scene.constructor.name).toBe('HomeScene');
  // Whoever missed only the latest gets only that.
  app.update({ caughtUp: 4 });
  wait(6000);
  expect(app.describe()).toContain('3 NEW THINGS');
  press('C');
  expect(app.save.caughtUp).toBe(LATEST_NEWS);
  choose(app, 'more', 'SETTINGS', "WHAT'S NEW");
  wait(6000);
  expect(app.describe()).toContain('13 NEW THINGS');
  press('C');
  expect(app.describe()).toBe("SETTINGS menu: WHAT'S NEW");
});

it('draws every page of what is new, at any moment, also for eggs', () => {
  for (const stage of ['egg', 'adult', 'dead'] as const) {
    const { app } = play({}, { stage });
    const scene = new WhatsNewScene(app, () => {});
    const s = new Screen();
    for (let page = 0; page < 13; page++) {
      for (let i = 0; i < 80; i++) { scene.tick(100); s.clear(); scene.draw(s); }
      expect(s.pixels.some(Boolean)).toBe(true);
      if (page < 12) scene.press('B');
    }
  }
});

it('spares those who already know the game from the introduction', () => {
  const old = (adult: boolean | null) => { const { introduced: _, ...save } = newSave(0); return parseSave(JSON.stringify({ ...save, adult }))!.introduced; };
  expect([old(true), old(false), old(null)]).toEqual([true, true, false]);
});
