import { afterEach, expect, it } from 'vitest';
import { App } from '../src/app/app';
import { VenttiScene } from '../src/app/bar';
import { fromCode, newSave, parseSave, toCode, type Save } from '../src/app/save';
import { seasonalDrink, seasonalFood, seasonAt } from '../src/app/seasons';
import { drawShareCard } from '../src/app/share-card';
import { Screen } from '../src/display/screen';
import { cardOf } from '../src/family/client';
import { DartsSession, DARTS_GOAL, worth } from '../src/games/darts';
import { bankStops, deal, payout, total } from '../src/games/ventti';
import { GAMES } from '../src/games';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import { act, advance, isJittery, needsOf, newEgg, type Pet } from '../src/sim/pet';
import { makeRng } from '../src/sim/rng';

afterEach(() => setLanguage('fi'));
const at = (year: number, month: number, date: number, hour = 12) => new Date(year, month - 1, date, hour).getTime();
/** A Tuesday with nothing special about it. */
const TUESDAY = at(2026, 10, 13, 14);
const HOUR = 3_600_000;
const today = (now: number) => {
  const d = new Date(now);
  return { day: Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000, month: d.getFullYear() * 12 + d.getMonth() };
};

function play(now = TUESDAY, changes: Partial<Save> = {}, pet: Partial<Pet> = {}) {
  const state = { now };
  const save: Save = {
    // Its birthday has been already.
    ...newSave(now, 'en'), surprise: { day: 0, feted: 1 }, adult: true, outfits: ['santa', 'party'], life: today(now), ...changes,
    pet: { ...newEgg(now, 5), name: 'LUNA', stage: 'adult', form: 'good', ageMinutes: 6000, pace: 1, energy: 70, happy: 40, hunger: 60, ...pet },
  };
  const app = new App({ save, now: () => state.now, persist: () => {}, beep: () => {}, bigMoments: () => true });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const rows = (keys: string) => {
    press(keys);
    const found: string[] = [];
    for (let row = app.describe(); !found.includes(row); row = app.describe()) { found.push(row); press('A'); }
    press('CC');
    return found.map((row) => row.replace(/^.* menu: /, ''));
  };
  return { app, state, press, wait, rows };
}

// --- Seasons ---

it('knows the feasts of the year', () => {
  const days: [string | null, ...[number, number, number][]][] = [
    ['newyear', [2026, 12, 30], [2026, 12, 31], [2027, 1, 1]],
    ['valentine', [2027, 2, 13], [2027, 2, 14]],
    // Shrove Tuesday is 47 days before Easter.
    ['shrove', [2027, 2, 7], [2027, 2, 9], [2028, 2, 29], [2026, 2, 17]],
    ['mothers', [2027, 5, 8], [2027, 5, 9], [2026, 5, 10], [2022, 5, 8], [2023, 5, 14]],
    ['halloween', [2026, 10, 28], [2026, 10, 31], [2026, 11, 1]],
    ['fathers', [2026, 11, 8], [2027, 11, 14], [2026, 11, 7]],
    ['independence', [2026, 12, 6]],
    ['easter', [2027, 3, 21], [2027, 3, 28], [2027, 3, 29], [2028, 4, 16], [2038, 4, 25]],
    ['vappu', [2027, 4, 28], [2027, 5, 1], [2027, 5, 2]],
    ['midsummer', [2027, 6, 25], [2027, 6, 26], [2026, 6, 20], [2032, 6, 26]],
    ['crayfish', [2027, 7, 21], [2027, 8, 31]],
    [null, [2026, 12, 5], [2026, 12, 7], [2027, 2, 12], [2027, 2, 15], [2027, 2, 10], [2027, 5, 7], [2027, 5, 10], [2026, 11, 2], [2026, 11, 9], [2026, 12, 24], [2027, 1, 2], [2027, 3, 30], [2027, 5, 3], [2027, 6, 28], [2027, 9, 1]],
  ];
  for (const [season, ...dates] of days) for (const [y, m, d] of dates) expect([y, m, d, seasonAt(at(y, m, d, 0)), seasonAt(at(y, m, d, 23))]).toEqual([y, m, d, season, season]);
  expect(seasonalDrink(at(2026, 12, 24)).word).toBe('glogi');
  expect(seasonalDrink(at(2026, 12, 31)).word).toBe('sparkling');
  expect(seasonalFood(TUESDAY)).toBeNull();
  expect(seasonalFood(at(2026, 12, 24))!.word).toBe('gingerbread');
  expect(seasonalFood(at(2026, 12, 31))!.word).toBe('hotdog');
});

it('serves the food of the season to everyone, and its drink to adults', () => {
  const vappu = at(2027, 5, 1);
  expect(play(vappu, { adult: false }).rows('AB')).toEqual(['MEAL', 'SNACK', 'DOUGHNUT']);
  expect(play(vappu).rows('AB')).toEqual(['MEAL', 'SNACK', 'DOUGHNUT', 'CHOCOLATE', 'SPARKLING WINE', 'COFFEE']);
  const { app, press } = play(vappu, { adult: false }, { stage: 'baby', form: null, ageMinutes: 100 });
  press('ABAAB');
  expect(app.describe()).toBe('Eating.');
  expect(app.pet).toMatchObject({ hunger: 75, happy: 52, health: 100, snacks: 0 });
});

// --- Coffee and other facts of life ---

it('perks up with coffee, and shakes with too much of it', () => {
  const pet = play().app.pet;
  const one = act(pet, 'coffee').pet;
  expect(one).toMatchObject({ energy: 85, caffeine: 30 });
  const three = act(act(one, 'coffee').pet, 'coffee').pet;
  expect(isJittery(three)).toBe(true);
  expect(act({ ...three, energy: 40 }, 'sleep').refused).toBe('NOT SLEEPY');
  const later = advance(three, three.lastTick + 3 * HOUR);
  expect(act({ ...later, energy: 40 }, 'sleep').refused).toBeNull();
  expect(advance(three, three.lastTick + 9 * HOUR).caffeine).toBe(0);
  expect(act({ ...pet, stage: 'teen' }, 'coffee').refused).toBe('TOO YOUNG');
  // It still sleeps at night.
  expect(advance({ ...three, lastTick: at(2026, 10, 13, 21) }, at(2026, 10, 13, 23)).sleep).toBe('night');
});

it('wakes up to a Monday once, and only adults do', () => {
  const sunday = at(2026, 10, 11, 9);
  const monday = at(2026, 10, 12, 9);
  const game = play(monday, { life: today(sunday) });
  game.wait(1000);
  expect(game.app.describe()).toBe('MONDAY. AGAIN. B COFFEE  C NO THANKS');
  game.press('B');
  game.wait(2700);
  expect(game.app.pet.caffeine).toBeCloseTo(30, 0);
  game.wait(3000);
  expect(game.app.describe()).toContain('Your adult LUNA');
  for (const { app, wait } of [play(monday, { life: today(sunday), adult: false }), play(at(2026, 10, 12, 15), { life: today(sunday) }), play(TUESDAY, { life: today(sunday) })]) {
    wait(1000);
    expect(app.describe()).toContain('Your adult LUNA');
  }
});

it('leaves the first day alone, so that answering the age question changes nothing one can see', () => {
  const now = at(2026, 12, 14, 9); // a Monday in the month of refunds
  const looks = (adult: boolean) => {
    const { app, wait } = play(now, { adult: null, life: { day: 0, month: 0 } }, { ageMinutes: 9000 });
    app.setAdult(adult);
    wait(3000);
    return [app.describe(), app.save.coins];
  };
  expect(looks(true)).toEqual(looks(false));
});

it('taxes the first of the month, and refunds in December', () => {
  const visit = (now: number, coins: number) => {
    const { app, wait, press } = play(now, { coins, life: today(now - 40 * 24 * HOUR) });
    wait(1000);
    const said = app.describe();
    press('A');
    wait(100);
    return [said, app.save.coins, app.describe().includes('Your adult')];
  };
  expect(visit(TUESDAY, 100)).toEqual(['TAXES: -20 COINS', 80, true]);
  expect(visit(at(2026, 12, 8), 100)).toEqual(['TAX REFUND: +10 COINS', 110, true]);
  expect(visit(TUESDAY, 4)[1]).toBe(4);
});

it('has a midlife crisis until it gets what it wants', () => {
  const yesterday = today(TUESDAY - 24 * HOUR);
  const old = { ageMinutes: 7 * 1440 };
  const poor = play(TUESDAY, { life: yesterday, coins: 29 }, old);
  poor.wait(1000);
  expect(poor.app.describe()).toContain('MIDLIFE CRISIS! NEEDS A GUITAR. PRICE 30, YOURS 29.');
  poor.press('B');
  expect(poor.app.describe()).toBe('NOT ENOUGH COINS');
  poor.press('CC');
  expect(poor.app.describe()).toBe('MAYBE TOMORROW');
  poor.wait(4000);
  expect(poor.app.describe()).toContain('Your adult LUNA'); // once a day is enough

  for (const generation of [1, 2, 3]) {
    const rich = play(TUESDAY, { life: yesterday, coins: 50, generation, surprise: { day: today(TUESDAY).day, feted: generation } }, old);
    rich.wait(1000);
    rich.press('B');
    expect(rich.app.save).toMatchObject({ coins: 20, pet: { happy: 80, toy: 1 + (generation % 3) } });
    rich.wait(60_000); // rides about at home, too
    expect(rich.app.describe()).toContain('Your adult LUNA');
    rich.state.now += 24 * HOUR;
    rich.app.setPet({ ...rich.app.pet, lastTick: rich.state.now });
    rich.app.update({ surprise: { ...rich.app.save.surprise, day: rich.app.today } });
    rich.wait(1000);
    expect(rich.app.describe()).toContain('Your adult LUNA');
  }
  const young = play(TUESDAY, { life: yesterday });
  young.wait(1000);
  expect(young.app.describe()).toContain('Your adult LUNA');
});

// --- The bar ---

it('opens the bar to adults with a grown-up pet only', () => {
  expect(play().rows('AAB')).toContain('BAR');
  for (const game of [play(TUESDAY, { adult: false }), play(TUESDAY, { adult: null }), play(TUESDAY, {}, { stage: 'teen', form: null })]) expect(game.rows('AAB')).not.toContain('BAR');
  expect(play().rows('AAB' + 'A'.repeat(GAMES.length) + 'B')).toEqual(['DARTS 0', 'VENTTI', 'BEER 3', 'PUB QUIZ']);
});

it('sells beer for coins', () => {
  const { app, press, wait } = play(TUESDAY, { coins: 4 });
  press('AAB' + 'A'.repeat(GAMES.length) + 'B' + 'AAB');
  wait(2700);
  expect(app.save).toMatchObject({ coins: 1, pet: { drunk: expect.closeTo(30, 0) } });
  press('A');
  press('B');
  expect(app.describe()).toBe('NOT ENOUGH COINS');
  expect(app.save.coins).toBe(1);
});

it('scores darts by the ring, pays for a win, and ends by itself', () => {
  expect([[0, 0], [5, 0], [0, -12], [15, 15], [28, 28]].map(([x, y]) => worth(x!, y!))).toEqual([50, 25, 15, 5, 0]);
  const pet = play().app.pet;
  const session = (drunk: number, seed: number) => new DartsSession({ rng: makeRng(seed), beep: () => {}, pet: { ...pet, drunk } });
  const idle = session(0, 1);
  for (let ms = 0; ms < 120_000 && !idle.result; ms += 16) idle.tick(16);
  expect(idle.result).not.toBeNull();
  // Someone who stops close to the middle, but not exactly.
  const careful = (drunk: number) => {
    let sum = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const game = session(drunk, seed);
      const limit = makeRng(seed + 99);
      let near = 2 + limit() * 7;
      for (let ms = 0; ms < 120_000 && !game.result; ms += 16) {
        game.tick(16);
        if (Math.abs(game.aim) < near) { game.press(); near = 2 + limit() * 7; }
      }
      sum += game.result!.score;
    }
    return sum / 60;
  };
  expect(careful(0)).toBeGreaterThan(DARTS_GOAL);
  expect(careful(70)).toBeLessThan(careful(0) * 0.8);

  const { app, press, wait } = play();
  press('AAB' + 'A'.repeat(GAMES.length) + 'B' + 'B');
  expect(app.describe()).toContain('DARTS.');
  press('B');
  for (let ms = 0; ms < 120_000 && app.scene.busy; ms += 50) {
    const { session: game } = app.scene as unknown as { session?: DartsSession };
    if (game && Math.abs(game.aim) < 3) press('A');
    wait(50);
  }
  expect(app.save.highScores.darts).toBeGreaterThanOrEqual(DARTS_GOAL);
  expect(app.save.coins).toBe(25);
});

it('counts ventti hands right', () => {
  expect([[1, 7], [1, 1], [1, 1, 6], [13, 1], [13, 13], [1, 13, 7]].map(total)).toEqual([21, 15, 21, 14, 26, 21]);
  expect(payout([10, 11], [10, 10])).toBe(3);
  expect(payout([10, 10], [12, 7])).toBe(2);
  expect(payout([10, 10], [10, 10])).toBe(0); // the bank wins ties
  expect(payout([13, 13], [13, 13])).toBe(0);
  expect(payout([4, 5], [13, 13])).toBe(2);
});

it('gives the bank a small edge, unless it has been drinking', () => {
  const average = (drunk: boolean) => {
    let best = 0;
    for (const stay of [13, 14, 15, 16, 17]) {
      const rng = makeRng(stay);
      let back = 0;
      const hands = 40_000;
      for (let i = 0; i < hands; i++) {
        const mine = [deal(rng), deal(rng)];
        while (total(mine) < stay) mine.push(deal(rng));
        const bank = [deal(rng)];
        if (total(mine) <= 21) while (total(bank) < bankStops(drunk)) bank.push(deal(rng));
        back += payout(mine, bank);
      }
      best = Math.max(best, back / hands);
    }
    return best;
  };
  const [sober, drunk] = [average(false), average(true)];
  expect(sober).toBeGreaterThan(0.85);
  expect(sober).toBeLessThan(1);
  expect(drunk).toBeGreaterThan(sober);
});

it('plays ventti for coins, never for more than there are', () => {
  for (let seed = 1; seed < 60; seed++) {
    const { app, wait } = play(TUESDAY, { coins: 7 });
    let left = false;
    const table = new VenttiScene(app, () => { left = true; }, makeRng(seed));
    app.go(table);
    app.press('A'); // ten, of which there are only seven
    expect(app.describe()).toContain('BET 7');
    app.press('B');
    expect(app.save.coins).toBeLessThanOrEqual(21);
    if (table.busy) app.press('B');
    wait(8000);
    const mine = payout(table.mine, table.bank) * 7;
    expect(app.save.coins).toBe(mine);
    app.press('A');
    app.press('B');
    if (mine === 0) expect(app.describe()).toBe('NOT ENOUGH COINS');
    else continue;
    app.press('A');
    app.press('C');
    expect(left).toBe(true);
  }
});

// --- Privacy ---

it('keeps adult life on the phone, and off the phones of children', () => {
  const { app } = play(TUESDAY, { coins: 77, highScores: { darts: 120 } }, { caffeine: 90, toy: 2, drunk: 30 });
  expect(parseSave(JSON.stringify(app.save))).toEqual(app.save);
  expect(fromCode(toCode(app.save))).toEqual(app.save);
  for (const sent of [cardOf(app.save), needsOf(app.pet)]) for (const key of ['caffeine', 'toy', 'coins', 'adult']) expect(sent).not.toHaveProperty(key);
  // The picture to share says nothing about darts.
  const picture = (highScores: Record<string, number>) => {
    const s = new Screen();
    drawShareCard(s, { ...app.save, highScores });
    return s.pixels.join('');
  };
  expect(picture({ darts: 120 })).toBe(picture({}));
  const child = play(TUESDAY, { adult: false }).app;
  child.restore(app.save);
  expect(child.pet).toMatchObject({ caffeine: 0, toy: 0, drunk: 0 });
  for (const damage of [{ coins: -5 }, { coins: 'x' }, { life: null }, { life: { day: 'x' } }]) expect(parseSave(JSON.stringify({ ...app.save, ...damage }))).not.toBeNull();
});
