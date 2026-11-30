/**
 * The offline promise of the app, end to end: download a unit, lose the
 * network, and keep studying it — reading a text with tap-to-gloss,
 * searching it, and practising flashcards whose answers are stored.
 */
import { expect, test, type Page } from '@playwright/test';

const UNIT = 'a1-01';
const UNIT_TITLE = 'Im Café';
const TEXT_ID = 'text.a1-01-im-cafe';

/** Wait until the service worker controls the page (the app shell is cached). */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
}

test('download a unit, go offline, study it', async ({ page, context }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // ---- online: open the course and download one unit
  await page.goto('./');
  await waitForServiceWorker(page).catch(async () => {
    // first visit: the worker installs, then takes over after a reload
    await page.reload();
    await waitForServiceWorker(page);
  });

  const card = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: UNIT_TITLE, exact: true }) });
  await card.getByRole('button', { name: 'Download' }).click();
  await expect(card.getByText('Available offline')).toBeVisible({ timeout: 30_000 });

  // ---- offline from here on
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible();

  // a deep link works offline (served by the service worker)
  await page.goto(`./unit/${UNIT}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(UNIT_TITLE);
  await expect(page.getByText(/0 of \d+ words started/)).toBeVisible();

  // read a text: German lines, tap a word → its meaning
  await page.goto(`./unit/${UNIT}/item/${TEXT_ID}`);
  const text = page.locator('article.text');
  await expect(text).toContainText('Kaffee');
  const word = text.locator('button.gloss', { hasText: 'Kaffee' }).first();
  await word.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('coffee');
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();

  // search finds the downloaded text by its full text, offline
  await page.goto(`./search?q=${encodeURIComponent('hätte gern')}`);
  await expect(page.locator('mark', { hasText: 'hätte' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: UNIT_TITLE }).first()).toBeVisible();

  // practise flashcards of the unit
  await page.goto(`./review?unit=${UNIT}`);
  await page.getByRole('button', { name: 'Start' }).first().click();
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    await page.getByRole('button', { name: /^Good/ }).click();
  }
  await page.getByRole('button', { name: 'End' }).click();
  await expect(page.getByText('Well done!')).toBeVisible();

  // the answers are stored on the device: progress survives a reload, still offline
  await page.goto(`./unit/${UNIT}`);
  await page.reload();
  await expect(page.getByText(/[1-9]\d* of \d+ words started/)).toBeVisible();

  expect(errors).toEqual([]);
});
