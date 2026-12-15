import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('design system', () => {
  it('links the five main sections from the home page', () => {
    const html = readFileSync('dist/index.html', 'utf8');
    for (const href of ['href="/"', 'href="/map/"', 'href="/أرشيف/"', 'href="/مقالات/"', 'href="/about/"']) {
      expect(html, href).toContain(href);
    }
  });
  it('defines the core color tokens', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8');
    for (const v of ['--color-bg', '--color-ink', '--color-accent']) expect(css, v).toContain(v + ':');
  });
});
