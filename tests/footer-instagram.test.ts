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

describe('header Instagram link', () => {
  it('is the last item of the nav, as an icon with an Arabic accessible name', () => {
    const html = readFileSync('dist/about/index.html', 'utf8');
    const header = html.match(/<header class="site-header[^>]*>.*?<\/header>/s)![0];
    expect(header).toMatch(/<a [^>]*href="https:\/\/www\.instagram\.com\/palestile\/"[^>]*aria-label="إنستجرام PALESTILE"[^>]*>\s*<svg/);
    expect(header.lastIndexOf('instagram.com')).toBeGreaterThan(header.lastIndexOf('من نحن'));
  });
});
