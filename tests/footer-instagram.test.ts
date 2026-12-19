import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('footer Instagram link', () => {
  for (const page of ['index.html', 'map/index.html', 'about/index.html']) {
    it(`is on dist/${page} as an icon with an Arabic accessible name`, () => {
      const html = readFileSync(`dist/${page}`, 'utf8');
      const footer = html.match(/<footer class="site-footer">.*?<\/footer>/s)![0];
      expect(footer).toMatch(/<a [^>]*href="https:\/\/www\.instagram\.com\/palestile\/"[^>]*aria-label="إنستجرام PALESTILE"[^>]*>\s*<svg/);
      expect(footer).toMatch(/rel="noopener noreferrer"/);
    });
  }
});
