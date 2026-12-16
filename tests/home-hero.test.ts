import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('home hero', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  it('says what the site is, in a line under the proverb', () => {
    expect(html).toMatch(/class="lede[^"]*"[^>]*>[^<]*أرشيف وخريطة[^<]*بلاط/);
  });
  it('never shows the "literal meaning" label without the meaning after it', () => {
    expect(html).not.toMatch(/المعنى الحرفي\s*<\/p>/);
  });
});
