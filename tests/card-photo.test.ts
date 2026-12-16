import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import sharp from 'sharp';

describe('map card photos', () => {
  const html = readFileSync('dist/map/index.html', 'utf8');
  const markers: { id: string; image?: string }[] = JSON.parse(html.match(/id="markers-data"[^>]*>(.*?)<\/script>/s)![1]);
  it('never use a wide banner or pattern strip as the place photo', async () => {
    for (const m of markers.filter((x) => x.image)) {
      const { width, height } = await sharp(`public${m.image}`).metadata();
      expect(width! / height!, `${m.id} ${m.image}`).toBeLessThanOrEqual(2);
    }
  });
});
