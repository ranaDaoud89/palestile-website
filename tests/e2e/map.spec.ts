import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const markers: { category: string }[] = JSON.parse(readFileSync('src/data/markers.json', 'utf8'));
const total = markers.length;
const factories = markers.filter((m) => m.category === 'factory').length;

test('map shows every marker, filters by category and opens a card', async ({ page }) => {
  await page.goto('/map/');
  const pins = page.locator('.pin');
  await expect(pins).toHaveCount(total);

  await page.getByRole('button', { name: /مصانع/ }).click();
  await expect(page.locator('.pin:visible')).toHaveCount(total - factories);
  await page.getByRole('button', { name: /مصانع/ }).click();
  await expect(page.locator('.pin:visible')).toHaveCount(total);

  // a marker that has a page shows "اقرأ المزيد"
  // keyboard activation: pins in Jerusalem overlap at the default zoom, and this also proves keyboard access
  await page.locator('.pin[aria-label="متحف التراث الفلسطيني"]').first().focus();
  await page.keyboard.press('Enter');
  const card = page.locator('[data-card]');
  await expect(card).toBeVisible();
  await expect(card.getByRole('link', { name: 'اقرأ المزيد' })).toBeVisible();

  // a marker with only an outside website links out
  await page.locator('.pin[aria-label="دارة الفنون"]').first().focus();
  await page.keyboard.press('Enter');
  await expect(card.getByRole('link', { name: 'الموقع الخارجي' })).toHaveAttribute('href', 'https://daratalfunun.org/');
  // a marker without any link shows a card but no link
  await page.locator('.pin[aria-label="Red\'s"]').first().focus();
  await page.keyboard.press('Enter');
  await expect(card.locator('[data-link]')).toBeHidden();
});
