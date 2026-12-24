import { beforeEach, expect, it } from 'vitest';
import { deliver } from '../server/notify';
import { memoryDatabase } from '../server/sqlite';
import { handle, type Env } from '../server/worker';
import { newSave, type Save } from '../src/app/save';
import { App } from '../src/app/app';
import { CODE_WORDS } from '../src/app/code-words';
import { Screen } from '../src/display/screen';
import { EVERY, portable, tidyCode, Vault, WHEN_LEAVING } from '../src/app/vault';
import type { Pet } from '../src/sim/pet';

const NOON = new Date(2026, 5, 3, 12).getTime();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let env: Env;
let clock: number;
beforeEach(() => { env = { DB: memoryDatabase() }; clock = NOON; });

function phone(files = new Map<string, string>()) {
  const net = { up: true, sent: [] as string[], lose: false };
  const store = { getItem: (k: string) => files.get(k) ?? null, setItem: (k: string, v: string) => void files.set(k, v) };
  const send = (async (url: string, options: RequestInit) => {
    if (!net.up) throw new TypeError('offline');
    net.sent.push(`${new URL(url).pathname} ${options.body}`);
    const reply = await handle(new Request(url, options), env, clock);
    if (net.lose) throw new TypeError('lost');
    return reply;
  }) as typeof fetch;
  return { vault: new Vault('https://x.test', store, 'pet-backup', () => clock, send), net, files };
}
const game = (name = 'LUNA', pet: Partial<Pet> = {}, more: Partial<Save> = {}): Save => {
  const save = newSave(clock, 'fi');
  return { ...save, coins: 77, ...more, pet: { ...save.pet, name, stage: 'teen', teenForm: 'wild', ageMinutes: 4000, ...pet } };
};
const rows = async () => (await env.DB.prepare('SELECT id, data, at FROM backups').all<{ id: string; data: string; at: number }>()).results;

it('brings a pet to a new phone with nothing but its code', async () => {
  const old = phone();
  const save = game('MÖYKKY', { hunger: 40 });
  expect(await old.vault.update(save)).toBe(true);
  expect(old.vault.code).toMatch(/^[A-ZÄÖ]+(-[A-ZÄÖ]+){3}$/);
  expect(old.vault.savedAt).toBe(NOON);
  clock += 9 * DAY;
  const found = await phone().vault.fetch(` ${old.vault.code.toLowerCase().replaceAll('-', ' ')}`);
  // No time has passed for the pet, or it would have died with the old phone.
  expect(found).toMatchObject({ coins: 77, adult: null, pet: { name: 'MÖYKKY', hunger: 40, lastTick: clock } });
});

it('sends nothing the server could read, and nothing about age', async () => {
  const { vault, net } = phone();
  const save = game('SALAINEN', { drunk: 60, hangover: 30, caffeine: 90, toy: 2, chocolate: 3 }, { adult: true, life: { day: 5, month: 6 } });
  await vault.update(save);
  const seen = net.sent.join() + JSON.stringify(await rows());
  for (const secret of ['SALAINEN', 'adult', btoa('SALAINEN').slice(0, 8), vault.code, tidyCode(vault.code)!, save.pet.seed]) expect(seen).not.toContain(String(secret));
  // Even the name of the copy is only stored as a hash.
  expect((await rows())[0]!.id).not.toBe((JSON.parse(net.sent[0]!.slice('/backup '.length)) as { id: string }).id);
  const text = (adult: boolean) => JSON.stringify(portable({ ...save, adult }));
  expect(text(true)).toBe(text(false));
  expect(portable(save)).toMatchObject({ adult: null, life: { day: 0 }, pet: { drunk: 0, hangover: 0, caffeine: 0, toy: 0, chocolate: 0 } });
});

it('saves every now and then, sooner when leaving, and not for a first egg', async () => {
  const { vault, net } = phone();
  expect(await vault.update({ ...newSave(clock), generation: 1 })).toBe(false);
  expect(net.sent).toEqual([]);
  expect(await vault.update(game())).toBe(true);
  clock += WHEN_LEAVING + 1;
  expect(await vault.update(game())).toBe(false);
  expect(await vault.update(game(), WHEN_LEAVING)).toBe(true);
  clock += EVERY + 1;
  expect(await vault.update({ ...newSave(clock), generation: 2 })).toBe(true);
  clock -= DAY; // the clock was wrong
  expect(await vault.update(game())).toBe(true);
  expect(await rows()).toHaveLength(1);
});

it('carries on after a lost connection, with the same code', async () => {
  const { vault, net } = phone();
  net.up = false;
  expect(await vault.update(game())).toBe(false);
  expect(vault.offline).toBe(true);
  const { code } = vault;
  net.up = true;
  expect(await vault.update(game())).toBe(false); // leaves the server alone for a moment
  expect(await vault.update(game(), 0)).toBe(true); // unless the player is looking
  net.lose = true;
  expect(await vault.update(game('UUSI'), 0)).toBe(false);
  net.lose = false;
  expect(await vault.update(game('UUSI'), 0)).toBe(true);
  expect(vault.code).toBe(code);
});

it('moves with the pet, so that the old phone no longer writes over it', async () => {
  const old = phone();
  await old.vault.update(game('LUNA'));
  const { code } = old.vault;
  const next = phone();
  await next.vault.fetch(code);
  // Only looked at so far, so the old phone goes on.
  expect(await old.vault.update(game('LUNA'), 0)).toBe(true);
  expect(old.vault.code).toBe(code);
  next.vault.adopt(code);
  expect(await next.vault.update(game('LUNA', { hunger: 11 }), 0)).toBe(true);
  expect(next.vault.code).toBe(code);

  expect(await old.vault.update(game('VANHA'), 0)).toBe(true);
  expect(old.vault.code).not.toBe(code);
  expect(await phone().vault.fetch(code)).toMatchObject({ pet: { name: 'LUNA', hunger: 11 } });
  expect(await phone().vault.fetch(old.vault.code)).toMatchObject({ pet: { name: 'VANHA' } });
  // The code outlives closing the game.
  expect(phone(next.files).vault.code).toBe(code);
});

it('tells a wrong code from a missing connection', async () => {
  const { vault, net } = phone();
  for (const text of ['', 'ABCD', 'AAAA-AAAA-AAAA', 'ABCD-EFGH-0000', '12345678901234567890']) expect(await vault.fetch(text)).toBe('bad-code');
  net.up = false;
  expect(await vault.fetch('AAAA-AAAA-AAAA')).toBe('offline');
});

it('can be turned off, which deletes the copy', async () => {
  const { vault, net } = phone();
  await vault.update(game());
  const { code } = vault;
  net.up = false;
  expect(await vault.turnOff()).toBe(false);
  expect(vault.on).toBe(true);
  net.up = true;
  expect(await vault.turnOff()).toBe(true);
  expect(await rows()).toEqual([]);
  clock += DAY;
  expect(await vault.update(game(), 0)).toBe(false);
  vault.turnOn();
  expect(await vault.update(game(), 0)).toBe(true);
  expect(vault.code).not.toBe(code);
  expect(await vault.fetch(code)).toBe('bad-code');
});

it('refuses nonsense, and what is far too big', async () => {
  const post = async (path: string, body: unknown) => (await handle(new Request(`https://x.test${path}`, { method: 'POST', body: JSON.stringify(body) }), env, clock)).status;
  const id = 'a'.repeat(64);
  const good = { id, phone: 'PHONEPHONE', data: 'abcdefgh.abcdefghijklmnop' };
  expect(await post('/backup', good)).toBe(200);
  for (const bad of [{ ...good, id: 'x' }, { ...good, phone: '' }, { ...good, data: '<script>alert(1)</script>' }, { ...good, data: '' }, { ...good, data: 'a'.repeat(300_000) }]) {
    expect(await post('/backup', bad)).toBeGreaterThanOrEqual(400);
  }
  expect(await post('/restore', { id: 7 })).toBe(400);
  expect(await post('/sync', { padding: 'a'.repeat(30_000) })).toBe(413);
  // Another phone can't delete it without knowing whose it is.
  await post('/backup/off', { id, phone: 'OTHER' });
  expect(await rows()).toHaveLength(1);
});

it('forgets copies nobody has needed for over a year', async () => {
  await phone().vault.update(game());
  await deliver(env, Math.ceil((NOON + 300 * DAY) / DAY) * DAY);
  expect(await rows()).toHaveLength(1);
  await deliver(env, Math.ceil((NOON + 401 * DAY) / DAY) * DAY);
  expect(await rows()).toHaveLength(0);
});

it('has room for the biggest game there can be', async () => {
  const save = game();
  const pose = { name: 'WWWWWWWWWW', stage: 'adult' as const, teenForm: 'gloomy' as const, form: 'rebel' as const, worn: ['santa', 'shades', 'scarf', 'balloon'] as Save['pet']['worn'], traits: ['kind', 'tough'] as Save['pet']['traits'] };
  const big = { ...save, photos: Array.from({ length: 40 }, (_, i) => ({ kind: 'friend' as const, day: 20_000 + i, generation: 99, pet: pose, guests: [pose, pose] })) };
  const { vault } = phone();
  expect(await vault.update(big)).toBe(true);
  expect((await vault.fetch(vault.code) as Save).photos).toHaveLength(40);
});

it('makes codes of everyday words, and forgives how they are typed', () => {
  expect(CODE_WORDS.length).toBeGreaterThanOrEqual(1000);
  const plain = CODE_WORDS.map((w) => w.normalize('NFD').replace(/\p{M}/gu, ''));
  expect(new Set(plain).size).toBe(CODE_WORDS.length);
  for (const word of plain) expect(word).toMatch(/^[A-Z]{3,8}$/);
  const code = 'KARHU-MÄYRÄ-SAUNA-KUU';
  for (const text of ['karhu mayra sauna kuu', ' Karhu, Mäyrä, Sauna, Kuu. ', 'KARHU–MÄYRÄ–SAUNA–KUU', code.normalize('NFD'), 'karhu\nmäyrä\nsauna\nkuu',
    `Tamagotchani varmuuskoodi:\n${code}\n\nSillä lemmikin saa takaisin: https://vv-x-creator.github.io/Tamagotcha/`]) expect(tidyCode(text), text).toBe(code);
  for (const text of ['karhu mäyrä sauna', 'karhu mäyrä sauna kuu kissa', 'karhu mäyrä sauna xyzzy', 'https://vv-x-creator.github.io/Tamagotcha/']) expect(tidyCode(text), text).toBeNull();
  // Twelve letters that could be of the old kind, too.
  expect(tidyCode('kuu maa puu jää')).toBe('KUU-MAA-PUU-JÄÄ');
  expect(new Set(Array.from({ length: 200 }, () => phone().vault.code)).size).toBe(200);
});

it('keeps an old code working, until the player swaps it for words', async () => {
  const files = new Map([['pet-backup', JSON.stringify({ on: true, code: 'MDXCPR5KBEN7', phone: 'ABCDEFGHJKMNPQRS', at: 0, claim: false })]]);
  const { vault, net } = phone(files);
  await vault.update(game('LUNA'));
  expect([vault.code, vault.oldCode]).toEqual(['MDXC-PR5K-BEN7', true]);
  expect(await phone().vault.fetch('Koodi: mdxc-pr5k-ben7')).toMatchObject({ pet: { name: 'LUNA' } });
  net.up = false;
  expect(await vault.renew(game('LUNA'))).toBe(false);
  expect(vault.code).toBe('MDXC-PR5K-BEN7');
  net.up = true;
  expect(await vault.renew(game('LUNA'))).toBe(true);
  expect(vault.oldCode).toBe(false);
  expect(await phone().vault.fetch(vault.code)).toMatchObject({ pet: { name: 'LUNA' } });
  expect(await phone().vault.fetch('MDXC-PR5K-BEN7')).toBe('bad-code');
  expect(await rows()).toHaveLength(1);
});

it('reminds of the code once, when there is a copy', async () => {
  const { vault } = phone();
  const save = { ...game('LUNA', { happy: 80, hunger: 80, energy: 80, hygiene: 90 }), language: 'en' as const, outfits: ['bow' as const], surprise: { day: 1e6, feted: 0 } };
  let opened = 0;
  const app = new App({ save, now: () => clock, persist: () => {}, beep: () => {}, hourOf: () => 12, openBackup: () => { opened++; } });
  app.vault = vault;
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 50) { app.tick(50); app.draw(new Screen()); } };
  wait(5000);
  expect(app.describe()).toContain('Your teen LUNA'); // nothing to open yet
  await vault.update(app.save);
  app.home();
  wait(2000);
  expect(app.describe()).toContain('Your teen LUNA');
  wait(3000);
  expect(app.describe()).toContain('KEEP YOUR CODE SAFE!');
  app.press('B');
  expect(opened).toBe(1);
  wait(10_000);
  expect(app.describe()).toContain('Your teen LUNA');
  expect(vault.unseen).toBe(false);
  // A new code needs keeping again. A restored pet's code is already known.
  await vault.turnOff();
  vault.turnOn();
  await vault.update(app.save, 0);
  expect(vault.unseen).toBe(true);
  vault.adopt(vault.code);
  await vault.update(app.save, 0);
  expect(vault.unseen).toBe(false);
});

it('stops anyone from trying codes one after another', async () => {
  const ask = async (n: number) => (await handle(new Request('https://x.test/restore', {
    method: 'POST', body: JSON.stringify({ id: String(n).padStart(64, '0') }), headers: { 'CF-Connecting-IP': '192.0.2.1' },
  }), env, clock)).status;
  const answers: number[] = [];
  for (let i = 0; i < 45; i++) answers.push(await ask(i));
  expect(answers.filter((s) => s === 200)).toHaveLength(40);
  expect(answers.at(-1)).toBe(429);
});
