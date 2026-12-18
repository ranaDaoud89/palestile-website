import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { entrySchema } from '../src/lib/entry-schema';

const base = { title: 't', slug: 'x', date: '2026-12-18T10:00:00', category: 'archive' };
const ok = (d: Record<string, unknown>) => entrySchema.safeParse(d).success;

describe('entrySchema (I2)', () => {
  it('accepts a new post and a migrated one', () => {
    expect(ok(base)).toBe(true);
    expect(ok({ ...base, wpId: 1052, oldPath: '/2025/05/12/صورة/' })).toBe(true);
    expect(ok({ ...base, wpId: 7, oldPath: '/about/' })).toBe(true);
  });
  it('requires the date to start with YYYY-MM-DD', () => {
    for (const date of ['', '18/12/2026', 'tomorrow']) expect(ok({ ...base, date }), date).toBe(false);
    expect(ok({ ...base, date: new Date('2026-12-18T10:00:00Z') })).toBe(true);
  });
  it('only allows a date-shaped oldPath unless the entry has a wpId', () => {
    expect(ok({ ...base, oldPath: '/2026/12/18/x/' })).toBe(true);
    expect(ok({ ...base, oldPath: '/about/' })).toBe(false);
    expect(ok({ ...base, oldPath: '/2026/12/18/' })).toBe(false);
  });
  it('never allows a reserved oldPath, even with a wpId', () => {
    for (const oldPath of ['/', '/admin/', '/api/github/', '/map/', '/auth/']) {
      expect(ok({ ...base, wpId: 9, oldPath }), oldPath).toBe(false);
    }
  });
  it('treats an empty or null wpId/oldPath (hidden Decap fields) as absent (M4)', () => {
    for (const v of ['', null]) {
      const r = entrySchema.safeParse({ ...base, wpId: v, oldPath: v });
      expect(r.success, String(v)).toBe(true);
      expect(r.data!.wpId).toBeUndefined();
      expect(r.data!.oldPath).toBeUndefined();
    }
    expect(ok({ ...base, wpId: 'abc' })).toBe(false);
  });
  it('accepts every migrated page and post', () => {
    for (const d of ['pages', 'posts']) {
      for (const f of readdirSync(`src/content/${d}`)) {
        const fm = parse(readFileSync(`src/content/${d}/${f}`, 'utf8').split('---')[1]);
        const r = entrySchema.safeParse(fm);
        expect(r.success, `${d}/${f}: ${JSON.stringify(r.error?.issues)}`).toBe(true);
      }
    }
  });
});

describe('entrySchema: dedicated pages', () => {
  it('lets only the dedicated WordPress page own its reserved route', () => {
    expect(ok({ ...base, wpId: 1977, oldPath: '/palestine-map/' })).toBe(true);
    expect(ok({ ...base, wpId: 24, oldPath: '/map/' })).toBe(true);
    expect(ok({ ...base, wpId: 25, oldPath: '/map/' })).toBe(false);
    expect(ok({ ...base, wpId: 24, oldPath: '/admin/' })).toBe(false);
  });
});

import { fileId } from '../src/lib/entry-schema';

describe('fileId (I2)', () => {
  // Astro's default glob id is the front-matter slug, so two files with one slug silently overwrite
  // each other before any route check runs; the file name is unique by construction.
  it('uses the file name, not the slug', () => {
    expect(fileId({ entry: '1052.md' })).toBe('1052');
    expect(fileId({ entry: '2026-12-18-صورة.md' })).toBe('2026-12-18-صورة');
  });
  it('is the id of the pages and posts collections', () => {
    const src = readFileSync('src/content.config.ts', 'utf8');
    for (const c of ['pages', 'posts']) expect(src).toMatch(new RegExp(`${c}: defineCollection\\(\\{ loader: glob\\(\\{[^}]*generateId: fileId`));
  });
});
