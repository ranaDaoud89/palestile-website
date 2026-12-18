import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('site header (the original site\'s design)', () => {
  const html = readFileSync('dist/about/index.html', 'utf8');
  const header = html.match(/<header class="site-header[^>]*>.*?<\/header>/s)![0];
  it('shows the PALESTILE wordmark and tile image, linking home', () => {
    expect(header).toMatch(/<a [^>]*href="\/"[^>]*>\s*<img[^>]*src="\/brand\/logo\.webp"[^>]*alt="PALESTILE"/);
  });
  it('lists the sections in the nav below it, without a separate home link', () => {
    const links = [...header.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => m[2]);
    expect(links).toEqual(['الخريطة', 'الأرشيف', 'مقالات', 'من نحن']);
  });
  it('marks the current page', () => {
    expect(header).toMatch(/aria-current="page"[^>]*>من نحن/);
  });
});
