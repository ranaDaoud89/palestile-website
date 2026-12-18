import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const urls: string[] = JSON.parse(readFileSync('tests/fixtures/sitemap-urls.json', 'utf8'));
const redirects = existsSync('public/_redirects') ? readFileSync('public/_redirects', 'utf8') : '';

describe('old URLs', () => {
  it('every URL in the live sitemap has a built page or a redirect rule', () => {
    for (const u of urls) {
      const built = existsSync(`dist${u}index.html`);
      const ruled = redirects.split('\n').some((l) => l.startsWith(u + ' '));
      expect(built || ruled, u).toBe(true);
    }
  });
  it('redirects old WordPress category listings to the matching sections', () => {
    expect(redirects).toMatch(/^\/category\/blog\/\s+\/مقالات\/\s+301$/m);
    expect(redirects).toMatch(/^\/category\/\S*archive\S*\/\s+\/أرشيف\/\s+301$/m);
  });
});

describe('404 and extra redirects', () => {
  it('builds a 404 page', () => expect(existsSync('dist/404.html')).toBe(true));
  it('redirects WordPress slug aliases to the -2 pages', () => {
    expect(redirects).toMatch(/^\/ماي-مراد\/ \/ماي-مراد-2\/ 301$/m);
    expect(redirects).toMatch(/^\/مصنع-اصلان\/ \/مصنع-اصلان-2\/ 301$/m);
  });
});

describe('videos', () => {
  it('no page still depends on WordPress video hosting', () => {
    for (const f of ['444', '2599']) expect(readFileSync(`src/content/pages/${f}.md`, 'utf8')).not.toMatch(/videopress|videos\.files\.wordpress/);
    expect(existsSync('public/uploads/videos/sofi.mp4') && existsSync('public/uploads/videos/mosque.mp4')).toBe(true);
  });
});

describe('/palestine-map/', () => {
  const html = existsSync('dist/palestine-map/index.html') ? readFileSync('dist/palestine-map/index.html', 'utf8') : '';
  const img = (html.match(/<img[^>]*>/g) ?? []).find((t) => t.includes("palestine_map")) ?? ""; // the page header now holds the logo image, so pick the map by name
  const kb = (p: string) => statSync(`dist${decodeURI(p)}`).size / 1024;

  it('serves phones a small image: src and the 480w/960w candidates are under 500 KB', () => {
    const src = /\ssrc="([^"]+)"/.exec(img)?.[1] ?? '';
    const cands = [...(/srcset="([^"]+)"/.exec(img)?.[1] ?? '').matchAll(/(\S+)\s+(\d+)w/g)].map((m) => ({ url: m[1], w: +m[2] }));
    expect(kb(src)).toBeLessThan(500);
    for (const c of cands.filter((c) => c.w <= 960)) expect(kb(c.url), c.url).toBeLessThan(500);
    expect(cands.length).toBeGreaterThanOrEqual(3);
  });
  it('links to the full-resolution image', () => {
    expect(html).toMatch(/<a [^>]*href="\/uploads\/2026\/02\/palestine_map-full\.webp"/);
  });
});
