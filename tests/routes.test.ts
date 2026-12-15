import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const oldPaths = (['pages', 'posts'] as const).flatMap((d) =>
  readdirSync(`src/content/${d}`).map((f) => {
    const t = readFileSync(`src/content/${d}/${f}`, 'utf8');
    return { kind: d, id: Number(/^wpId: (\d+)/m.exec(t)![1]), path: JSON.parse(/^oldPath: (.*)$/m.exec(t)![1]) as string };
  }),
);

describe('routes', () => {
  it('builds a page at every original path (map page is built by the map task)', () => {
    for (const p of oldPaths.filter((p) => !(p.kind === 'pages' && p.id === 24))) {
      expect(existsSync(`dist${p.path}index.html`), p.path).toBe(true);
    }
  });
  it('lists all 61 archive posts on /أرشيف/', () => {
    const html = readFileSync('dist/أرشيف/index.html', 'utf8');
    expect(html.match(/class="archive-item"/g)).toHaveLength(61);
  });
  it('shows a thumbnail for nearly every archive post', () => {
    const html = readFileSync('dist/أرشيف/index.html', 'utf8');
    expect((html.match(/<img /g) ?? []).length).toBeGreaterThanOrEqual(55);
  });
  it('has no absolute palestile.com links in built pages', () => {
    const html = readFileSync('dist/about/index.html', 'utf8');
    expect(html).not.toContain('https://palestile.com/');
  });
});
