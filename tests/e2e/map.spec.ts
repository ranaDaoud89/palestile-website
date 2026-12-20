import { readMarkers } from '../helpers/markers';
import { test, expect } from '@playwright/test';

const markers = readMarkers();
const total = markers.length;
const factories = markers.filter((m) => m.category === 'factory').length;
const withPage = markers.filter((m) => m.pageSlug).length;

const represented = (page: import('@playwright/test').Page) => page.locator('.pin').count();

test('map shows one pin per place, filters by category and opens a card', async ({ page }) => {
  await page.goto('/map/');
  await expect.poll(() => represented(page)).toBe(total);
  await expect(page.locator('.cluster')).toHaveCount(0);

  // one kind at a time; pressing it again goes back to everything
  await page.getByRole('button', { name: /مصانع/ }).click();
  await expect.poll(() => represented(page)).toBe(factories);
  await expect(page.locator('[data-filter-status]')).toHaveText(`يظهر ${factories} من ${total}`);
  await page.getByRole('button', { name: /مصانع/ }).click();
  await expect.poll(() => represented(page)).toBe(total);

  // only places with a page of their own
  await page.getByRole('button', { name: /بس الأماكن اللي إلها صفحة/ }).click();
  await expect.poll(() => represented(page)).toBe(withPage);
  await page.getByRole('button', { name: /بس الأماكن اللي إلها صفحة/ }).click();
  await expect.poll(() => represented(page)).toBe(total);

  // the places list selects a marker: the map zooms until it stands alone and the card opens
  await page.locator('[data-places] summary').click();
  const card = page.locator('[data-card]');
  await page.locator('[data-places] a[data-place]', { hasText: 'متحف التراث الفلسطيني' }).first().click();
  await expect(card).toBeVisible();
  await expect(card.getByRole('link', { name: 'اقرأ المزيد' })).toBeVisible();
  await expect(page.locator('.pin.is-selected')).toHaveCount(1);

  // filtering to another kind closes the card of a marker it hides
  await page.getByRole('button', { name: /فنانون/ }).click();
  await expect(card).toBeHidden();
  await page.getByRole('button', { name: /كل الأماكن/ }).click();

  // a marker with only an outside website links out
  await page.locator('[data-places] a[data-place]', { hasText: 'دارة الفنون' }).first().click();
  await expect(card.getByRole('link', { name: 'الموقع الخارجي' })).toHaveAttribute('href', 'https://daratalfunun.org/');
  // a marker without any link shows a card but no link
  await page.locator('[data-places] [data-place]', { hasText: "Red's" }).first().click();
  await expect(card.locator('[data-link]')).toBeHidden();
});

test('search finds a place, opens its card, and re-enables a hidden category', async ({ page }) => {
  await page.goto('/map/');
  const input = page.getByRole('combobox', { name: /ابحث/ });
  await expect(input).toBeVisible();

  await input.fill('اصلان'); // hamza-insensitive
  const option = page.getByRole('option', { name: /مصنع أصلان/ });
  await expect(option).toBeVisible();
  await option.click();
  const card = page.locator('[data-card]');
  await expect(card).toBeVisible();
  await expect(card.locator('[data-title]')).toHaveText('مصنع أصلان');

  // show only houses, then search for a factory: the filters clear and the pin is selected
  await page.getByRole('button', { name: /بيوت/ }).click();
  await input.fill('أصلان');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: /كل الأماكن/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.pin.is-selected')).toHaveCount(1);

  // nothing matches: an explanatory row, no crash
  await input.fill('zzzz');
  await expect(page.locator('[data-search-results] .empty')).toBeVisible();
});
