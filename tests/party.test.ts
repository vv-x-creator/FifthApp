import { afterEach, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { fromCode, newSave, parseSave, toCode, type Save } from '../src/app/save';
import { sway } from '../src/display/dizzy';
import { Screen } from '../src/display/screen';
import { cardOf } from '../src/family/client';
import type { Button } from '../src/games/types';
import { MESSAGES, setLanguage } from '../src/i18n';
import { act, advance, drunkenness, isHungover, needsOf, newEgg, type Action, type Pet } from '../src/sim/pet';
import { choose } from './menu';

const CHRISTMAS = new Date(2026, 11, 24, 12).getTime();
const SUMMER = new Date(2026, 6, 1, 12).getTime();
const HOUR = 3_600_000;
afterEach(() => setLanguage('fi'));

const grown = (changes: Partial<Pet> = {}, now = CHRISTMAS): Pet =>
  ({ ...newEgg(now, 5), name: 'LUNA', stage: 'adult', form: 'good', ageMinutes: 7000, pace: 1, energy: 100, happy: 40, hunger: 60, ...changes });
const doAll = (pet: Pet, ...actions: Action[]) => actions.reduce((p, action) => act(p, action).pet, pet);
const later = (pet: Pet, hours: number) => advance(pet, pet.lastTick + hours * HOUR);

function play(changes: Partial<Save> = {}, pet: Partial<Pet> = {}, now = CHRISTMAS, bigMoments = false) {
  const state = { now, asked: 0 };
  const save: Save = { ...newSave(now, 'en'), adult: true, outfits: ['santa'], ...changes, pet: grown(pet, now) };
  const app = new App({ save, now: () => state.now, persist: () => {}, beep: () => {}, openAge: () => { state.asked++; }, bigMoments: () => bigMoments });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const menu = () => {
    press('CAB');
    const rows: string[] = [];
    for (let row = app.describe(); !rows.includes(row); row = app.describe()) { rows.push(row); press('A'); }
    press('CC');
    return rows.map((row) => row.replace('FEED menu: ', ''));
  };
  return { app, state, press, wait, menu };
}

it('offers treats in adult mode only, and drinks to grown-ups only', () => {
  expect(play({ adult: null }).menu()).toEqual(['MEAL', 'SNACK', 'GINGERBREAD']);
  expect(play({ adult: false }).menu()).toEqual(['MEAL', 'SNACK', 'GINGERBREAD']);
  expect(play().menu()).toEqual(['MEAL', 'SNACK', 'GINGERBREAD', 'CHOCOLATE', 'MULLED WINE', 'COFFEE']);
  expect(play({}, {}, SUMMER).menu()).toEqual(['MEAL', 'SNACK', 'CHOCOLATE', 'WINE', 'COFFEE']);
  expect(play({}, { stage: 'teen', form: null, teenForm: 'wild', ageMinutes: 4000 }).menu()).toEqual(['MEAL', 'SNACK', 'GINGERBREAD', 'CHOCOLATE']);
  expect(play({}, { hangover: 60 }).menu()).toContain('WATER');
  expect(play({}, { stage: 'egg', form: null }).menu()).toEqual(['MEAL', 'SNACK']);
  for (const stage of ['baby', 'child', 'teen'] as const) expect(act(grown({ stage }), 'drink').refused).toBe('TOO YOUNG');
});

it('gets jollier, then drunk, then falls asleep, and sobers up by itself', () => {
  const one = doAll(grown(), 'drink');
  expect([drunkenness(one), one.happy, one.hangover]).toEqual(['tipsy', 55, 0]);
  expect(drunkenness(later(one, 2))).toBe('sober');
  const two = doAll(one, 'drink');
  expect(drunkenness(two)).toBe('drunk');
  const three = doAll(two, 'drink');
  expect([drunkenness(three), three.sleep]).toEqual(['out', 'nap']);
  expect(act(three, 'sleep').refused).toBe('OUT COLD');
  expect(act(three, 'drink').refused).toBe('ASLEEP');
  expect(later(three, 1).sleep).toBe('nap'); // even with full energy
  expect(later(three, 5)).toMatchObject({ drunk: 0, sleep: 'awake' });
});

it('has a hangover the next morning, which water and food shorten', () => {
  const evening = grown({ lastTick: new Date(2026, 11, 24, 20).getTime() });
  const party = doAll(evening, 'drink', 'drink');
  const morning = later(party, 12.5); // half past eight
  expect(isHungover(morning)).toBe(true);
  expect(isHungover(party)).toBe(false);
  expect(isHungover(doAll({ ...morning, hunger: 20 }, 'water', 'water', 'meal'))).toBe(false);
  expect(isHungover(later(morning, 3))).toBe(false);
  expect(isHungover(later(doAll(evening, 'drink'), 12.5))).toBe(false);
});

it('stands one piece of chocolate, but more and more seldom the next', () => {
  const sickAfter = (pieces: number) => {
    let sick = 0;
    for (let seed = 1; seed <= 400; seed++) if (doAll(grown({ seed: seed * 7919 }), ...Array<Action>(pieces).fill('chocolate')).sick) sick++;
    return sick / 400;
  };
  expect(sickAfter(1)).toBe(0);
  expect(sickAfter(2)).toBeGreaterThan(0.15);
  expect(sickAfter(2)).toBeLessThan(0.35);
  expect(sickAfter(3)).toBeGreaterThan(sickAfter(2));
  expect(sickAfter(5)).toBe(1);
  expect(later(doAll(grown(), 'chocolate'), 9).chocolate).toBe(0);
});

it('never comes to lasting harm from treats', () => {
  // Well fed and entertained, but never cured.
  for (const pet of [grown({ sick: true, upset: 720 }), grown({ drunk: 90, sleep: 'nap', hangover: 360 })]) {
    let now = pet;
    let lowest = 100;
    for (let i = 0; i < 30; i++) {
      now = { ...later(now, 1), hunger: 80, happy: 80, hygiene: 90, poops: 0 };
      lowest = Math.min(lowest, now.health);
    }
    expect(lowest).toBe(100);
    expect(now).toMatchObject({ sick: false, upset: 0, drunk: 0, hangover: 0 });
  }
  expect(doAll(grown({ sick: true, upset: 700 }), 'medicine')).toMatchObject({ sick: false, upset: 0 });
  // An ordinary sickness still needs medicine.
  expect(later(grown({ sick: true, hunger: 100 }), 5).health).toBeLessThan(100);
});

it('lives exactly as before without treats', () => {
  const pet = grown({ energy: 50 });
  const { drunk, hangover, chocolate, upset } = later(pet, 100);
  expect([drunk, hangover, chocolate, upset]).toEqual([0, 0, 0, 0]);
});

it('drinks, staggers and plays too fast', () => {
  const game = play({}, {}, CHRISTMAS, true);
  game.press('AB' + 'AAAA' + 'B');
  expect(game.app.describe()).toBe('Drinking.');
  game.wait(2700);
  expect(game.app.describe()).toBe('FEELING JOLLY');
  game.wait(2000);
  expect(game.app.describe()).toContain('is tipsy');
  expect(game.app.dizziness).toBeGreaterThan(0);
  game.press('C' + 'AB' + 'AAAA' + 'B');
  game.wait(5000);
  expect(game.app.describe()).toContain('is drunk');
  expect(game.menu()).toContain('WATER');
  game.wait(8000);

  // The marker of Stop It moves half as fast again.
  const looks = (pet: Partial<Pet>) => {
    const { app, press, wait } = play({}, pet);
    press('AAB' + 'AAB' + 'B');
    wait(600);
    const s = new Screen();
    app.draw(s);
    return s.pixels.join('');
  };
  expect(looks({ drunk: 60 })).not.toBe(looks({}));
});

it('passes out on the floor, and wakes with a headache', () => {
  const game = play({}, { drunk: 55 });
  game.press('AB' + 'AAAA' + 'B');
  game.wait(2700);
  expect(game.app.describe()).toBe('OUT LIKE A LIGHT');
  game.wait(1700);
  expect(game.app.describe()).toContain('asleep, drunk');
  game.press('CAAAAB');
  expect(game.app.describe()).toBe('OUT COLD');
  game.state.now += 5 * HOUR;
  game.wait(100);
  game.press('AA'); // the message, then the report
  game.wait(4000);
  expect(game.app.describe()).toContain('hungover');
});

it('is settled from the settings, and leaves no trace when turned off', () => {
  const game = play({}, { drunk: 60, hangover: 100, chocolate: 2 });
  choose(game.app, 'more', 'SETTINGS');
  game.press('AAAAA');
  expect(game.app.describe()).toBe('SETTINGS menu: AGE');
  game.press('B');
  expect(game.state.asked).toBe(1);
  expect(game.app.save.adult).toBe(true); // not before an answer
  game.app.setAdult(false);
  expect(game.app.save).toMatchObject({ adult: false, pet: { drunk: 0, hangover: 0, chocolate: 0 } });
});

it('gives children no hint that adults get more', () => {
  const seen = (adult: boolean) => {
    const { app, press } = play({ adult: null });
    const texts: string[] = [];
    const look = () => {
      const s = new Screen();
      app.draw(s);
      texts.push(app.describe(), s.pixels.join(''));
    };
    app.setAdult(adult);
    look();
    choose(app, 'more', 'SETTINGS');
    for (let i = 0; i < 5; i++) { look(); press('A'); }
    return texts;
  };
  expect(seen(false)).toEqual(seen(true));
  for (const { ui, list, notices } of Object.values(MESSAGES)) {
    const words = [ui.ageTitle, ui.ageLabel, ui.ageWhy, ui.ageOk, ui.ageBad, list.age, ...Object.values(notices)].join(' ');
    expect(words).not.toMatch(/18|adult|aikui/i);
  }
});

it('stays on the phone, and out of sight of relatives', () => {
  const { app } = play({}, { drunk: 60, hangover: 100, chocolate: 2, upset: 5 });
  expect(parseSave(JSON.stringify(app.save))).toEqual(app.save);
  expect(fromCode(toCode(app.save))).toEqual(app.save);
  for (const sent of [cardOf(app.save), needsOf(app.pet)]) expect(Object.keys(sent).filter((key) => ['drunk', 'hangover', 'chocolate', 'upset', 'adult'].includes(key))).toEqual([]);
  // A child's phone stays a child's phone whatever backup it is given.
  const child = play({ adult: false }).app;
  child.restore(app.save);
  expect(child.save.adult).toBe(false);
});

it('sways without losing more than the edges, and not for those who want less motion', () => {
  const s = new Screen();
  s.rect(20, 20, 40, 40);
  const ink = () => s.pixels.reduce((sum, p) => sum + p, 0);
  const before = [...s.pixels];
  sway(s, 100, 2.4);
  expect(ink()).toBe(1600);
  expect([...s.pixels]).not.toEqual(before);
  const drawn = (big: boolean) => {
    const { app } = play({}, { drunk: 60 }, CHRISTMAS, big);
    app.tick(50);
    const screen = new Screen();
    app.draw(screen);
    return screen.pixels.join('');
  };
  expect(drawn(true)).not.toBe(drawn(false));
});
