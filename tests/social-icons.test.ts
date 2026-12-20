import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('social links', () => {
  const html = readFileSync('dist/مصنع-بلاط-العتيق-لبنان/index.html', 'utf8');
  it('render as icons with an accessible name, not as platform names', () => {
    expect(html).toMatch(/<a [^>]*class="social"[^>]*aria-label="إنستجرام"[^>]*><svg/);
    expect(html).not.toMatch(/>إنستجرام<\/a>/);
    expect(html).not.toMatch(/>لينكد إن<\/a>/);
  });
  it('keep the original destination', () => {
    expect(html).toContain('https://www.instagram.com/blatelatiq/');
  });
});
