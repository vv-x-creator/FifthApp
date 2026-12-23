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

  await page.clock.fastForward('03:00:00');
  await page.reload();
  await page.clock.runFor(4000);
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
