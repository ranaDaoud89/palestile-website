import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { postDate, articleDate } from '../src/lib/date-field';
import { articleSchema } from '../src/lib/articles';

const fm = (line: string) => (yaml.load(`${line}\n`) as { date: unknown }).date;

describe('date-field', () => {
  it('js-yaml turns unquoted dates into Date (the problem being guarded)', () => {
    expect(fm('date: 2026-12-18T10:00:00')).toBeInstanceOf(Date);
    expect(fm('date: 2026-12-18')).toBeInstanceOf(Date);
  });
  it('posts: unquoted datetime and date become strings', () => {
    expect(postDate(fm('date: 2026-12-18T10:00:00'))).toBe('2026-12-18T10:00:00');
    expect(postDate(fm('date: 2026-12-18'))).toBe('2026-12-18T00:00:00');
  });
  it('quoted strings pass through untouched', () => {
    expect(postDate(fm('date: "2025-08-08T17:38:14"'))).toBe('2025-08-08T17:38:14');
    expect(articleDate(fm('date: "2026-11-02"'))).toBe('2026-11-02');
  });
  it('articles: midnight Date becomes YYYY-MM-DD, otherwise full datetime', () => {
    expect(articleDate(fm('date: 2026-12-18'))).toBe('2026-12-18');
    expect(articleDate(fm('date: 2026-12-18T10:00:00'))).toBe('2026-12-18T10:00:00');
  });
  it('articleSchema accepts an unquoted date from front matter', () => {
    const r = articleSchema.parse({ title: 't', url: 'https://a.example/x', date: fm('date: 2026-12-18') });
    expect(r.date).toBe('2026-12-18');
    expect(articleSchema.parse({ title: 't', url: 'https://a.example/x' }).date).toBeUndefined();
  });
});
