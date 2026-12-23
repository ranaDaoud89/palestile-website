import { readMarkers } from '../helpers/markers';
import { test, expect } from '@playwright/test';

const total = readMarkers().length;

test('alternative map: the list follows the region, opens a place by keyboard and returns', async ({ page }) => {
  await page.goto('/map/explore/');
  const rows = page.locator('.x-item');
  await expect(rows).toHaveCount(total);

  // jumping to Jerusalem narrows the list to what is on screen
  await page.locator('[data-region="jerusalem"]').click();
  await expect.poll(() => rows.count()).toBeLessThan(total);
  await expect(page.locator('[data-count]')).toContainText('ظاهر على الخريطة');

  // keyboard: open a place, then Escape back to the same row
  const first = rows.first();
  const name = await first.locator('strong').textContent();
  await first.focus();
  await page.keyboard.press('Enter');
  const detail = page.locator('[data-detail]');
  await expect(detail).toBeVisible();
  await expect(detail.locator('h2')).toHaveText(name!);
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();

  // search looks everywhere, not only in the visible part of the map
  await page.getByPlaceholder('ابحث عن مكان').fill('ماي مراد');
  await expect(rows).toHaveCount(1);
});

test('alternative map shows the places list when tiles are unreachable', async ({ page }) => {
  await page.route('**/tiles.openfreemap.org/**', (r) => r.abort());
  await page.goto('/map/explore/');
  await expect(page.locator('[data-places]')).toHaveAttribute('open', '');
});
