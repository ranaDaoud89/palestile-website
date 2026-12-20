import { readdirSync, readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const files = (d: string) => readdirSync(d).filter((f) => f.endsWith('.md'));

describe('extracted content', () => {
  it('has 42 pages and 61 posts', () => {
    expect(files('src/content/pages')).toHaveLength(42);
    expect(files('src/content/posts')).toHaveLength(61);
  });
  it('has no wp-content URLs left and every file has oldPath', () => {
    for (const d of ['src/content/pages', 'src/content/posts']) {
      for (const f of files(d)) {
        const t = readFileSync(`${d}/${f}`, 'utf8');
        expect(t, f).not.toContain('palestile.com/wp-content');
        expect(t, f).toMatch(/^oldPath: /m);
      }
    }
  });
});
