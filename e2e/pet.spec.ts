import { expect, test, type Browser, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.locator(`[data-button="${name}"]`);
const status = (page: Page) => page.locator('#status');
const savedPet = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).pet);

/** Pretends the page was opened from the home screen. */
const installed = (page: Page) => page.addInitScript(() => {
  Object.assign(navigator, { standalone: true });
  // Notifications have their own tests. Blank pages have no storage.
  if (location.protocol === 'http:') localStorage.getItem('pet-notify') ?? localStorage.setItem('pet-notify', '{"offered":true}');
  // So does the reminder of the backup code. Every phone has a code of its own.
  const some = (length: number) => Array.from({ length }, () => 'ABCDEFGHJK'[Math.floor(Math.random() * 10)]).join('');
  if (location.protocol === 'http:') localStorage.getItem('pet-backup') ?? localStorage.setItem('pet-backup', JSON.stringify({ on: true, code: some(12), phone: some(16), at: 0, claim: false, told: true }));
});
/** Answers the question about age, which everyone gets once, and skips the introduction after it. */
async function answerAge(page: Page, age: string, skip = true) {
  await page.locator('#age-input').fill(age);
  await page.locator('#age button').tap();
  await expect(page.locator('#age')).toBeHidden();
  await expect(status(page)).toContainText(/TERVETULOA!|WELCOME!/);
  if (skip) await button(page, 'C').tap();
}
/** Opens the installed app for the first time and starts an egg, in English. */
async function begin(page: Page) {
  await installed(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'In English' }).click();
  await page.getByRole('button', { name: 'Start with a new egg' }).click();
  await answerAge(page, '9');
}

/** Goes through the rows of the open menu to these, one menu after another, and opens each. */
async function pick(page: Page, ...rows: string[]) {
  // The status follows a moment after the tap.
  const tap = async (key: string) => {
    const before = (await status(page).textContent())!;
    await button(page, key).tap();
    await expect(status(page)).not.toHaveText(before);
  };
  for (const [i, row] of rows.entries()) {
    // What was tapped just before must show first.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await expect(status(page)).toContainText(/^Valikko|menu:/);
    for (let n = 0; n < 20 && !(await status(page).textContent())!.includes(`: ${row}`); n++) await tap('A');
    await expect(status(page)).toContainText(`: ${row}`);
    if (i < rows.length - 1) await tap('B');
    else await button(page, 'B').tap(); // may well open a window instead
  }
}
/** Opens the last icon, and then these rows. */
async function more(page: Page, ...rows: string[]) {
  for (const key of 'AAAAAAAAB') await button(page, key).tap();
  await expect(status(page)).toContainText(/^Valikko LISÄÄ|MORE menu/);
  await pick(page, ...rows);
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => { throw error; });
});

test('an egg hatches, eats, and is remembered after a reload', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-06-03T10:00:00Z') });
  await begin(page);
  await expect(status(page)).toContainText('egg');

  await page.clock.fastForward('05:30');
  await page.clock.runFor(100);
  await expect(status(page)).toHaveText('It hatched!');
  await expect(page.locator('#stage')).toBeVisible(); // the whole page joins in
  await page.clock.runFor(8000);
  await expect(page.locator('#stage')).toBeHidden();
  await page.locator('#name-input').fill('Möykky');
  await page.getByRole('button', { name: 'Save name' }).tap();
  await page.clock.runFor(100);
  await expect(status(page)).toContainText('Your baby MÖYKKY is');

  const before = (await savedPet(page)).hunger;
  await button(page, 'A').tap();
  await button(page, 'B').tap();
  await button(page, 'B').tap();
  expect((await savedPet(page)).hunger).toBeGreaterThan(before + 30);

  await page.goto('about:blank'); // really closed, not just in the background
  await page.clock.fastForward('03:00:00');
  await page.goto('/');
  await page.clock.runFor(8000);
  await expect(status(page)).toContainText('While you were away');
  await button(page, 'A').tap();
  await page.clock.runFor(100);
  await expect(status(page)).toContainText('Your child MÖYKKY is');
});

test('one tap is one press, and the keyboard works too', async ({ page }) => {
  await begin(page);
  await button(page, 'A').tap();
  await expect(status(page)).toContainText('Selected: feed');
  await page.keyboard.press('ArrowLeft');
  await expect(status(page)).toContainText('Selected: play');
  await button(page, 'C').focus();
  await page.keyboard.press('Escape');
  await expect(status(page)).not.toContainText('Selected');
});

test('a backup restores the pet in a different browser', async ({ page, browser }) => {
  const openBackup = async (p: Page) => {
    await more(p, 'SETTINGS', 'BACKUP');
    await expect(p.getByRole('dialog')).toBeVisible();
  };
  await begin(page);
  await more(page, 'SETTINGS', 'SHELL');
  for (const key of 'CCC') await button(page, key).tap();
  await expect(page.locator('body')).toHaveAttribute('data-shell', 'blue');
  await openBackup(page);
  const code = await page.locator('#backup-code').inputValue();

  const other = await (await browser.newContext({ baseURL: 'http://localhost:4173' })).newPage();
  await begin(other);
  await openBackup(other);
  await other.locator('#restore-code').fill('nonsense');
  await other.locator('#restore').click();
  await expect(other.locator('#backup-message')).toContainText("doesn't work");
  await other.locator('#restore-code').fill(code);
  await other.locator('#restore').click();
  await expect(other.locator('body')).toHaveAttribute('data-shell', 'red');
  await other.getByRole('button', { name: 'Yes, replace my pet' }).click();
  await expect(other.locator('body')).toHaveAttribute('data-shell', 'blue');
  await expect(other.getByRole('dialog')).toBeHidden();
  expect((await savedPet(other)).seed).toBe((await savedPet(page)).seed);
});

test('shares a picture through the phone, or saves it where sharing is missing', async ({ page }) => {
  const openShare = async () => {
    await more(page, 'MY PET', 'ALBUM', 'SHARE');
    await expect(page.locator('#share-picture')).toHaveJSProperty('naturalWidth', 1080);
  };
  await page.addInitScript(() => {
    const shared: unknown[] = [];
    Object.assign(window, { shared });
    Object.assign(navigator, {
      canShare: () => true,
      share: async (data: ShareData) => {
        shared.push({ text: data.text, type: data.files![0]!.type, active: navigator.userActivation.isActive });
      },
    });
  });
  await begin(page);
  await openShare();
  await page.getByRole('button', { name: 'Share', exact: true }).tap();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { shared: unknown[] }).shared)).toEqual([
    { text: 'My pixel pet is about to hatch! Raise your own: http://localhost:4173/', type: 'image/png', active: true },
  ]);

  await page.addInitScript(() => Object.assign(navigator, { canShare: undefined }));
  await page.reload();
  await openShare();
  await expect(page.locator('#share-send')).toBeHidden();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Save picture' }).tap();
  expect((await download).suggestedFilename()).toBe('my-pet.png');
});

test('makes sound from the very first tap, even in silent mode', async ({ page }) => {
  await page.addInitScript(() => {
    const log = { tones: 0, music: 0, session: { type: 'auto' } };
    Object.assign(window, { log });
    Object.defineProperty(navigator, 'audioSession', { value: log.session });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      if (this.context.state === 'running') log[this.type === 'triangle' ? 'music' : 'tones']++;
      start.call(this, when);
    };
  });
  await begin(page); // the only tap so far skips the introduction
  await expect.poll(() => page.evaluate(() => (window as unknown as { log: object }).log))
    .toEqual({ tones: 1, music: expect.any(Number), session: { type: 'playback' } });
  // There is also a melody going on.
  await expect.poll(() => page.evaluate(() => (window as unknown as { log: { music: number } }).log.music)).toBeGreaterThan(2);

  // Leave the app and come back.
  await page.evaluate(() => {
    for (const hidden of [true, false]) {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
  await button(page, 'A').tap();
  await expect.poll(() => page.evaluate(() => (window as unknown as { log: { tones: number } }).log.tones)).toBe(2);
});

test('works offline after one visit', async ({ page, context }) => {
  await begin(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expect(status(page)).toContainText('egg');
});

test('fits small, wide and tall screens without scrolling', async ({ page }) => {
  await begin(page);
  for (const [width, height] of [[320, 568], [844, 390], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    const fits = await page.evaluate(() => {
      const box = document.querySelector('.shell')!.getBoundingClientRect();
      return box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth;
    });
    expect(fits, `${width}x${height}`).toBe(true);
  }
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

test('a browser is sent to the home screen first, and no egg starts meanwhile', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Lisää peli puhelimen kotinäytölle' })).toBeVisible();
  await expect(page.locator('#install-android')).toBeVisible();
  await expect(page.locator('#install-ios')).toBeHidden();
  await page.keyboard.press('1');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  // Chrome offers its own install window.
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt'), { prompt: async () => { document.title = 'prompted'; } });
    dispatchEvent(event);
  });
  await page.getByRole('button', { name: 'Asenna sovellus' }).tap();
  await expect(page).toHaveTitle('prompted');

  // Staying in the browser takes two taps.
  await page.getByRole('button', { name: 'Pelaa silti selaimessa' }).tap();
  await page.getByRole('button', { name: 'Ymmärrän, pelaan selaimessa' }).tap();
  await answerAge(page, '9');
  await expect(status(page)).toHaveText('Muna kuoriutuu pian.');
  const { seed } = await savedPet(page);

  await page.reload();
  await expect(page.locator('#install')).toBeVisible();
  await expect(page.locator('#install-move')).toBeHidden(); // Android shares the pet with the app
  await installed(page);
  await page.reload();
  await expect(status(page)).toHaveText('Muna kuoriutuu pian.');
  expect((await savedPet(page)).seed).toBe(seed);
});

test('an iPhone player can carry a browser pet into the app', async ({ browser }) => {
  const phone = { userAgent: IPHONE, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' };
  const safari = await (await browser.newContext(phone)).newPage();
  await safari.goto('/');
  await expect(safari.locator('#install-ios')).toContainText('Lisää Koti-valikkoon');
  await expect(safari.locator('#install-move')).toBeHidden();
  await safari.getByRole('button', { name: 'Pelaa silti' }).tap();
  await safari.getByRole('button', { name: 'Ymmärrän' }).tap();
  await answerAge(safari, '40');
  await safari.reload();
  const code = await safari.locator('#move-code').inputValue();
  await safari.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await safari.getByRole('button', { name: 'Kopioi koodi' }).tap();
  await expect(safari.getByText('Kopioitu. Lisää nyt peli kotinäytölle.')).toBeInViewport();
  expect(await safari.evaluate(() => navigator.clipboard.readText())).toBe(code);

  const app = await (await browser.newContext(phone)).newPage(); // its own storage, like on a real iPhone
  await installed(app);
  await app.goto('/');
  await app.getByRole('button', { name: 'Minulla on jo lemmikki' }).tap();
  await app.locator('#welcome-code').fill('PET1-rikki');
  await app.getByRole('button', { name: 'Tuo lemmikkini tänne' }).tap();
  await expect(app.locator('#welcome-message')).toContainText('Koodi ei toimi');
  await app.locator('#welcome-code').fill(code);
  await app.getByRole('button', { name: 'Tuo lemmikkini tänne' }).tap();
  await expect(status(app)).toHaveText('Muna kuoriutuu pian.');
  expect((await savedPet(app)).seed).toBe((await savedPet(safari)).seed);
});

test('a computer is told to use a phone', async ({ browser }) => {
  const page = await (await browser.newContext({ baseURL: 'http://localhost:4173' })).newPage();
  await page.goto('/');
  await expect(page.locator('#install-desktop')).toContainText('localhost:4173');
});

test('keeps big moments on the pixel screen for people who want less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-01-05T10:00:00Z') });
  await begin(page);
  await page.clock.fastForward('05:30');
  await page.clock.runFor(3000);
  await expect(status(page)).toHaveText('It hatched!');
  await expect(page.locator('#stage')).toBeHidden();
  await expect(page.locator('.shell')).not.toHaveAttribute('style', /transform/);
});

/** A phone with a grown pet, already on the home screen. */
async function grownPet(browser: Browser, name: string, { outfits = ['santa', 'shades'], date = '', adult = false as boolean | null, reminded = true } = {}) {
  const context = await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, timezoneId: 'UTC' });
  const page = await context.newPage();
  page.on('pageerror', (error) => { throw error; });
  await installed(page);
  if (!reminded) await page.addInitScript(() => { if (!localStorage.getItem('pet-save')) localStorage.removeItem('pet-backup'); });
  if (date) await page.clock.setFixedTime(new Date(date));
  await page.addInitScript(({ petName, outfits, adult }) => {
    if (localStorage.getItem('pet-save')) return;
    const pet = {
      name: petName, stage: 'adult', teenForm: 'tidy', form: 'good', lastTick: Date.now(), eggMinutes: 5, ageMinutes: 7000, pace: 1, hunger: 80, happy: 50,
      energy: 90, hygiene: 90, health: 100, poops: 0, poopIn: 90, sick: false, sleep: 'awake', awakeUntil: Date.now() + 1e8, careTotal: 0, careMinutes: 0,
      snacks: 0, wins: 0, discipline: 50, tantrum: 0, causeOfDeath: null, seed: 1,
    };
    localStorage.setItem('pet-save', JSON.stringify({ version: 1, pet, generation: 1, highScores: { jump: petName.length }, muted: true, shell: 'red', forms: [], past: [], outfits, adult, caughtUp: 99, contests: { told: 1e6, seen: 0 }, year: { of: new Date().getFullYear(), whole: true, first: 1, games: 0, visits: 0, told: 9999, last: null } }));
  }, { petName: name, outfits, adult });
  await page.goto('/');
  return page;
}

test('two relatives form a family, compare scores and send a gift', async ({ browser }) => {
  const [äiti, ville] = [await grownPet(browser, 'LUNA'), await grownPet(browser, 'PULLA')];
  const openFamily = async (page: Page) => { await more(page, 'PERHE'); };

  await openFamily(äiti);
  await äiti.locator('#family-nick').fill('Äiti');
  await äiti.getByRole('button', { name: 'Perusta uusi perhe' }).tap();
  await expect(äiti.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
  const code = await äiti.locator('#family-invite').textContent();
  await äiti.getByRole('button', { name: 'Sulje' }).tap();

  await openFamily(ville);
  await ville.locator('#family-nick').fill('Ville');
  await ville.locator('#family-code').fill('AAAA-AAAA');
  await ville.getByRole('button', { name: 'Liity koodilla' }).tap();
  await expect(ville.locator('#family-message')).toContainText('Koodilla ei löydy perhettä');
  await ville.locator('#family-code').fill(code!);
  await ville.getByRole('button', { name: 'Liity koodilla' }).tap();
  await expect(ville.locator('#family-members')).toHaveText('VILLE, ÄITI');
  await ville.getByRole('button', { name: 'Sulje' }).tap();

  await pick(ville, 'PERHE', 'TAVOITTEET', 'TULOKSET');
  for (const key of 'BAAAA') await button(ville, key).tap(); // all-time scores, fifth game
  await expect(status(ville)).toContainText('HYPPY, KAIKKI AJAT: 1. VILLE 5, 2. ÄITI 4');
  await button(ville, 'C').tap();
  await pick(ville, 'HAASTE');
  await expect(status(ville)).toContainText('VIIKON HAASTE: 20 VOITTOA YHDESSÄ, 0/20');
  for (const key of 'CC') await button(ville, key).tap();
  await pick(ville, 'KYLÄILE');
  for (const key of 'BB') await button(ville, key).tap();
  await pick(ville, 'MITÄ TUOT?', 'KUKKA');
  await expect(status(ville)).toContainText('LAHJA LÄHTI!');

  await äiti.reload();
  await expect(status(äiti)).toHaveText('VILLE: TOI KUKAN');
  expect((await savedPet(äiti)).happy).toBe(60);

  // Äiti's pet goes to stay with Ville, is fed there, and comes home.
  await expect(async () => {
    await button(äiti, 'C').tap(); // past the flower, and the scarf it earns
    await expect(status(äiti)).toContainText('LUNA', { timeout: 500 });
  }).toPass();
  await more(äiti, 'OMA LEMMIKKI', 'VIE HOITOON');
  for (const key of 'BB') await button(äiti, key).tap();
  await expect(status(äiti)).toContainText('LUNA on hoidossa: VILLE. ODOTTAA VASTAUSTA');
  await expect(async () => {
    await ville.reload();
    await expect(status(ville)).toContainText('ÄITI KYSYY: VOITKO HOITAA MINUA? LUNA', { timeout: 2000 });
  }).toPass();
  await ville.waitForTimeout(1000);
  await button(ville, 'B').tap();
  await expect(status(ville)).toContainText('Hoidossasi: LUNA (ÄITI)');
  const answered = ville.waitForResponse((r) => r.url().endsWith('/sync') && r.request().postData()!.includes('"care"'));
  await button(ville, 'B').tap(); // feed
  await answered;
  await äiti.reload();
  await expect(status(äiti)).toContainText('HOIDETTU KERRAN');
  await äiti.waitForTimeout(300);
  for (const key of 'BB') await button(äiti, key).tap();
  await expect(status(äiti)).toContainText('VILLE HOITI: RUOKKI 1', { timeout: 15_000 });
  expect((await savedPet(äiti)).hunger).toBeGreaterThan(90);
});

test('two relatives see the New Year in together, with fireworks over the page', async ({ browser }) => {
  const date = '2026-12-31T20:00:00Z';
  const [äiti, ville] = [await grownPet(browser, 'LUNA', { adult: true, date }), await grownPet(browser, 'PULLA', { date })];
  const form = async (page: Page, nick: string, code: string | null) => {
    await more(page, 'PERHE');
    await page.locator('#family-nick').fill(nick);
    if (code) await page.locator('#family-code').fill(code);
    await page.getByRole('button', { name: code ? 'Liity koodilla' : 'Perusta uusi perhe' }).tap();
    await expect(page.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
    const invite = await page.locator('#family-invite').textContent();
    await page.getByRole('button', { name: 'Sulje' }).tap();
    return invite;
  };
  await form(ville, 'Ville', await form(äiti, 'Äiti', null));
  await pick(ville, 'PERHE', 'KYLÄILE');
  for (const key of 'BB') await button(ville, key).tap();
  await pick(ville, 'JUHLAT');
  await expect(status(ville)).toHaveText('KIPPIS!'); // a child's pet has juice, without a question
  await expect(status(ville)).toHaveText('HYVÄÄ UUTTA VUOTTA!', { timeout: 15_000 });
  await ville.waitForTimeout(1200);
  if (process.env.SHOT) await ville.screenshot({ path: process.env.SHOT });

  await äiti.reload();
  await expect(status(äiti)).toHaveText('VILLE: NYT JUHLITAAN!');
  await äiti.waitForTimeout(1000);
  await button(äiti, 'A').tap();
  await expect(status(äiti)).toHaveText('Valikko MITÄ JUODAAN?: KUOHUVIINI');
  await button(äiti, 'B').tap();
  await expect(status(äiti)).toHaveText('MAAILMA PYÖRII', { timeout: 20_000 });
});

test('turns on notifications, and shows one that arrives', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA');
  const context = page.context();
  await context.grantPermissions(['notifications']);
  // There's no push service to reach from a test, so the address is made up. The rest is real.
  await context.addInitScript(() => {
    const keys = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
    let made: object | null = null;
    PushManager.prototype.getSubscription = async () => made as PushSubscription | null;
    PushManager.prototype.subscribe = async () => (made = {
      toJSON: () => ({ endpoint: 'https://web.push.apple.com/test', keys }), unsubscribe: async () => { made = null; return true; },
    }) as unknown as PushSubscription;
  });
  await page.reload();
  await more(page, 'ASETUKSET', 'ILMOITUKSET');
  await page.getByRole('button', { name: 'Ota ilmoitukset käyttöön' }).tap();
  await expect(page.locator('#notify-message')).toHaveText('Ilmoitukset ovat päällä. Ensimmäinen on jo matkalla.');
  await page.getByRole('button', { name: 'Sulje' }).tap();

  const devtools = await context.newCDPSession(page);
  const registrationId = new Promise<string>((found) => {
    devtools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => { if (registrations[0]) found(registrations[0].registrationId); });
  });
  await devtools.send('ServiceWorker.enable');
  await devtools.send('ServiceWorker.deliverPushMessage', {
    origin: 'http://localhost:4173', registrationId: await registrationId, data: JSON.stringify({ title: 'LUNA', body: 'Minulla on nälkä!', tag: 'pet' }),
  });
  // Asked while it's still appearing, the browser sometimes loses it.
  await page.waitForTimeout(600);
  await expect.poll(() => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title}: ${n.body}`)))
    .toEqual(['LUNA: Minulla on nälkä!']);

  await button(page, 'B').tap();
  await page.getByRole('button', { name: 'Poista ilmoitukset käytöstä' }).tap();
  await expect(page.locator('#notify-message')).toHaveText('Ilmoitukset ovat pois päältä.');
});

test('asks about notifications when first opened from the home screen, but not in a browser', async ({ browser }) => {
  const open = async (standalone: boolean) => {
    const context = await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.addInitScript((value) => {
      Object.assign(navigator, { standalone: value });
      Object.defineProperty(Notification, 'permission', { get: () => 'default' });
    }, standalone);
    await page.goto('/');
    return page;
  };
  const app = await open(true);
  const ask = (page: Page) => page.getByRole('button', { name: 'Ota ilmoitukset käyttöön' });
  await expect(app.locator('#welcome-start')).toBeVisible();
  await expect(ask(app)).toBeHidden();
  await app.locator('#welcome-start').tap();
  await expect(ask(app)).toBeHidden(); // one question at a time
  await answerAge(app, '40', false);
  await expect(ask(app)).toBeHidden(); // first what the game is about
  for (const key of 'BBBB') await button(app, key).tap();
  await expect(status(app)).toContainText('HAUSKAA YHDESSÄ');
  await button(app, 'B').tap();
  await expect(ask(app)).toBeVisible();
  await app.locator('#notify-close', { hasText: 'Myöhemmin' }).tap();
  await expect(ask(app)).toBeHidden();
  await app.reload();
  await expect(status(app)).not.toBeEmpty();
  await expect(ask(app)).toBeHidden(); // only once
  await expect(status(app)).toHaveText('Muna kuoriutuu pian.'); // and so is the introduction

  const tab = await open(false);
  await tab.locator('#browser-anyway').tap();
  await tab.locator('#browser-sure').tap();
  await answerAge(tab, '40');
  await expect(status(tab)).not.toBeEmpty();
  await expect(ask(tab)).toBeHidden();
  expect(await tab.evaluate(() => localStorage.getItem('pet-notify'))).toBeNull(); // the app may still ask
});

test('a pet on holiday stays there until called home', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA');
  await more(page, 'OMA LEMMIKKI', 'LOMA');
  await button(page, 'B').tap();
  await expect(status(page)).toContainText('LUNA on lomalla rannalla');
  const before = await savedPet(page);
  await page.reload();
  await expect(status(page)).toContainText('LUNA on lomalla rannalla');
  expect(await savedPet(page)).toEqual(before);
  for (const key of 'BB') await button(page, key).tap();
  await expect(page.locator('#stage')).toBeVisible();
  await expect(status(page)).toHaveText('KOTONA TAAS!');
  await expect(status(page)).toContainText('LUNA (aikuinen)');
});

test('asks the age once, and gives grown-ups more to play with', async ({ browser }) => {
  // An ordinary day: feasts add rows to the menu.
  const date = '2026-10-13T12:00:00Z';
  const page = await grownPet(browser, 'LUNA', { adult: null, date });
  await expect(page.locator('#age')).toBeVisible();
  await page.locator('#age-input').fill('ikä');
  await page.locator('#age button').tap();
  await expect(page.locator('#age-message')).toHaveText('Kirjoita ikäsi numeroina.');
  await answerAge(page, '18');
  await expect(status(page)).toContainText('LUNA (aikuinen)'); // nothing gives away that the answer mattered
  await page.reload();
  await expect(status(page)).toContainText('LUNA (aikuinen)');
  await expect(page.locator('#age')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).adult)).toBe(true); // and not the age itself

  for (const key of 'AB' + 'AAA' + 'B') await button(page, key).tap();
  await expect(status(page)).toHaveText('Juo.');
  await expect(status(page)).toHaveText('HILPEÄ OLO');
  await expect(status(page)).toContainText('hiprakassa');
  for (const key of 'CAB' + 'AAA' + 'B') await button(page, key).tap();
  await expect(status(page)).toHaveText('MAAILMA PYÖRII');
  await expect(page.locator('body')).toHaveClass(/rocking/);
  await expect(status(page)).toContainText('humalassa');
  // Buttons can still be hit while the toy rocks. Playwright's own tap would wait for them to stand still.
  const { x, y, width, height } = (await button(page, 'A').boundingBox())!;
  await page.touchscreen.tap(x + width / 2, y + height / 2);
  await expect(status(page)).toContainText('leiki');

  const child = await grownPet(browser, 'PULLA', { adult: null, date });
  await answerAge(child, '17');
  for (const key of 'AB' + 'AA') await button(child, key).tap(); // back at the first of two rows
  await expect(status(child)).toHaveText('Valikko RUOKI: ATERIA');
});

test('spends an evening at the bar', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA', { adult: true, date: '2026-10-13T18:00:00Z' });
  for (const key of 'AAB') await button(page, key).tap();
  await pick(page, 'BAARI');
  await expect(status(page)).toHaveText('Valikko BAARI: 20 KOLIKKOA: TIKKA 0');
  for (const key of 'AB') await button(page, key).tap();
  await expect(status(page)).toContainText('KOLIKOT 20, PANOS 5');
  await button(page, 'B').tap();
  await expect(status(page)).toContainText(/SINÄ \d+, PANKKI \d+/);
  await expect(async () => {
    await button(page, 'B').tap();
    await expect(status(page)).toContainText(/VOITIT|VOITTAA|YLI/, { timeout: 300 });
  }).toPass();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).coins)).not.toBe(20);
});

test('takes the pet to the sauna and into the water', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA', { date: '2026-07-01T12:00:00Z' });
  await more(page, 'KOTI', 'SAUNA');
  await expect(status(page)).toHaveText('SAUNA: saisi olla lämpimämpi. A LÖYLYÄ C ULOS');
  for (let i = 0; i < 2; i++) {
    await button(page, 'A').tap();
    await page.waitForTimeout(700);
  }
  await expect(status(page)).toContainText('juuri sopiva');
  await page.waitForTimeout(2000);
  await button(page, 'C').tap();
  await expect(status(page)).toHaveText('JÄRVEEN!');
  await expect(status(page)).toContainText('LUNA (aikuinen)');
  expect((await savedPet(page)).happy).toBeGreaterThan(51);
});

test('unwraps the Santa hat at Christmas and wears it from then on', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA', { outfits: [], date: '2026-12-24T12:00:00Z' });
  await expect(status(page)).toContainText('Uutta päälle pantavaa: TONTTULAKKI');
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('#stage')).toBeHidden({ timeout: 10_000 });
  await page.waitForTimeout(1000);
  await button(page, 'B').tap();
  await expect(status(page)).toContainText('LUNA (aikuinen)');
  expect((await savedPet(page)).worn).toEqual(['santa']);
});

test('a lost phone is no loss: the pet comes back with its code', async ({ browser }) => {
  const old = await grownPet(browser, 'MÖYKKY');
  await old.evaluate(() => Object.assign(navigator, { share: async ({ text }: ShareData) => { document.title = text!; } }));
  await more(old, 'ASETUKSET', 'VARMUUSKOPIO');
  await expect(old.locator('#own-code')).toHaveText(/^\w{4}-\w{4}-\w{4}$/);
  await old.getByRole('button', { name: 'Vaihda helpompaan sanakoodiin' }).tap();
  await expect(old.locator('#backup-message')).toContainText('Tässä on uusi koodisi');
  await expect(old.locator('#own-code')).toHaveText(/^[A-ZÄÖ]+(-[A-ZÄÖ]+){3}$/);
  const code = (await old.locator('#own-code').textContent())!;
  // The whole message can be pasted on the new phone.
  await old.getByRole('button', { name: 'Lähetä koodi itselleni' }).tap();
  const shared = await old.title();
  expect(shared).toContain(code);
  await expect(old.locator('#backup-status')).toContainText('Tallennettu viimeksi');

  const context = await browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const next = await context.newPage();
  await installed(next);
  await next.goto('/');
  await next.getByRole('button', { name: 'Minulla on jo lemmikki' }).tap();
  await next.locator('#welcome-code').fill('AAAA-AAAA-AAAA');
  await next.getByRole('button', { name: 'Tuo lemmikkini tänne' }).tap();
  await expect(next.locator('#welcome-message')).toContainText('Koodi ei toimi');
  await next.locator('#welcome-code').fill(shared);
  await next.getByRole('button', { name: 'Tuo lemmikkini tänne' }).tap();
  // Asked again, because the copy doesn't have the answer. The introduction isn't needed twice.
  await next.locator('#age-input').fill('9');
  await next.locator('#age button').tap();
  await expect(status(next)).toContainText('MÖYKKY (aikuinen)');
  await more(next, 'ASETUKSET', 'VARMUUSKOPIO');
  await expect(next.locator('#own-code')).toHaveText(code); // the copy came along
});

test('relatives send a postcard and play ball', async ({ browser }) => {
  const [äiti, ville] = [await grownPet(browser, 'LUNA'), await grownPet(browser, 'PULLA')];
  let code = '';
  for (const [page, nick] of [[äiti, 'Äiti'], [ville, 'Ville']] as const) {
    await more(page, 'PERHE');
    await page.locator('#family-nick').fill(nick);
    if (code) await page.locator('#family-code').fill(code);
    await page.getByRole('button', { name: code ? 'Liity koodilla' : 'Perusta uusi perhe' }).tap();
    await expect(page.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
    code = (await page.locator('#family-invite').textContent())!;
    await page.getByRole('button', { name: 'Sulje' }).tap();
  }
  await pick(ville, 'PERHE', 'KORTIT JA PELIT', 'POSTIKORTTI', 'ÄITI', 'TSEMPPIÄ!');
  await ville.waitForTimeout(500);
  await button(ville, 'B').tap();
  await expect(status(ville)).toHaveText('KORTTI LÄHTI!');
  await button(ville, 'A').tap();
  await pick(ville, 'PALLO', 'ÄITI');
  await button(ville, 'B').tap();
  await expect(status(ville)).toContainText('1');

  await äiti.reload();
  await expect(status(äiti)).toContainText('VILLE: TSEMPPIÄ!');
  await äiti.waitForTimeout(1000);
  await button(äiti, 'C').tap();
  await expect(status(äiti)).toContainText('VILLE. '); // and the ball after the card
});

test('relatives share a yard, and give things to each other\'s collections', async ({ browser }) => {
  const [äiti, ville] = [await grownPet(browser, 'LUNA'), await grownPet(browser, 'PULLA')];
  // Ville has a perch to spare.
  await ville.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('pet-save')!);
    localStorage.setItem('pet-save', JSON.stringify({ ...save, book: { perch: 2 }, coins: 50 }));
  });
  await ville.reload();
  let code = '';
  for (const [page, nick] of [[äiti, 'Äiti'], [ville, 'Ville']] as const) {
    await more(page, 'PERHE');
    await page.locator('#family-nick').fill(nick);
    if (code) await page.locator('#family-code').fill(code);
    await page.getByRole('button', { name: code ? 'Liity koodilla' : 'Perusta uusi perhe' }).tap();
    await expect(page.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
    code = (await page.locator('#family-invite').textContent())!;
    await page.getByRole('button', { name: 'Sulje' }).tap();
  }
  await pick(ville, 'PERHE', 'YHTEINEN PIHA');
  await expect(status(ville)).toContainText('KASVAA TAVOITTEISTA');
  await button(ville, 'A').tap();
  await expect(status(ville)).toContainText('VILLE');
  await button(ville, 'B').tap();
  await expect(status(ville)).toContainText('PIHATONTTU 1/13');
  await button(ville, 'B').tap();
  await expect(status(ville)).toContainText('PAIKALLAAN');
  for (let i = 0; i < 4; i++) { await button(ville, 'C').tap(); await ville.waitForTimeout(100); }
  await more(ville, 'OMA LEMMIKKI', 'ALBUMI', 'KERÄILYKIRJA', 'KALAT');
  await button(ville, 'B').tap();
  await expect(status(ville)).toContainText('AHVEN. SINULLA ON 2');
  await button(ville, 'B').tap();
  await expect(status(ville)).toContainText('ÄITI');
  await button(ville, 'B').tap();
  await expect(status(ville)).toHaveText('LAHJA LÄHTI!');
  await ville.waitForTimeout(500);

  await äiti.reload();
  await expect(status(äiti)).toHaveText('VILLE: ANTOI SINULLE: UUSI: AHVEN');
  await äiti.waitForTimeout(1000);
  await button(äiti, 'C').tap();
  await more(äiti, 'PERHE', 'YHTEINEN PIHA');
  await button(äiti, 'A').tap();
  await expect(status(äiti)).toContainText('VILLE (PIHATONTTU)');
});

test('reminds of the backup code once, and shows it', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA', { reminded: false });
  await expect(status(page)).toContainText('OTA KOODI TALTEEN!', { timeout: 20_000 });
  await page.waitForTimeout(1000);
  await button(page, 'B').tap();
  await expect(page.locator('#own-code')).toHaveText(/^[A-ZÄÖ]+(-[A-ZÄÖ]+){3}$/);
  await expect(page.locator('#backup-title')).toBeFocused(); // and no keyboard covers it
  await expect(page.getByRole('button', { name: 'Vaihda helpompaan' })).toBeHidden();
  await page.locator('#backup-close').tap();
  await page.reload();
  await page.waitForTimeout(5000);
  await expect(status(page)).toContainText('LUNA (aikuinen)');
});

test('players from two families become friends with a code, and stop being ones', async ({ browser }) => {
  const [äiti, noora] = [await grownPet(browser, 'LUNA'), await grownPet(browser, 'KISU')];
  await more(äiti, 'PERHE');
  await äiti.locator('#family-nick').fill('Äiti');
  await äiti.getByRole('button', { name: 'Perusta uusi perhe' }).tap();
  await expect(äiti.locator('#friend-none')).toBeVisible();
  await äiti.getByRole('button', { name: 'Tee kaverikoodi' }).tap();
  await expect(äiti.locator('#friend-own-code')).toHaveText(/^\w{5}-\w{5}$/);
  const code = (await äiti.locator('#friend-own-code').textContent())!;
  await äiti.getByRole('button', { name: 'Sulje' }).tap();

  // Without a family of one's own.
  await more(noora, 'PERHE');
  await noora.locator('#family-nick').fill('Noora');
  await noora.locator('#family-code').fill('AAAAA-AAAAA');
  await noora.getByRole('button', { name: 'Liity koodilla' }).tap();
  await expect(noora.locator('#family-message')).toContainText('Koodilla ei löydy kaveria');
  await expect(noora.locator('#family-code')).toBeVisible();
  await noora.locator('#family-code').fill(code.toLowerCase());
  await noora.getByRole('button', { name: 'Liity koodilla' }).tap();
  await expect(noora.locator('#friend-list')).toContainText('ÄITI');
  await expect(noora.locator('#family-members')).toHaveText('NOORA');
  await expect.poll(() => noora.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).family.cards.length)).toBe(0);

  // Äiti hears of it at once.
  await äiti.reload();
  await expect(status(äiti)).toContainText('NOORA');
  await expect(status(äiti)).toContainText('OLLAAN KAVEREITA!');

  await noora.getByRole('button', { name: 'Poista: ÄITI' }).tap();
  await noora.getByRole('button', { name: 'Kyllä, poista: ÄITI' }).tap();
  await expect(noora.locator('#friend-none')).toBeVisible();
});

test('a pet goes on a trip and stays there over a reload', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA');
  await more(page, 'KOTI', 'MATKALLE', 'LAPPI');
  await expect(status(page)).toContainText('PALAA 3 TUNNIN PÄÄSTÄ');
  await button(page, 'B').tap();
  await expect(status(page)).toContainText('LAPPI. KOTONA');
  await page.reload();
  await expect(status(page)).toContainText('LAPPI. KOTONA');
  // Back when the time is up.
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('pet-save')!);
    localStorage.setItem('pet-save', JSON.stringify({ ...save, trip: { ...save.trip, until: Date.now() - 1000 } }));
  });
  await page.reload();
  await expect(status(page)).toContainText(/KOTONA TAAS! UUSI: /);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('pet-save')!).book).length)).toBe(1);
});

test('a visitor walks in while the host is looking, and the gift stays in the album', async ({ browser }) => {
  const [äiti, ville] = [await grownPet(browser, 'LUNA'), await grownPet(browser, 'PULLA')];
  let code = '';
  for (const [page, nick] of [[äiti, 'Äiti'], [ville, 'Ville']] as const) {
    await more(page, 'PERHE');
    await page.locator('#family-nick').fill(nick);
    if (code) await page.locator('#family-code').fill(code);
    await page.getByRole('button', { name: code ? 'Liity koodilla' : 'Perusta uusi perhe' }).tap();
    await expect(page.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
    code = (await page.locator('#family-invite').textContent())!;
    await page.getByRole('button', { name: 'Sulje' }).tap();
  }
  await äiti.reload(); // hears of the new member
  await expect(status(äiti)).toContainText('LUNA');
  await pick(ville, 'PERHE', 'KYLÄILE');
  await button(ville, 'B').tap();
  // Without touching anything.
  await expect(status(äiti)).toContainText('VILLE ON KYLÄSSÄ', { timeout: 15_000 });
  // Coffee together, on both phones.
  await button(äiti, 'C').tap();
  await button(äiti, 'B').tap();
  await pick(äiti, 'VIERAS: VILLE', 'TARJOA KAHVIT');
  await expect(status(ville)).toHaveText('ÄITI: KAHVILLE!', { timeout: 10_000 });
  await expect(status(ville)).toContainText('on kylässä', { timeout: 10_000 });
  await button(ville, 'B').tap();
  await pick(ville, 'MITÄ TUOT?', 'KUKKA');
  await expect(status(ville)).toContainText('LAHJA LÄHTI!');
  await expect(status(äiti)).toHaveText('VILLE: TOI KUKAN', { timeout: 15_000 });
  expect(await äiti.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).gifts)).toMatchObject([{ kind: 'flower', nick: 'VILLE' }]);
});

test('the family writes and draws on its wall, and a drawing goes as a gift', async ({ browser }) => {
  test.setTimeout(90_000); // two phones, and waits for news to travel
  const [äiti, ville] = [await grownPet(browser, 'LUNA'), await grownPet(browser, 'PULLA')];
  let code = '';
  for (const [page, nick] of [[äiti, 'Äiti'], [ville, 'Ville']] as const) {
    await more(page, 'PERHE');
    await page.locator('#family-nick').fill(nick);
    if (code) await page.locator('#family-code').fill(code);
    await page.getByRole('button', { name: code ? 'Liity koodilla' : 'Perusta uusi perhe' }).tap();
    await expect(page.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
    code = (await page.locator('#family-invite').textContent())!;
    await page.getByRole('button', { name: 'Sulje' }).tap();
  }
  await äiti.reload();
  await expect(status(äiti)).toContainText('LUNA');
  await pick(ville, 'PERHE', 'SEINÄ');
  await expect(status(ville)).toContainText('SEINÄ ON VIELÄ TYHJÄ');
  await button(ville, 'B').tap();
  await pick(ville, 'KIRJOITA');
  const send = ville.getByRole('button', { name: 'Laita seinälle' });
  await expect(ville.locator('#write-left')).toHaveText('60 merkkiä jäljellä');
  await send.tap();
  await expect(ville.locator('#write-message')).toHaveText('Kirjoita ensin jotain.');
  await ville.locator('#write-text').fill('katso kissa.fi');
  await send.tap();
  await expect(ville.locator('#write-message')).toContainText('Verkko-osoitteita');
  await ville.locator('#write-text').fill('Sauna on lämmin 😂');
  await send.tap();
  await expect(ville.locator('#write')).toBeHidden();
  await button(ville, 'A').tap();
  await expect(status(ville)).toContainText('VILLE,');
  await expect(status(ville)).toContainText('SAUNA ON LÄMMIN :D');
  // It turns up on the other phone without a touch.
  await expect(status(äiti)).toHaveText('SEINÄLLÄ ON UUTTA!', { timeout: 15_000 });

  const sketch = async (page: Page) => {
    const box = (await page.locator('#draw-sheet').boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 20, box.y + box.height - 20, { steps: 4 });
    await page.mouse.up();
  };
  await button(ville, 'B').tap();
  await pick(ville, 'PIIRRÄ');
  const hang = ville.getByRole('button', { name: 'Ripusta perheen seinälle' });
  await sketch(ville);
  await ville.getByRole('button', { name: 'Kumoa' }).tap();
  await hang.tap();
  await expect(ville.locator('#draw-message')).toHaveText('Piirrä ensin jotain.');
  await sketch(ville);
  await hang.tap();
  await expect(ville.locator('#draw')).toBeHidden();
  await button(ville, 'A').tap();
  await expect(status(ville)).toContainText('PIIRROS');
  await button(ville, 'C').tap();

  await pick(ville, 'KYLÄILE');
  await button(ville, 'B').tap();
  await expect(status(ville)).toContainText('on kylässä', { timeout: 10_000 });
  await button(ville, 'B').tap();
  await pick(ville, 'PIIRRÄ LAHJA');
  await sketch(ville);
  await ville.getByRole('button', { name: 'Anna lahjaksi' }).tap();
  await expect(status(äiti)).toHaveText('VILLE: PIIRSI SINULLE KUVAN!', { timeout: 15_000 });
  const [gift] = await äiti.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).gifts);
  expect(gift).toMatchObject({ kind: 'drawing', nick: 'VILLE' });
  expect(gift.art).toMatch(/^[\w-]{171}$/);
});

test('relatives take part in the drawing contest, and one tells a birthday', async ({ browser }) => {
  test.setTimeout(90_000);
  const [äiti, ville] = [await grownPet(browser, 'LUNA'), await grownPet(browser, 'PULLA')];
  let code = '';
  for (const [page, nick] of [[äiti, 'Äiti'], [ville, 'Ville']] as const) {
    await more(page, 'PERHE');
    await page.locator('#family-nick').fill(nick);
    if (code) await page.locator('#family-code').fill(code);
    await page.getByRole('button', { name: code ? 'Liity koodilla' : 'Perusta uusi perhe' }).tap();
    await expect(page.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
    code = (await page.locator('#family-invite').textContent())!;
    await page.getByRole('button', { name: 'Sulje' }).tap();
  }
  await pick(ville, 'PERHE', 'TAVOITTEET', 'PIIRROSKISA');
  await expect(status(ville)).toContainText('PIIRROSKISA: PIIRRÄ TÄLLÄ VIIKOLLA');
  await button(ville, 'B').tap();
  await expect(ville.locator('#draw-title')).toHaveText(/^Piirrä: \S+/);
  const box = (await ville.locator('#draw-sheet').boundingBox())!;
  await ville.mouse.move(box.x + 20, box.y + 20);
  await ville.mouse.down();
  await ville.mouse.move(box.x + box.width - 20, box.y + box.height - 20, { steps: 4 });
  await ville.mouse.up();
  await ville.getByRole('button', { name: 'Osallistu kisaan' }).tap();
  await expect(status(ville)).toHaveText('OLET MUKANA!');
  await expect(status(ville)).toContainText('1 PIIRROS');
  await äiti.reload();
  await expect(status(äiti)).toHaveText('SEINÄLLÄ ON UUTTA!');
  await expect(status(äiti)).toContainText('LUNA');
  await more(äiti, 'PERHE', 'TAVOITTEET', 'PIIRROSKISA');
  await expect(status(äiti)).toContainText('1 PIIRROS');
  await button(äiti, 'A').tap();
  await expect(status(äiti)).toContainText('VILLE, 1/1');
  await button(äiti, 'B').tap();
  await expect(status(äiti)).toContainText('<3 1');
  await button(äiti, 'C').tap();

  // The birthday window takes a day and a month, and nothing else.
  await pick(äiti, 'SYNTTÄRIT', 'OMA SYNTTÄRI');
  await expect(äiti.locator('#birthday')).toBeVisible();
  await äiti.getByRole('button', { name: 'Tallenna' }).tap();
  await expect(äiti.locator('#birthday-message')).toHaveText('Valitse päivä ja kuukausi.');
  const [, month, day] = (await äiti.evaluate(() => new Date().toISOString().slice(0, 10))).split('-') as [string, string, string];
  await äiti.locator('#birthday-day').selectOption(day);
  await äiti.locator('#birthday-month').selectOption(month);
  await äiti.getByRole('button', { name: 'Tallenna' }).tap();
  await expect(äiti.locator('#birthday')).toBeHidden();
  await expect(status(äiti)).toHaveText('TALLESSA!');
  await expect(status(äiti)).toContainText('OMA SYNTTÄRI');
  await äiti.reload();
  await expect(status(äiti)).toContainText('HYVÄÄ SYNTYMÄPÄIVÄÄ!');
  await ville.reload();
  await expect(status(ville)).toContainText('ÄITI VIETTÄÄ SYNTTÄREITÄ!');
});

test('looks back at the year around New Year, and shares it as a picture', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA', { date: '2026-12-30T12:00:00Z' });
  await page.evaluate(() => {
    const { year: _, ...old } = JSON.parse(localStorage.getItem('pet-save')!);
    localStorage.setItem('pet-save', JSON.stringify({ ...old, generation: 2 }));
  });
  await page.reload();
  await expect(status(page)).toContainText('VUOTESI 2026. KATSOTAAN, MITÄ KAIKKEA TAPAHTUI!');
  await page.waitForTimeout(1000);
  await button(page, 'B').tap();
  await expect(status(page)).toContainText('KASVATIT 2 LEMMIKKIÄ');
  await button(page, 'B').tap();
  await expect(status(page)).toContainText('ENNÄTYKSESI');
  await button(page, 'B').tap();
  await expect(status(page)).toContainText('KIITOS IHANASTA VUODESTA!');
  await button(page, 'B').tap();
  await expect(page.locator('#share-picture')).toHaveJSProperty('naturalWidth', 1080);
  await expect(page.locator('#share-picture')).toHaveAttribute('alt', /^Vuoteni 2026 ja 2 pikselilemmikkiä/);
  await page.getByRole('button', { name: 'Sulje' }).tap();
  await button(page, 'C').tap();
  await expect(status(page)).toContainText('LUNA');
  await page.reload();
  await page.waitForTimeout(800);
  await expect(status(page)).toContainText('LUNA');
});

test('after an update the next start opens a present with what is new, once', async ({ browser }) => {
  const page = await grownPet(browser, 'LUNA');
  await page.evaluate(() => {
    const { caughtUp: _, ...old } = JSON.parse(localStorage.getItem('pet-save')!);
    localStorage.setItem('pet-save', JSON.stringify(old));
  });
  await page.reload();
  await expect(status(page)).toContainText('UUTTA PELISSÄ! 13 UUTTA JUTTUA');
  await expect(page.locator('#stage')).toBeVisible();
  await expect(page.locator('#stage')).toBeHidden({ timeout: 15_000 });
  for (const title of ['PERHEEN SIRKUS', 'TARINASTA KIRJA', 'KEVÄÄLLÄ TULOSSA', 'OPETA TEMPPUJA', 'YHTEINEN TARINA', 'VUOTESI', 'PIIRROSKISA', 'SYNTTÄRIT', 'PERHEEN SEINÄ', 'PIIRROKSET', 'KYLÄSSÄ TAPAHTUU', 'PIKAVALIKKO', 'OIKEA SÄÄ']) {
    await button(page, 'B').tap();
    await expect(status(page)).toContainText(title);
  }
  await button(page, 'B').tap();
  await expect(status(page)).toContainText('LUNA');
  await page.reload();
  await expect(status(page)).toContainText('LUNA');
  await page.waitForTimeout(500);
  await expect(status(page)).toContainText('LUNA');
});

test('a pet learns a trick, and the family writes a story together', async ({ browser }) => {
  test.setTimeout(90_000); // three performances, and two phones
  const [äiti, ville] = [await grownPet(browser, 'LUNA'), await grownPet(browser, 'PULLA')];
  await more(äiti, 'OMA LEMMIKKI', 'TEMPUT', 'KUMARRUS');
  for (const [lesson, result] of [[1, 'HYVÄ ALKU!'], [2, 'MELKEIN ONNISTUI!'], [3, 'NYT SE OSAA TEMPUN!']] as const) {
    await expect(status(äiti)).toContainText(`OPPITUNTI ${lesson}/3`);
    for (const name of ['A', 'A', 'B']) await button(äiti, name).tap();
    await expect(status(äiti)).toContainText(result, { timeout: 8000 });
    await button(äiti, 'B').tap();
    await expect(status(äiti)).toContainText('KUMARRUS');
    if (lesson < 3) await button(äiti, 'B').tap();
  }
  await expect(status(äiti)).toContainText('OSAA');
  await äiti.reload();
  expect(await äiti.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).pet.tricks)).toEqual({ bow: 3 });

  let code = '';
  for (const [page, nick] of [[äiti, 'Äiti'], [ville, 'Ville']] as const) {
    await more(page, 'PERHE');
    await page.locator('#family-nick').fill(nick);
    if (code) await page.locator('#family-code').fill(code);
    await page.getByRole('button', { name: code ? 'Liity koodilla' : 'Perusta uusi perhe' }).tap();
    await expect(page.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
    code = (await page.locator('#family-invite').textContent())!;
    await page.getByRole('button', { name: 'Sulje' }).tap();
  }
  await äiti.reload();
  await expect(status(äiti)).toContainText('LUNA');
  await pick(ville, 'PERHE', 'TARINA');
  await expect(status(ville)).toContainText('OLIPA KERRAN');
  await button(ville, 'A').tap();
  await expect(status(ville)).toContainText('MITÄ SITTEN TAPAHTUI?');
  await button(ville, 'B').tap();
  await expect(ville.locator('#write-title')).toHaveText('Mitä sitten tapahtui?');
  await expect(ville.locator('#write-why')).toContainText('kuusi viimeisintä');
  await ville.locator('#write-text').fill('Kartta vei saunaan.');
  await ville.getByRole('button', { name: 'Seuraavaksi kuva' }).tap();
  await expect(ville.locator('#write')).toBeHidden();
  await pick(ville, 'PIIRRÄ KUVA');
  const box = (await ville.locator('#draw-sheet').boundingBox())!;
  await ville.mouse.move(box.x + 20, box.y + 20);
  await ville.mouse.down();
  await ville.mouse.move(box.x + box.width - 20, box.y + box.height - 20, { steps: 4 });
  await ville.mouse.up();
  await ville.getByRole('button', { name: 'Laita tarinaan' }).tap();
  await expect(ville.locator('#draw')).toBeHidden();
  await button(ville, 'A').tap();
  await expect(status(ville)).toContainText('VILLE 1/1: KARTTA VEI SAUNAAN. (PIIRROS)');
  await expect(status(äiti)).toContainText('TARINA JATKUU!', { timeout: 15_000 });
});

test('the family puts on a circus, hunts for eggs and makes a book of its story', async ({ browser }) => {
  test.setTimeout(90_000);
  const page = await grownPet(browser, 'LUNA', { date: '2026-04-04T12:00:00Z' });
  await more(page, 'PERHE');
  await page.locator('#family-nick').fill('Äiti');
  await page.getByRole('button', { name: 'Perusta uusi perhe' }).tap();
  await expect(page.locator('#family-invite')).toHaveText(/^\w{4}-\w{4}$/);
  await page.getByRole('button', { name: 'Sulje' }).tap();
  await pick(page, 'PERHE', 'YHTEINEN PIHA');
  await button(page, 'B').tap();
  await pick(page, 'SIRKUS', 'ALOITA ESITYS');
  await expect(status(page)).toContainText('TERVETULOA SIRKUKSEEN!');
  await expect(status(page)).toContainText('YRITTÄÄ PARHAANSA', { timeout: 8000 });
  await expect(status(page)).toContainText('KIITOS, KIITOS!', { timeout: 12_000 });
  await button(page, 'C').tap();
  await button(page, 'C').tap();
  await pick(page, 'MUNAJAHTI');
  for (let i = 0; i < 5; i++) {
    await expect(status(page)).toContainText(new RegExp(`${i}/5. MISSÄ MUNA ON\\? [ABC]$`), { timeout: 8000 });
    await button(page, (await status(page).textContent())!.trim().at(-1)!).tap();
    await expect(status(page)).toContainText('MUNA LÖYTYI!');
  }
  await expect(status(page)).toContainText('HUOMENNA LISÄÄ!', { timeout: 8000 });
  await page.reload();

  // A finished story, straight from the server's reply.
  await page.route('**/story', async (route) => {
    const from = await page.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).family.id);
    await route.fulfill({ json: { now: 2, pages: Array.from({ length: 8 }, (_, i) => ({ id: `page-000${i}`, story: 1, from, text: `SIVU ${i}, JOSSA TAPAHTUU PALJON KAIKENLAISTA JA VÄHÄN MUUTAKIN`, art: i % 2 ? null : 'A7'.repeat(85) + 'A', at: 1_770_000_000_000 + i })) } });
  });
  await more(page, 'PERHE', 'TARINA');
  await expect(status(page)).toContainText('TARINA 2');
  await button(page, 'B').tap();
  await pick(page, 'TARINA 1');
  await expect(status(page)).toContainText('TARINA 1. ');
  for (let i = 0; i < 10 && !(await status(page).textContent())!.includes('LOPPU'); i++) { await button(page, 'A').tap(); await page.waitForTimeout(150); }
  await button(page, 'B').tap();
  await pick(page, 'TALLENNA KIRJANA');
  await expect(page.locator('#share-title')).toHaveText('Meidän kuvakirja');
  await expect(page.locator('#share-picture')).toHaveAttribute('src', /^blob:/);
  await expect(page.locator('#share-save')).toHaveAttribute('download', 'tarina.png');
  expect(await page.locator('#share-picture').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalHeight > img.naturalWidth))).toBe(true);
  await page.getByRole('button', { name: 'Sulje' }).tap();
  await expect(page.locator('#share')).toBeHidden();
});
