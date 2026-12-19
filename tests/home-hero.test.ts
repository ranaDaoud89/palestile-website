import { readFileSync, readdirSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('home slideshow', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  it('has the five slides of the original home page, in order', () => {
    const imgs = [...html.matchAll(/class="slide"[^>]*>\s*<img[^>]*src="(\/brand\/slides\/slide-\d\.webp)"/g)].map((m) => m[1]);
    expect(imgs).toEqual([1, 2, 3, 4, 5].map((n) => `/brand/slides/slide-${n}.webp`));
  });
  it('only the first slide loads eagerly, and every slide has alt text', () => {
    const tags = (html.match(/<img[^>]*>/g) ?? []).filter((t) => /slide-\d\.webp/.test(t));
    expect(tags).toHaveLength(5);
    expect(tags.every((t) => /alt="[^"]+"/.test(t))).toBe(true);
    expect(tags.filter((t) => t.includes('loading="lazy"'))).toHaveLength(4);
    expect(tags[0]).toContain('loading="eager"');
  });
  it('has previous, next and one dot per slide, labelled in Arabic', () => {
    expect(html).toContain('aria-label="الشريحة السابقة"');
    expect(html).toContain('aria-label="الشريحة التالية"');
    expect((html.match(/<button[^>]*data-dot/g) ?? []).length).toBe(5);
  });
  it('keeps the proverb as the page heading and says what the site is', () => {
    expect(html).toMatch(/<h1[^>]*>لفرشتلك الأرض ورد<\/h1>/);
    expect(html).toMatch(/class="lede[^"]*"[^>]*>[^<]*أرشيف وخريطة[^<]*بلاط/);
  });
});

describe('home page claims', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  it('does not say every place has a page', () => {
    expect(html).not.toContain('كل مكان إله صفحته');
  });
  it('states how many places really have their own page', () => {
    const dir = 'src/content/markers';
    const all = readdirSync(dir).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
    const withPage = all.filter((m) => m.pageSlug).length;
    expect(html).toContain(`${all.length} مكانًا على الخريطة، ${withPage} منها إلها صفحة.`);
  });
});
