import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('place pages', () => {
  const html = readFileSync('dist/متحف-التراث-الفلسطيني/index.html', 'utf8');
  it('show the category and a link back to the place on the map', () => {
    expect(html).toContain('class="place-meta"');
    expect(html).toMatch(/href="\/map\/#place-9"[^>]*>[^<]*شوفيه على الخريطة/);
  });
  it('show only the Arabic part of the address', () => {
    expect(html).toContain('مدرسة دار الطفل العربي - القدس');
    expect(html).not.toContain('Abo Obaida');
  });
  it('are not added to ordinary articles', () => {
    const page = readFileSync('dist/palestine-map/index.html', 'utf8');
    expect(page).not.toContain('class="place-meta"');
  });
});
