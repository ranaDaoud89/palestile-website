import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const markers: { category: string }[] = JSON.parse(readFileSync('src/data/markers.json', 'utf8'));
const total = markers.length;
const factories = markers.filter((m) => m.category === 'factory').length;

// pins stand for one place each; a cluster stands for the number printed on it
const represented = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () => document.querySelectorAll('.pin').length + [...document.querySelectorAll('.cluster')].reduce((s, c) => s + Number(c.textContent), 0),
  );

test('map clusters nearby places, filters by category and opens a card', async ({ page }) => {
  await page.goto('/map/');
  await expect.poll(() => represented(page)).toBe(total);
  expect(await page.locator('.cluster').count()).toBeGreaterThan(0); // Jerusalem is not 40 loose pins

  await page.getByRole('button', { name: /مصانع/ }).click();
  await expect.poll(() => represented(page)).toBe(total - factories);
  await page.getByRole('button', { name: /مصانع/ }).click();
  await expect.poll(() => represented(page)).toBe(total);

  // the places list selects a marker: the map zooms until it stands alone and the card opens
  await page.locator('[data-places] summary').click();
  const card = page.locator('[data-card]');
  await page.locator('[data-places] a[data-place]', { hasText: 'متحف التراث الفلسطيني' }).first().click();
  await expect(card).toBeVisible();
  await expect(card.getByRole('link', { name: 'اقرأ المزيد' })).toBeVisible();
  await expect(page.locator('.pin.is-selected')).toHaveCount(1);

  // hiding the selected marker's category closes its card
  await page.getByRole('button', { name: /بيوت/ }).click();
  await expect(card).toBeHidden();
  await page.getByRole('button', { name: /بيوت/ }).click();

  // a marker with only an outside website links out
  await page.locator('[data-places] a[data-place]', { hasText: 'دارة الفنون' }).first().click();
  await expect(card.getByRole('link', { name: 'الموقع الخارجي' })).toHaveAttribute('href', 'https://daratalfunun.org/');
  // a marker without any link shows a card but no link
  await page.locator('[data-places] [data-place]', { hasText: "Red's" }).first().click();
  await expect(card.locator('[data-link]')).toBeHidden();
});
