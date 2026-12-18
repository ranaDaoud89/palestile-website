import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { parseArticles, articleSchema } from '../src/lib/articles';

const page = readFileSync('src/content/pages/73.md', 'utf8');
// the article files migrated from WordPress
const ORIGINAL_ARTICLES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];

describe('parseArticles', () => {
  it('pairs each image with the following link, in order', () => {
    const md = '![](/uploads/a.webp)\n\n[A](https://ex.com/a)\n\n\n\n![](/uploads/b.webp)\n\n[B  \n](https://ex.com/b)\n';
    expect(parseArticles(md)).toEqual([
      { title: 'A', url: 'https://ex.com/a', image: '/uploads/a.webp' },
      { title: 'B', url: 'https://ex.com/b', image: '/uploads/b.webp' },
    ]);
  });
  it('ignores a leading image that is not followed by a link and handles links without image', () => {
    const md = '![](/uploads/banner.webp)\n\n![](/uploads/a.webp)\n\n[A](https://ex.com/a)\n\n[C](https://ex.com/c)';
    expect(parseArticles(md)).toEqual([
      { title: 'A', url: 'https://ex.com/a', image: '/uploads/a.webp' },
      { title: 'C', url: 'https://ex.com/c' },
    ]);
  });
  it('finds 11 articles on the real page', () => {
    expect(parseArticles(page)).toHaveLength(11);
  });
});

describe('articleSchema', () => {
  it('rejects javascript: URLs and accepts https', () => {
    expect(articleSchema.safeParse({ title: 't', url: 'javascript:alert(1)' }).success).toBe(false);
    expect(articleSchema.safeParse({ title: 't', url: 'https://example.com' }).success).toBe(true);
  });
});

describe('migrated article files', () => {
  it('has at least the 11 migrated files (the CMS adds more), all valid', () => {
    const files = readdirSync('src/content/articles').filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThanOrEqual(11);
    for (const id of ORIGINAL_ARTICLES) expect(files, id).toContain(`${id}.json`);
    for (const f of files) expect(articleSchema.safeParse(JSON.parse(readFileSync(`src/content/articles/${f}`, 'utf8'))).success).toBe(true);
  });
});

describe('built /مقالات/', () => {
  it('lists every article as an external link with rel=noopener', () => {
    const html = readFileSync('dist/مقالات/index.html', 'utf8');
    for (const a of parseArticles(page)) {
      const re = new RegExp(`<a[^>]*href="${a.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&#38;|&amp;)')}"[^>]*>`);
      const tag = html.match(re)?.[0];
      expect(tag, a.title).toBeTruthy();
      expect(tag).toContain('rel="noopener"');
      expect(html).toContain(a.title);
    }
  });
});
