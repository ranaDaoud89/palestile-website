import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('scaffold', () => {
  it('builds an Arabic RTL home page', () => {
    const html = readFileSync('dist/index.html', 'utf8');
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
  });
});
