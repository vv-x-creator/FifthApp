import { isWallPost, THEMES } from '../src/family/protocol';
import { afterEach, expect, it } from 'vitest';
import { wrap } from '../src/family/wall-text';
import { App } from '../src/app/app';
import { cleanName, fromCode, newSave, parseSave, readSave, toCode, type Save } from '../src/app/save';
import { drawShareCard, shareText } from '../src/app/share-card';
import { GLYPHS, hasGlyph } from '../src/display/font';
import { countedScore } from '../src/display/moments';
import { Screen } from '../src/display/screen';
import { QUESTIONS } from '../src/app/quiz-questions';
import { GAMES } from '../src/games';
import { MESSAGES, setLanguage, type Language } from '../src/i18n';
import type { StopBarSession } from '../src/games/stop-bar';
import type { Button } from '../src/games/types';
import type { Pet } from '../src/sim/pet';
import { choose } from './menu';

const MIN = 60_000;
const EN = MESSAGES.en;
afterEach(() => setLanguage('fi'));

function setup(changes: Partial<Pet> = {}, language: Language = 'en') {
  const clock = { now: 0 };
  // The clock starts at the turn of the year, when there would be a Santa hat to open.
  const save: Save = { ...newSave(0, language), outfits: ['santa'] };
  let naming = 0;
  save.pet = { ...save.pet, stage: 'teen', ageMinutes: 3 * 1440, pace: 1, ...changes };
  let stored: Save = save;
  const app = new App({ save, now: () => clock.now, persist: (s) => { stored = s; }, beep: () => {}, hourOf: () => 12, openName: () => { naming++; } });
  const press = (keys: string) => { for (const k of keys) app.press(k as Button); };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 16) { app.tick(16); app.draw(new Screen()); } };
  return { app, clock, press, wait, stored: () => stored, naming: () => naming };
}

it('feeds a meal through the menu and saves it', () => {
  const { app, press, wait, stored } = setup({ hunger: 20 });
  press('ABB');
  expect(app.pet.hunger).toBe(55);
  expect(stored().pet.hunger).toBe(55);
  wait(2500);
  expect(app.describe()).toContain('Selected: feed');
});

it('sums up a long absence, but not a short one', () => {
  const { app, clock, press, wait } = setup({ hunger: 40, poopIn: 60 });
  clock.now = 20 * MIN;
  wait(16);
  expect(app.describe()).toContain('Your teen');
  clock.now = 380 * MIN;
  wait(16);
  expect(app.describe()).toMatch(/away, 6H 0M: .*IS HUNGRY.*MADE \d POOP/);
  press('A');
  expect(app.describe()).toContain('Your teen');
});

it('shows growth first and the absence after', () => {
  const { app, clock, wait } = setup({ stage: 'baby', ageMinutes: 1 });
  clock.now = 180 * MIN;
  wait(16);
  expect(app.describe()).toBe('It grew up!');
  wait(8000);
  expect(app.describe()).toContain('While you were away');
});

it('remembers forms and past pets in the album', () => {
  const { app, clock, press, wait } = setup({ stage: 'teen', ageMinutes: 4 * 1440 - 1, careMinutes: 1e6, careTotal: 9e7, discipline: 80 });
  clock.now = MIN;
  wait(16);
  expect(app.save.forms).toEqual(['good']);
  clock.now = 7 * 1440 * MIN;
  wait(16);
  expect(app.save.past).toMatchObject([{ generation: 1, stage: 'adult', form: 'good' }]);
  wait(8000);
  press('B');
  choose(app, 'more', 'MY PET', 'ALBUM', 'CHARACTERS');
  expect(app.describe()).toContain('ALBUM 1/9: ???');
  press('AAA');
  expect(app.describe()).toBe('ALBUM 4/9: HOPPER, CARE AND MANNERS');
  press('AAAAAA');
  expect(app.describe()).toContain('PAST PET NO.1: HOPPER');
  wait(16);
  press('A');
  expect(app.describe()).toContain('ALBUM 1/9');
});

it('changes sound and shell from the menu', () => {
  const { app, press, stored } = setup();
  choose(app, 'more', 'SETTINGS', 'SOUND');
  expect(app.describe()).toBe('SETTINGS menu: SOUND OFF');
  press('AB');
  expect(app.describe()).toBe('SETTINGS menu: MUSIC OFF');
  press('AB');
  expect(stored()).toMatchObject({ muted: true, music: false, shell: 'blue' });
});

it('round-trips a backup code and rejects broken ones', () => {
  const save: Save = { ...newSave(5), forms: ['round'], shell: 'mint' };
  const code = toCode(save);
  expect(fromCode(` ${code.slice(0, 40)}\n${code.slice(40)} `)).toEqual(save);
  for (const bad of ['', 'hello', 'PET1-', 'PET1-%%%', code.slice(0, -30)]) expect(fromCode(bad)).toBeNull();
});

it('still loads saves from the first version', () => {
  const { shell: _s, forms: _f, past: _p, language: _l, pet, ...rest } = newSave(5);
  const { name: _na, snacks: _n, wins: _w, discipline: _d, tantrum: _t, teenForm: _tf, pace: _pa, ...oldPet } = pet;
  expect(parseSave(JSON.stringify({ ...rest, pet: { ...oldPet, hunger: 33 } }))?.pet).toMatchObject({ hunger: 33, wins: 0, pace: 1 });
});

it('gives pets from before manners a fair start', () => {
  const { discipline: _d, tantrum: _t, teenForm: _tf, ...old } = newSave(5).pet;
  const load = (stage: string) => parseSave(JSON.stringify({ ...newSave(5), pet: { ...old, stage } }))!.pet;
  expect(load('baby')).toMatchObject({ discipline: 0, tantrum: 0, teenForm: null });
  expect(load('teen').discipline).toBe(50);
});

it('only hints at when the pet grows next', () => {
  const about = (changes: Partial<Pet>) => {
    const { app, press } = setup(changes);
    press('AAAAAAABA');
    return app.describe();
  };
  const child = (minutesLeft: number) => about({ stage: 'child', ageMinutes: 2 * 1440 - minutesLeft });
  expect(child(30 * 60)).toBe('Stage child, age 0 DAYS, grows: NOT SOON.');
  expect(child(20 * 60)).toBe('Stage child, age 1 DAY, grows: IN A WHILE.');
  expect(child(3 * 60)).toContain('grows: SOON');
  expect(child(20)).toContain('grows: ANY MOMENT');
  expect(about({ stage: 'adult', form: 'ok', ageMinutes: 5 * 1440 })).toContain('FULLY GROWN');
});

it('describes the pet for sharing', () => {
  const text = (changes: Partial<Pet>) => {
    const { app } = setup(changes);
    drawShareCard(new Screen(), app.save);
    return shareText(app.save);
  };
  expect(text({ stage: 'egg', ageMinutes: 0 })).toContain('is about to hatch');
  expect(text({ stage: 'baby', ageMinutes: 60 })).toContain('My pixel pet hatched today!');
  expect(text({ stage: 'child', ageMinutes: 1500 })).toContain('My pixel pet is 1 day old!');
  expect(text({ stage: 'adult', teenForm: 'wild', form: 'round', ageMinutes: 9000 })).toContain('My pixel pet Dumpling is 6 days old!');
});

it('scolds from the menu, fairly or not', () => {
  const { app, press } = setup({ tantrum: 60 });
  expect(app.describe()).toContain('throwing a tantrum');
  press('AAAAAAB');
  expect(app.describe()).toBe('LESSON LEARNED');
  press('A');
  press('B');
  expect(app.describe()).toBe('WHAT DID I DO?');
  expect(app.pet.discipline).toBe(20);
});

it('says so when a snack spoils the pet', () => {
  const { app, press } = setup({ tantrum: 60 });
  press('ABAB');
  expect(app.describe()).toBe('SPOILED IT!');
});

it('explains a refusal', () => {
  const { app, press } = setup({ hunger: 100 });
  press('ABB');
  expect(app.describe()).toBe('NOT HUNGRY');
});

it.each(GAMES.map((g, i) => [EN.games[g.id].title, i] as const))('plays %s from menu to result and back', (title, index) => {
  const { app, press, wait } = setup({ happy: 20, energy: 50, hunger: 50 });
  press('AAB' + 'A'.repeat(index) + 'B');
  expect(app.describe()).toContain(title);
  press('B');
  expect(app.pet.energy).toBe(40);
  for (let i = 0; i < 200 && app.scene.busy; i++) wait(1000);
  expect(app.describe()).toMatch(/You (win|lose)/);
  expect(app.pet.happy).toBeGreaterThan(20);
  wait(600);
  press('B');
  expect(app.describe()).toContain('Selected: play');
});

it('keeps locked games locked', () => {
  const { app, press } = setup({ stage: 'baby', ageMinutes: 1 });
  press('AABAAAB');
  expect(app.describe()).toBe('WHEN OLDER');
});

it('hatches on screen', () => {
  const { app, clock, wait } = setup({ stage: 'egg', ageMinutes: 0 });
  clock.now = 6 * MIN;
  wait(16);
  expect(app.describe()).toBe('It hatched!');
});

it('keeps scores and mute when a new egg follows a death', () => {
  const { app, clock, press, wait } = setup();
  app.update({ highScores: { jump: 12 }, muted: true });
  clock.now = 6 * 1440 * MIN;
  wait(16);
  expect(app.pet.stage).toBe('dead');
  press('B'); // too early to skip the farewell
  expect(app.pet.stage).toBe('dead');
  wait(8000);
  press('B');
  expect(app.pet.stage).toBe('egg');
  expect(app.save).toMatchObject({ generation: 2, highScores: { jump: 12 }, muted: true });
});

it('survives damaged saves and keeps a copy', () => {
  const good = newSave(5);
  expect(parseSave(JSON.stringify(good))).toEqual(good);
  const bad = ['{', 'null', '{"version":1}', JSON.stringify({ ...good, pet: { ...good.pet, hunger: null } })];
  for (const text of bad) expect(parseSave(text)).toBeNull();
  const store = new Map([['k', '{']]);
  const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  expect(readSave(fake, 'none')).toBeNull();
  expect(readSave(fake, 'k')).toBeNull();
  expect(store.get('k-damaged')).toBe('{');
});

it('has well-formed glyphs', () => {
  for (const glyph of Object.values(GLYPHS)) expect(glyph).toMatch(/^[0-7]{5}$/);
  expect(hasGlyph('Ä')).toBe(true);
});

it('loads a pet exactly as the version before names and languages saved it', () => {
  const pet = {
    stage: 'teen', teenForm: 'wild', form: null, lastTick: 1766480000000, eggMinutes: 5, ageMinutes: 3000, pace: 1.04,
    hunger: 41.5, happy: 70, energy: 55, hygiene: 80, health: 100, poops: 1, poopIn: 33, sick: false, sleep: 'awake',
    awakeUntil: 0, careTotal: 90000, careMinutes: 1200, snacks: 3, wins: 7, discipline: 40, tantrum: 0, causeOfDeath: null, seed: 1234,
  };
  const past = [{ generation: 1, stage: 'adult', teenForm: 'tidy', form: 'good', days: 8, cause: 'age' }];
  const old = { version: 1, pet, generation: 2, highScores: { catch: 14, jump: 9 }, muted: true, shell: 'grape', forms: ['tidy', 'good', 'wild'], past };
  const expected = { ...old, language: 'fi', family: null, holiday: null, outfits: [], gotGift: false, gifts: [], shown: null, newsSeen: 0, wallSeen: 0, storySeen: 0, lessons: { day: 0, count: 0 }, act: null, circus: 0, hunt: { day: 0, found: 0 }, spring: { sown: 0, ripe: 0, eggs: 0, harvested: 0, golden: 0 }, town: null, wonWeeks: [], stay: null, cared: false, adult: null, coins: 20, life: { day: 0, month: 0 }, home: { owned: [], placed: [], day: 0 }, surprise: { day: 0, feted: 0 }, photos: [], daily: { day: 0, tasks: [], done: [] }, patch: null, weekends: { told: 0, won: [] }, quiz: 0, book: {}, yard: { owned: [], placed: [], day: 0 }, introduced: false, caughtUp: 0, year: { of: 0, whole: true, first: 1, games: 0, visits: 0, told: 0, last: null }, contests: { told: 0, seen: 0 }, birthday: null, feasts: {}, trip: null, tripped: 0, egg: { asked: [], nest: null }, parent: null, cups: { told: 0, seen: 0 }, music: true, pet: { ...pet, name: '', worn: [], drunk: 0, hangover: 0, chocolate: 0, upset: 0, caffeine: 0, toy: 0, traits: [], practice: {}, hobby: null, skill: 0, tricks: {} }, past: [{ ...past[0], name: '', traits: [] }] };
  expect(parseSave(JSON.stringify(old))).toEqual(expected);
  expect(fromCode(`PET1-${btoa(JSON.stringify(old))}`)).toEqual(expected);
});

it('cleans names down to what the screen can show, and backs them up', () => {
  expect(['  möykky ', 'Åke-Ålanti2', 'Zoé  Š', '🐣🐣', 'pitkänimiotus'].map(cleanName)).toEqual(['MÖYKKY', 'ÅKE-ÅLANTI', 'ZOE S', '', 'PITKÄNIMIO']);
  const save = newSave(5);
  save.pet = { ...save.pet, name: 'ÅÄÖ' };
  expect(fromCode(toCode(save))).toEqual(save);
});

it('asks for a name right after hatching, once', () => {
  const { app, clock, wait, naming } = setup({ stage: 'egg', ageMinutes: 0 });
  clock.now = 6 * MIN;
  wait(2000);
  expect(naming()).toBe(0);
  wait(6000);
  expect(naming()).toBe(1);
  app.setPet({ ...app.pet, name: 'ÖTÖKKÄ' });
  clock.now = 150 * MIN;
  wait(8000);
  expect(naming()).toBe(1);
  expect(app.pet).toMatchObject({ stage: 'child', name: 'ÖTÖKKÄ' });
});

it('shows the name in stats, the album and shared text', () => {
  const { app, clock, press, wait, naming } = setup({ name: 'MÖYKKY', ageMinutes: 3 * 1440 });
  expect(app.describe()).toBe('Your teen MÖYKKY is fine.');
  choose(app, 'more', 'MY PET', 'NAME');
  expect(naming()).toBe(1);
  expect(shareText(app.save)).toContain('My pixel pet Möykky is 3 days old!');
  drawShareCard(new Screen(), app.save);
  clock.now = 7 * 1440 * MIN;
  wait(8000);
  press('B');
  expect(app.pet.name).toBe('');
  choose(app, 'more', 'MY PET', 'ALBUM', 'CHARACTERS');
  press('A'.repeat(9));
  expect(app.describe()).toContain('MÖYKKY, NO.1:');
});

it('speaks Finnish unless told otherwise, and switches from the settings', () => {
  expect(newSave(0).language).toBe('fi');
  const { app, press, stored } = setup({}, 'fi');
  expect(app.describe()).toBe('Lemmikkisi (teini): kaikki hyvin.');
  choose(app, 'more', 'ASETUKSET');
  press('AAA');
  expect(app.describe()).toBe('Valikko ASETUKSET: KIELI SUOMI');
  press('B');
  expect(app.describe()).toBe('SETTINGS menu: LANGUAGE ENGLISH');
  expect(stored().language).toBe('en');
  press('CCC');
  expect(app.describe()).toContain('Your teen is fine.');
  // A backup brings the pet, not the other phone's language.
  app.restore(newSave(0));
  expect(app.save.language).toBe('en');
});

it.each(['fi', 'en'] as const)('fits every text on the pixel screen (%s)', (language) => {
  const { ui: _u, savedAt: _v, backupMessage: _w, say: _s, shareText: _t, menu: _m, stages, games, stats, forms, refusals, notices, away, list, shells, ...m } = MESSAGES[language];
  const fits = (text: string, max: number) => {
    expect(text.length, text).toBeLessThanOrEqual(max);
    for (const c of text.toUpperCase().replaceAll(' ', '')) expect(hasGlyph(c), `${c} in ${text}`).toBe(true);
  };
  for (const { title, help } of Object.values(games)) {
    fits(title, 14); // leaves room for the best score in the menu
    expect(help.length).toBeLessThanOrEqual(4);
    help.forEach((line) => fits(line, 23));
  }
  for (const { name, hint } of Object.values(forms)) { fits(name, 11); fits(hint, 23); }
  for (const text of [...Object.values(refusals), ...Object.values(notices)]) fits(text, 21);
  for (const text of [...Object.values({ ...m.keys, streakBest: m.keys.streakBest(9999) }), ...Object.values(m.play), ...Object.values(list), ...Object.values(shells)]) fits(text, 23);
  for (const name of Object.values(shells)) fits(`${list.shell} ${name}`, 18);
  for (const text of [m.farewell, away.title, m.dead.age, m.dead.neglect, m.dead.newEgg, m.dead.line(10, 99), m.result.best, m.result.score(999), m.card.hatching]) fits(text, 23);
  const { here, gifts, mail, sent, tomorrow, alone, offline, ...family } = m.family;
  for (const text of [...Object.values(family), ...Object.values(gifts), ...Object.values(mail), m.result.first]) fits(text, 23);
  for (const text of [sent, tomorrow, alone, offline, m.holiday.home, m.holiday.away]) fits(text, 21);
  const { keys: wardrobeKeys, names, how, title, ...wardrobe } = m.wardrobe;
  for (const text of [...Object.values(wardrobe), ...Object.values(wardrobeKeys), ...Object.values(how), title]) fits(text, 23);
  for (const text of Object.values(names)) fits(`${text} 17/17`, 23);
  const { keys: stayKeys, help: stayHelp, rows: stayRows, say: _y, sayGuest: _z, caring, asks, guest, report, sentBack, ...stay } = m.stay;
  for (const text of [...Object.values(stayKeys), ...stayHelp, ...Object.values(stay), caring(0), caring(1), caring(99), asks('ÄÄÄÄÄÄÄÄÄÄ'), guest('ÄÄÄÄÄÄÄÄÄÄ'), report('ÄÄÄÄÄÄÄÄÄÄ')]) fits(text, 23);
  for (const text of Object.values(stayRows)) fits(text, 9);
  fits(sentBack, 21);
  for (const text of Object.values(m.party)) fits(text, 23);
  fits(m.party.cheers, 11);
  const { traits, passes, ...tree } = m.tree;
  for (const text of [...Object.values(tree), ...Object.values(traits).map(passes)]) fits(text, 23);
  for (const text of [tree.none, `${traits.quick}, ${traits.cuddly}`]) fits(text, 17);
  const { beat, lost, ...duel } = m.duel;
  for (const text of [...Object.values(duel), ...Object.values(m.surprise), beat(999), lost('ÄÄÄÄÄÄÄÄÄÄ')]) fits(text, 23);
  fits(duel.sent, 21);
  fits(duel.waiting, 21);
  const { keys: homeKeys, names: homeNames, sign: homeSign, price: homePrice, seasons, ...home } = m.home;
  for (const text of [...Object.values(homeKeys), homeSign(9999), homePrice(60, 999), ...Object.values(homeNames).map((n) => `${n} 10/12`), ...Object.values(home), ...Object.values(seasons)]) fits(text, 23);
  fits(home.broke, 21);
  fits(home.notNow, 21);
  const { deeds, win, play, pays, oneDone, allDone, menu: _menu, ...daily } = m.daily;
  // Tasks have a box in front of them.
  for (const text of [...Object.values(deeds), ...GAMES.flatMap((game) => [win(games[game.id].title), play(games[game.id].title)])]) fits(text, 20);
  for (const text of [...Object.values(daily), pays(3, 5), oneDone(3), allDone(8)]) fits(text, 23);
  const { grew, kinds, empty, ...photos } = m.photos;
  for (const text of [...Object.values(grew), ...Object.values(kinds), ...empty, ...Object.values(photos)]) fits(text, 23);
  for (const text of [m.codeReminder.title, ...m.codeReminder.lines, m.codeReminder.keys]) fits(text, 23);
  const { texts, to, keys: cardKeys, ...cards } = m.cards;
  for (const text of [...Object.values(texts), to('ÄÄÄÄÄÄÄÄÄÄ'), ...Object.values(cardKeys), ...Object.values(cards)]) fits(text, 23);
  fits(cards.sent, 21);
  // In a list, next to the edge of the screen.
  for (const text of Object.values(texts)) fits(text, 19);
  const { keys: ballKeys, score: rally, inRow, ...ball } = m.ball;
  for (const text of [...Object.values(ballKeys), ...Object.values(ball), rally(999, 999), inRow(999)]) fits(text, 23);
  fits(`ÄÄÄÄÄÄÄÄÄÄ ${ball.yours}`, 20);
  for (const name of Object.values(m.hobby.names)) { fits(name, 11); for (const level of m.hobby.levels) fits(`${name}: ${level}`, 23); }
  for (const text of [m.hobby.fresh, m.hobby.better]) fits(text, 23);
  for (const text of m.friends.notes) fits(text, 7); // next to a nickname
  for (const text of m.friends.titles) fits(text, 23);
  const { names: builds, built, starts, progress: played, ...weekend } = m.weekend;
  for (const text of [...Object.values(builds), ...Object.values(built), ...Object.values(weekend), starts('28.12.'), played(90, 90)]) fits(text, 23);
  fits(`${weekend.menu} 90/90`, 19);
  const { names: plants, keys: patchKeys, grows, ...patch } = m.patch;
  for (const text of [...Object.values(plants), ...Object.values(patchKeys), ...Object.values(patch), grows(1), grows(6)]) fits(text, 23);
  const { names: things, keys: bookKeys, pages, how: ways, found, fresh, full, count, ...book } = m.book;
  for (const text of [...Object.values(bookKeys), ...Object.values(ways), ...Object.values(book), full(50), count(1), count(99)]) fits(text, 23);
  for (const name of Object.values(things)) { fits(found(name), 23); fits(fresh(name), 23); fits(`${name} 99`, 23); }
  for (const page of Object.values(pages)) fits(`${page} 12/12`, 19);
  fits(`${book.title} 36/36`, 19);
  const { help: tripHelp, places, left: home2, keys: tripKeys, ...trip } = m.trip;
  for (const text of [...tripHelp, ...Object.values(places).map((p) => `${p} 4/4`), home2(2, 59), home2(0, 1), ...Object.values(tripKeys), ...Object.values(trip)]) fits(text, 23);
  fits(trip.tomorrow, 21);
  for (const text of [...Object.values(m.favours), ...m.egg.question, ...m.egg.yes, ...m.egg.no, m.egg.next]) fits(text, 23);
  fits(m.favours.water, 21);
  for (const text of [m.egg.title, m.egg.sent, m.egg.waiting]) fits(text, 21);
  fits(m.egg.next, 17);
  fits(here('ÄÄÄÄÄÄÄÄÄÄ'), 21);
  for (const text of [...m.shelf.empty, m.shelf.kept, ...Object.values(m.shelf.keys), `${m.shelf.title} 60/60`, ...Object.values({ ...gifts, ...m.presents.names }).map((gift) => `${gift} 24.12.2026`)]) fits(text, 23);
  const { names: acts, said, hint, left: gone, ...act } = m.acts;
  for (const text of [...Object.values(acts), ...Object.values(act), ...Object.values(said).map((line) => `ÄÄÄÄÄÄÄÄÄÄ: ${line}`)]) fits(text, 23);
  fits(hint, 7);
  fits(gone, 21);
  const { names: presents, coins: purse, brought, ...present } = m.presents;
  for (const text of [...Object.values(present), purse(9999), ...Object.values(presents).map(brought)]) fits(text, 23);
  for (const text of Object.values(presents)) fits(text, 17); // next to the price
  const { born, adult, visit: visited, gave, keys: newsKeys, all, ...news } = m.news;
  // Next to a small picture.
  for (const text of [born('ÄÄÄÄÄÄÄÄÄÄ'), adult('ÄÄÄÄÄÄÄÄÄÄ'), visited('ÄÄÄÄÄÄÄÄÄÄ'), ...Object.values({ ...gifts, ...presents }).map((gift) => gave(gift, 'ÄÄÄÄÄÄÄÄÄÄ')), `28.12. ${all}`, ...Object.values(news)]) fits(text, 23);
  fits(newsKeys, 23);
  const { empty: bare, phrases, signs, sent: hung, fresh: newOnWall, hearted, unhearted, removed, tooMany, ...wall } = m.wall;
  for (const text of [...bare, ...Object.values(wall)]) fits(text, 23);
  for (const text of [...phrases, ...Object.values(signs)]) { fits(text, 19); expect(isWallPost({ id: 'x'.repeat(8), kind: 'text', body: text })).toBe(true); }
  for (const text of [hung, newOnWall, hearted, unhearted, removed, tooMany]) fits(text, 21);
  const { names: trickNames, results: lessonResults, keys: lessonKeys, enough: tired, none: noTricks, shown: showing, show1: showOne, ...tricks } = m.tricks;
  for (const text of [...lessonResults, ...Object.values(tricks), lessonKeys(3, 3), ...Object.values(trickNames), `ÄÄÄÄÄÄÄÄÄÄ: ${showing}`]) fits(text, 23);
  for (const text of [tired, noTricks]) fits(text, 21);
  for (const text of [showOne, tricks.title]) fits(text, 19);
  for (const name of Object.values(trickNames)) fits(name, 15); // next to what it knows
  const { keys: circusKeys, applause, ...circus } = m.circus;
  for (const text of [...Object.values(circusKeys), applause(999), ...Object.values(circus)]) fits(text, 23);
  for (const text of [circus.title, circus.start, circus.mine, m.hunt.title, m.garden.title, m.yard.shake, m.story.book, m.story.fresh2]) fits(text, 19);
  const { together: eggsTogether, golden: goldenEgg, ...hunt } = m.hunt;
  for (const text of [eggsTogether(60, 60), goldenEgg(30), `${hunt.title} 5/5`, hunt.where, hunt.chick, hunt.all, hunt.done]) fits(text, 23);
  const { keys: gardenKeys, sizes, ...garden } = m.garden;
  for (const text of [...Object.values(gardenKeys), ...sizes, ...Object.values(garden)]) fits(text, 23);
  for (const text of [hunt.fresh, garden.sown, garden.ripe, garden.gone]) fits(text, 21);
  const { keys: storyKeys, openings, title: storyTitle, left: pagesLeft, ...story } = m.story;
  for (const text of [...Object.values(storyKeys), storyTitle(999)]) fits(text, 23);
  for (const text of [...Object.values(story), pagesLeft(1), pagesLeft(8)]) fits(text, 21);
  for (const text of openings) { fits(text, 60); expect(wrap(text, 21).length).toBeLessThanOrEqual(4); }
  const { keys: drawingKeys, ...drawings } = m.drawings;
  for (const text of [...Object.values(drawingKeys), ...Object.values(drawings), `${drawings.name} 24.12.2026`, `${drawings.name} > ÄÄÄÄÄÄÄÄÄÄ`]) fits(text, 23);
  const { with: guestRow, ...quick } = m.quick;
  for (const text of [...Object.values(quick), guestRow('ÄÄÄÄÄÄÄÄÄÄ')]) fits(text, 20);
  for (const town of Object.values(m.weather.towns)) fits(`${m.weather.title} ${town}`, 18);
  fits(m.weather.source, 21);
  fits(m.weather.degrees(-30), 3);
  const { found: hits, ...hide } = m.hide;
  for (const text of [hide.close, `${hide.title} 10/10`, `${hide.snow} 10/10`]) fits(text, 23);
  fits(hits(10, 10), 19);
  const { keys: cupKeys, rules: cupRules, left: cupLeft, next: cupNext, won: cupWon, ...cup } = m.cup;
  for (const text of [cupKeys.running, ...cupRules, cupLeft(1), cupLeft(7), cupNext('28.12.'), cupWon('ÄÄÄÄÄÄÄÄÄÄ'), ...Object.values(cup)]) fits(text, 23);
  fits(`${cup.title} ${cup.on}`, 21);
  fits(book.only, 21);
  const { names: yardNames, keys: yardKeys, tree: yardTree, ...yard } = m.yard;
  for (const text of [...Object.values(yardKeys), ...Object.values(yard), yardTree(0), yardTree(99), ...Object.values(yardNames).map((n) => `${n} 13/13`)]) fits(text, 23);
  const { rules: quizRules, ...quiz } = m.quiz;
  for (const text of [...quizRules, ...Object.values(quiz)]) fits(text, 23);
  fits(quiz.nextWeek, 21);
  for (const { lines, answers } of QUESTIONS.map((q) => ({ lines: q[language][0], answers: q[language][1] }))) {
    expect(lines.length).toBeLessThanOrEqual(3);
    lines.forEach((line) => fits(line, 23));
    answers.forEach((answer) => fits(answer, 17));
    expect(new Set(answers).size).toBe(3);
  }
  for (const text of [...Object.values(m.whatsNew.keys), m.whatsNew.title, m.whatsNew.many(99)]) fits(text, 23);
  fits(m.whatsNew.menu, 19);
  fits(m.whatsNew.hello, 13);
  for (const { title: heading, lines, where } of Object.values(m.whatsNew.pages)) {
    expect(lines).toHaveLength(3);
    for (const text of [heading, ...lines, where]) fits(text, 23);
  }
  const { keys: contestKeys, themes, many: manyArts, left: daysLeft, sheet: _sheet, entered, fresh: newTheme, title: contestTitle, winner: framed, ...contest } = m.contest;
  for (const text of [...Object.values(contestKeys), ...Object.values(contest), manyArts(1), manyArts(99), daysLeft(1), daysLeft(7)]) fits(text, 23);
  expect(themes).toHaveLength(THEMES);
  expect(new Set(themes).size).toBe(THEMES);
  for (const text of themes) fits(text, 12); // twice the size
  for (const text of [entered, newTheme]) fits(text, 21);
  fits(contestTitle, 19);
  fits(framed, 20);
  const { days: inDays, saved: kept, forgotten, today: feastDay, ...feast } = m.feast;
  for (const text of Object.values(feast)) fits(text, 23);
  for (const text of [kept, forgotten, inDays(1), inDays(366)]) fits(text, 21);
  fits(`${feast.mine} 31.12.`, 21);
  fits(`ÄÄÄÄÄÄÄÄÄÄ ${feastDay}`, 21);
  const { title: ofYear, titles: yearTitles, figures, keys: yearKeys, cover, thanks, raised, played: gamesPlayed, goals: reached, gifts: received, visits: made, finds } = m.year;
  for (const text of [ofYear(2026), ...Object.values(yearTitles), ...Object.values(yearKeys), ...cover, ...thanks, ...[raised, gamesPlayed, reached, received, made].flatMap((f) => [f(1), f(999)]), finds(33, 33)]) fits(text, 23);
  fits(ofYear(2026), 17);
  for (const text of Object.values(figures)) fits(text, 14);
  for (const text of Object.values(m.intro.keys)) fits(text, 23);
  for (const { title: heading, lines } of m.intro.pages) {
    expect(lines.length).toBeLessThanOrEqual(4);
    [heading, ...lines].forEach((line) => fits(line, 23));
  }
  const { keys: barKeys, rules, sign, coins, bet, won, ...bar } = m.bar;
  for (const text of [...Object.values(barKeys), ...rules, sign(9999), coins(9999), ...Object.values(bar)]) fits(text, 23);
  for (const text of [bet(25), won(50), bar.lost, bar.bust]) fits(text, 17);
  fits(bar.broke, 21);
  const { wants, price, have, coins: pay, ...life } = m.life;
  for (const text of [...Object.values(wants), pay(-999), ...Object.values(life)]) fits(text, 23);
  for (const text of [price(30), have(9999)]) fits(text, 12);
  for (const text of [life.tooDear, life.tomorrow]) fits(text, 21);
  const { state: _state, ...sauna } = m.sauna;
  for (const text of Object.values(sauna)) fits(text, 23);
  fits(sauna.perfect, 21);
  const { keys: challengeKeys, goal, left, progress, ...challenge } = m.challenge;
  for (const text of [...Object.values(challengeKeys), ...Object.values(challenge), ...Object.values(m.triumph), goal(200), left(1), left(7), progress(999, 200)]) fits(text, 23);
  fits(`${challenge.menu} 999/200`, 19);
  for (const text of [m.holiday.title, m.holiday.leaving, ...m.holiday.help, ...Object.values(m.holiday.keys)]) fits(text, 23);
  for (const id of ['left-right', 'rps'] as const) fits(`${games[id].title} ${m.play.streak}`, 23);
  for (const text of [m.result.win, m.result.lose]) fits(text, 11); // double size
  for (const text of [away.slept(24), away.sick, away.hungry, away.missed, away.fine, away.poops(4)]) fits(text, 14);
  for (const text of [m.album.end(10, 'age'), m.album.end(10, 'neglect'), m.album.past(999), m.album.named('ÄÄÄÄÄÄÄÄÄÄ', 999)]) fits(text, 23);
  for (const text of Object.values(stats.bars)) fits(text, 7);
  for (const text of Object.values(stats.rows)) fits(text, 9);
  for (const text of [stats.grown, stats.notSoon, stats.inAWhile, stats.soon, stats.anyMoment, m.days(10), ...Object.values(stages)]) fits(text, 12);
  for (const stage of ['baby', 'child'] as const) fits(`${stages[stage]}, ${m.card.today}`, 23);
  for (const { name } of Object.values(forms)) fits(`${name}, ${m.card.old(10)}`, 23);
});

it('shows growing up after the game it happened in, and only once', () => {
  const { app, clock, press, wait } = setup({ stage: 'baby', ageMinutes: 119, happy: 80, hunger: 80 });
  press('AABB');
  press('B');
  expect(app.scene.busy).toBe(true);
  clock.now = MIN;
  wait(16);
  expect(app.pet.stage).toBe('child');
  expect(app.scene.busy).toBe(true); // the game goes on
  for (let i = 0; i < 100 && app.scene.busy; i++) wait(1000);
  expect(app.describe()).toMatch(/You (win|lose)/);
  wait(600);
  press('B');
  wait(16);
  expect(app.describe()).toBe('It grew up!');
  expect(app.scene.moment).toMatchObject({ kind: 'grow', before: { stage: 'baby' }, after: { stage: 'child' } });
  wait(8000);
  expect(app.describe()).toContain('Your child');
  wait(1000);
  expect(app.describe()).toContain('Your child');
});

it('ignores stray taps at the start of a big moment, then lets you skip it', () => {
  const { app, clock, press, wait } = setup({ stage: 'baby', ageMinutes: 119 });
  clock.now = MIN;
  wait(500);
  press('B');
  expect(app.describe()).toBe('It grew up!');
  wait(500);
  press('B');
  expect(app.describe()).toContain('Your child');
  expect(app.scene.moment).toBeUndefined();
});

it('says farewell to the pet as it was, not to a grave', () => {
  const { app, clock, wait } = setup({ name: 'PULLA' });
  clock.now = 7 * 1440 * MIN;
  wait(16);
  expect(app.pet.stage).toBe('dead');
  expect(app.scene.moment).toMatchObject({ kind: 'farewell', pet: { stage: 'adult', name: 'PULLA' } });
});

/** Plays Stop It, stopping on target until the score is reached and then missing on purpose. */
function playStopBar(best: number | undefined, target: number) {
  const s = setup({ happy: 60, hunger: 80, energy: 90 });
  if (best !== undefined) s.app.update({ highScores: { 'stop-bar': best } });
  s.press('AABAABB');
  const session = (s.app.scene as unknown as { session: StopBarSession }).session;
  for (let ms = 0; ms < 60_000 && !session.result; ms += 16) {
    const { start, width } = session.zone;
    const onTarget = Math.abs(session.marker - start - width / 2) < 3;
    if (session.score < target ? onTarget : session.marker < 10) s.press('B');
    s.app.tick(16);
  }
  s.wait(750);
  return s;
}

it('celebrates a beaten high score, then shows the result', () => {
  const { app, press, wait } = playStopBar(2, 4);
  expect(app.describe()).toBe('New high score in STOP IT: 4!');
  expect(app.scene.moment).toMatchObject({ kind: 'record', previous: 2, score: 4 });
  press('B'); // leftover tap from the game
  expect(app.scene.moment).toBeDefined();
  wait(6000);
  expect(app.describe()).toBe('You lose. Score 4. New best! +1 COIN.');
  expect(app.save.highScores['stop-bar']).toBe(4);
  press('B');
  expect(app.describe()).toContain('Selected: play');
});

it('does not celebrate a poor first try or an unbeaten score', () => {
  expect(playStopBar(undefined, 1).app.describe()).toBe('You lose. Score 1. New best! +1 COIN.');
  expect(playStopBar(6, 6).app.describe()).toBe('You win. Score 6. +3 COINS.');
  expect(playStopBar(undefined, 5).app.scene.moment).toMatchObject({ kind: 'record', previous: 0, score: 5 });
});

it('counts the score up from the old best', () => {
  expect([0, 800, 1800, 5000].map((time) => countedScore(time, 7, 20))).toEqual([7, 7, 20, 20]);
});
