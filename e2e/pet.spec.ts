import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.locator(`[data-button="${name}"]`);
const status = (page: Page) => page.getByRole('status');
const savedPet = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('pet-save')!).pet);

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => { throw error; });
});

test('an egg hatches, eats, and is remembered after a reload', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-05T10:00:00Z') });
  await page.goto('/');
  await expect(status(page)).toContainText('egg');

  await page.clock.fastForward('05:30');
  await page.clock.runFor(100);
  await expect(status(page)).toHaveText('It hatched!');
  await page.clock.runFor(4000);
  await expect(status(page)).toContainText('Your baby is');

  const before = (await savedPet(page)).hunger;
  await button(page, 'A').tap();
  await button(page, 'B').tap();
  await button(page, 'B').tap();
  expect((await savedPet(page)).hunger).toBeGreaterThan(before + 30);

  await page.goto('about:blank'); // really closed, not just in the background
  await page.clock.fastForward('03:00:00');
  await page.goto('/');
  await page.clock.runFor(4000);
  await expect(status(page)).toContainText('While you were away');
  await button(page, 'A').tap();
  await page.clock.runFor(100);
  await expect(status(page)).toContainText('Your child is');
});

test('one tap is one press, and the keyboard works too', async ({ page }) => {
  await page.goto('/');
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
    for (const key of 'AAAAAAAABAAAAB') await button(p, key).tap();
    await expect(p.getByRole('dialog')).toBeVisible();
  };
  await page.goto('/');
  for (const key of 'AAAAAAAABAAABCC') await button(page, key).tap();
  await expect(page.locator('body')).toHaveAttribute('data-shell', 'blue');
  await openBackup(page);
  const code = await page.locator('#backup-code').inputValue();

  const other = await (await browser.newContext()).newPage();
  await other.goto('http://localhost:4173');
  for (let i = 0; i < 8; i++) await other.keyboard.press('1');
  for (const key of ['2', '1', '1', '1', '1', '2']) await other.keyboard.press(key);
  await other.locator('#restore-code').fill('nonsense');
  await other.locator('#restore').click();
  await expect(other.getByRole('alert')).toContainText("doesn't work");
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
    for (const key of 'AAAAAAAABAB') await button(page, key).tap();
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
  await page.goto('/');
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
    const log = { tones: 0, session: { type: 'auto' } };
    Object.assign(window, { log });
    Object.defineProperty(navigator, 'audioSession', { value: log.session });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      if (this.context.state === 'running') log.tones++;
      start.call(this, when);
    };
  });
  await page.goto('/');
  await button(page, 'A').tap();
  await expect.poll(() => page.evaluate(() => (window as unknown as { log: object }).log))
    .toEqual({ tones: 1, session: { type: 'playback' } });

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
  await page.goto('/');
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
  await page.goto('/');
  for (const [width, height] of [[320, 568], [844, 390], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    const fits = await page.evaluate(() => {
      const box = document.querySelector('.shell')!.getBoundingClientRect();
      return box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth;
    });
    expect(fits, `${width}x${height}`).toBe(true);
  }
});
