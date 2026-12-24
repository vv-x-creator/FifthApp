import { afterEach, beforeEach, expect, it } from 'vitest';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { App } from '../src/app/app';
import { newSave, parseSave, type Save } from '../src/app/save';
import { Screen } from '../src/display/screen';
import { FamilyClient } from '../src/family/client';
import type { Button } from '../src/games/types';
import { setLanguage } from '../src/i18n';
import { CARE_MIN_HEALTH } from '../src/sim/config';
import { act, advanceInCare, newEgg, type Pet } from '../src/sim/pet';
import { choose } from './menu';

const NOON = new Date(2026, 5, 3, 12).getTime();
const HOUR = 3_600_000;
/** A pet that stays well for the first hours. */
const SEED = 5;
const DAY = 24 * HOUR;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });
afterEach(() => setLanguage('fi'));

function phone(name: string, changes: Partial<Pet> = {}, given?: Save, files = new Map<string, string>()) {
  const save = { ...given ?? { ...newSave(NOON, 'en'), outfits: ['shades' as const, 'chef' as const] }, cups: { told: 1e6, seen: 1e6 }, contests: { told: 1e6, seen: 1e6 } };
  if (!given) save.pet = { ...save.pet, name, stage: 'child', ageMinutes: 1000, pace: 1, happy: 60, hunger: 60, energy: 90, seed: SEED, ...changes };
  const net = { up: true };
  const app = new App({ save, now: () => clock, persist: (s) => { files.set('save', JSON.stringify(s)); }, beep: () => {} });
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    return handle(new Request(url, options), env, clock);
  }) as typeof fetch;
  const family = app.family = new FamilyClient(app, 'https://x.test', store, 'view', send);
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  return { app, family, net, wait, press, files };
}
type Phone = ReturnType<typeof phone>;
const settle = () => new Promise((done) => setTimeout(done, 60));

async function twoPhones(changes: Partial<Pet> = {}): Promise<[Phone, Phone]> {
  const [a, b] = [phone('LUNA', changes), phone('PULLA')];
  await a.family.join('Äiti', null);
  await b.family.join('Ville', a.family.code);
  await a.family.sync();
  return [a, b];
}
const ask = async (p: Phone) => {
  choose(p.app, 'more', 'MY PET', 'PET SITTING');
  p.press('BB');
  p.wait(2300);
  await settle();
};
/** Ville says yes, and is taken straight to the guest. */
const accept = async (p: Phone) => {
  await p.family.sync();
  p.wait(1000);
  p.press('B');
  await settle();
};
const fetchHome = async (p: Phone) => {
  p.press('BB');
  await settle();
};
/** Time goes by, with the relative's own pet looked after. */
const pass = (ms: number, ...others: Phone[]) => {
  clock += ms;
  for (const { app } of others) app.setPet({ ...app.pet, lastTick: clock, hunger: 80, happy: 80, hygiene: 90, health: 100, sick: false, tantrum: 0 });
};

it('goes to a relative, is cared for, and comes home fed', async () => {
  const [a, b] = await twoPhones();
  await ask(a);
  expect(a.app.describe()).toBe('LUNA is staying with VILLE. WAITING FOR ANSWER. B: fetch it home.');
  const left = a.app.pet;
  await b.family.sync();
  b.wait(100);
  expect(b.app.describe()).toBe('ÄITI ASKS: CAN YOU LOOK AFTER ME? LUNA. B YES  C NOT NOW');
  await accept(b);
  expect(b.app.describe()).toContain("Looking after LUNA, ÄITI's pet.");
  pass(2 * HOUR, b);
  b.wait(50);
  b.press('B'); // feed
  expect(b.app.describe()).toBe('Eating.');
  b.wait(2200);
  b.press('AB'); // play
  b.wait(2700);
  await settle();
  expect(b.family.guests[0]!.log).toEqual({ meal: 1, play: 1, clean: 0, medicine: 0 });
  await a.family.sync();
  a.wait(50);
  expect(a.app.describe()).toContain('CARED FOR 2 TIMES');
  expect(a.app.pet).toEqual(left); // untouched until it's home

  await fetchHome(a);
  expect(a.app.describe()).toBe('HOME AGAIN!');
  expect(a.app.save).toMatchObject({ holiday: null, stay: null });
  const { pet } = a.app;
  expect(pet.hunger).toBeCloseTo(60 - 24 + 35 - 6, 0);
  const { ageMinutes, stage, seed: _seed, careTotal, careMinutes, wins, snacks, discipline, name } = left;
  expect(pet).toMatchObject({ ageMinutes, stage, careTotal, careMinutes, wins, snacks, discipline, name });
  a.wait(3100);
  expect(a.app.describe()).toBe('VILLE TOOK CARE: FED 1, PLAYED 1');
  a.wait(600);
  a.press('A');
  expect(a.app.describe()).toContain('Your child LUNA');

  await b.family.sync();
  b.wait(100);
  expect(b.app.describe()).toBe('ÄITI: THANKS FOR THE CARE!');
  expect(b.app.save.cared).toBe(true);
  b.wait(1000);
  b.press('A');
  await settle();
  b.wait(500);
  expect(b.app.describe()).toContain('Your child PULLA'); // thanked once
  expect(b.app.save.family).toMatchObject({ guests: {}, stays: [] });
});

it('can neither die, age nor grow in care, even if forgotten', async () => {
  const [a, b] = await twoPhones({ stage: 'teen', teenForm: 'tidy', ageMinutes: 5700, health: 40, sick: true });
  await ask(a);
  await accept(b);
  pass(30 * DAY, b);
  await fetchHome(a);
  expect(a.app.pet).toMatchObject({ stage: 'teen', ageMinutes: 5700, hunger: 0, health: CARE_MIN_HEALTH, causeOfDeath: null });
  a.wait(5000);
  expect(a.app.describe()).toContain('Your teen LUNA');
  // A pet that arrives weaker than that is made no weaker, and gets no gift of health.
  const weak: Pet = { ...newEgg(NOON, 1), stage: 'adult', form: 'ok', hunger: 0, sick: true, health: 12 };
  expect(advanceInCare(weak, NOON + 5 * DAY).health).toBe(12);
});

it('waits safely with its time standing still until someone says yes', async () => {
  const [a, b] = await twoPhones({ hunger: 5 });
  await ask(a);
  pass(20 * DAY, b);
  await accept(b);
  expect(b.family.guests[0]!.pet.hunger).toBeCloseTo(5, 0);
});

it('comes home as it left without a connection, and the relative hears about it later', async () => {
  const [a, b] = await twoPhones();
  await ask(a);
  await accept(b);
  pass(3 * HOUR, b);
  a.net.up = false;
  const { hunger } = a.app.pet;
  await fetchHome(a);
  expect(a.app.describe()).toBe('HOME AGAIN!');
  expect(a.app.pet.hunger).toBe(hunger);
  a.wait(4000);
  expect(a.app.describe()).toContain('Your child LUNA');
  a.net.up = true;
  await a.family.sync();
  await b.family.sync();
  expect(b.family.guests).toEqual([]);
  b.wait(100);
  expect(b.app.describe()).toContain('THANKS');
  expect(b.app.save.cared).toBe(false); // nothing had been done yet
});

it('takes no for an answer, and lets the relative send it home early', async () => {
  const [a, b] = await twoPhones();
  await ask(a);
  await b.family.sync();
  b.wait(1000);
  b.press('C');
  await settle();
  b.wait(200);
  expect(b.app.describe()).toContain('Your child PULLA');
  await a.family.sync();
  expect(a.app.describe()).toContain('NOT POSSIBLE NOW');
  await fetchHome(a);
  a.wait(4000);

  await ask(a);
  await accept(b);
  pass(HOUR, b);
  b.press('AAAAB' + 'B');
  expect(b.app.describe()).toBe('ON ITS WAY HOME');
  await settle();
  expect(b.family.guests).toEqual([]);
  pass(10 * DAY, b);
  await a.family.sync();
  expect(a.app.describe()).toContain('READY TO COME HOME');
  await fetchHome(a);
  expect(a.app.pet.hunger).toBeCloseTo(60 - 12, 0); // no worse for the ten days since
});

it('keeps care given offline, and survives closing the game', async () => {
  const [a, b] = await twoPhones();
  await ask(a);
  await accept(b);
  pass(2 * HOUR, b);
  b.net.up = false;
  b.press('B');
  await settle();
  const again = phone('', {}, parseSave(b.files.get('save')!)!, b.files);
  expect(again.family.guests[0]).toMatchObject({ log: { meal: 1 }, nick: 'ÄITI', pet: { name: 'LUNA' } });
  expect(again.family.guests[0]!.pet).toEqual(b.family.guests[0]!.pet);
  await again.family.sync();
  const before = a.files.get('save')!;
  // The owner's side is remembered as well.
  const owner = phone('', {}, parseSave(before)!, a.files);
  owner.wait(50);
  expect(owner.app.describe()).toContain('LUNA is staying with VILLE');
  await fetchHome(owner);
  expect(owner.app.pet.hunger).toBeGreaterThan(65);
});

it('shows the guest first in the menu, and leaves the rest working', async () => {
  const [a, b] = await twoPhones();
  await ask(a);
  await accept(b);
  b.press('C');
  b.press('AAAAAAAAB');
  expect(b.app.describe()).toContain('CARE: LUNA');
  b.press('B');
  expect(b.app.describe()).toContain('Looking after LUNA');
  b.press('C' + 'AAAAA' + 'B'); // settings, one further down
  expect(b.app.describe()).toContain('SETTINGS');
  b.press('C');
  expect(b.app.describe()).toContain('SETTINGS');
});

it('is lost to neither side when someone leaves the family', async () => {
  const [a, b] = await twoPhones();
  await ask(a);
  await accept(b);
  await a.family.leave();
  a.wait(50);
  expect(a.app.describe()).toContain('LUNA is staying with VILLE');
  await fetchHome(a);
  expect(a.app.describe()).toBe('HOME AGAIN!');
  await b.family.sync();
  expect(b.family.guests).toEqual([]);
});

it('offers nothing it cannot keep with an older server or a damaged save', async () => {
  const [a] = await twoPhones();
  const { stays: _s, ...old } = a.family.view!;
  a.family.view = old;
  expect([a.family.guests, a.family.asking, a.family.leaving, a.family.knowsStays]).toEqual([[], [], [], false]);
  const save = a.app.save;
  const damaged = { ...save, holiday: null, stay: { id: 'stay-0001', nick: 'X' }, family: { ...save.family, stays: [{ kind: 'eat' }], guests: { x: { needs: 5 }, y: null } } };
  expect(parseSave(JSON.stringify(damaged))).toMatchObject({ stay: null, family: { stays: [], guests: {} } });
});

it('behaves in care as at home, apart from ageing', () => {
  const pet: Pet = { ...newEgg(NOON, 3), stage: 'adult', form: 'ok', hunger: 80 };
  const later = advanceInCare(pet, NOON + 5 * HOUR);
  expect(later.hunger).toBeCloseTo(40, 0);
  expect(act(later, 'meal').refused).toBeNull();
  expect(advanceInCare(pet, new Date(2026, 5, 4, 7).getTime()).sleep).toBe('night');
  // Looking in between changes nothing.
  let steps = pet;
  for (let i = 1; i <= 50; i++) steps = advanceInCare(steps, NOON + i * 6 * 60_000);
  expect(steps).toEqual(later);
});
