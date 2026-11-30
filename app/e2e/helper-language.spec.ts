/**
 * Spanish as the translation ("helper") language: chosen in Settings, shown
 * next to the German text, in the text's line-by-line translation and in search.
 */
import { expect, test } from '@playwright/test';

test('Spanish translations replace English after choosing Español', async ({ page }) => {
  await page.goto('./settings');
  await page.getByLabel('Translation language').selectOption('es');

  await page.goto('./');
  const card = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Im Café', exact: true }) });
  await card.getByRole('button', { name: 'Download' }).click();
  await expect(card.getByText('Available offline')).toBeVisible({ timeout: 30_000 });
  await expect(card.getByText('En la cafetería')).toBeVisible();

  await page.goto('./unit/a1-01/item/noun.kaffee');
  await expect(page.locator('main')).toContainText('café');
  await expect(page.locator('main')).not.toContainText('coffee');

  // search in the helper language finds the text by its Spanish translation
  await page.goto(`./search?q=${encodeURIComponent('cuenta')}`);
  await expect(page.getByRole('link', { name: 'Im Café' }).first()).toBeVisible();
});
