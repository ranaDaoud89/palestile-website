import { describe, expect, it } from 'vitest';
import { entryPath } from '../src/lib/paths';

describe('entryPath', () => {
  it('uses oldPath when present', () => {
    expect(entryPath({ slug: 'x', date: '2026-12-18T10:00:00', oldPath: '/2026/11/13/x/' })).toBe('/2026/11/13/x/');
  });
  it('builds a date path for new posts', () => {
    expect(entryPath({ slug: 'x', date: '2026-12-18T10:00:00' })).toBe('/2026/12/18/x/');
  });
  it('makes slugs URL-safe', () => {
    expect(entryPath({ slug: 'a b/c', date: '2026-12-18' })).toBe('/2026/12/18/a-b-c/');
  });
  it('keeps Arabic letters', () => {
    expect(entryPath({ slug: 'بيت جدّي', date: '2026-01-02' })).toBe('/2026/01/02/بيت-جدّي/');
  });
});

import { readFileSync } from 'node:fs';
import { assertUniqueRoutes, isReservedRoute, slugPart } from '../src/lib/paths';

describe('entryPath refuses routes that cannot be built (I2)', () => {
  it('throws for a slug that is empty after sanitising', () => {
    for (const slug of ['؟', '---', '', ' ', '!!', '،؛']) {
      expect(() => entryPath({ slug, date: '2026-12-18T10:00:00' }), JSON.stringify(slug)).toThrow(/slug/);
    }
  });
  it('throws for a date that does not start with YYYY-MM-DD', () => {
    for (const date of ['', '18-12-2026', '2026/12/18', 'x']) {
      expect(() => entryPath({ slug: 'x', date }), date).toThrow(/date/);
    }
  });
  it('sanitises like the route: spaces and hyphens collapse', () => {
    expect(slugPart('a b')).toBe('a-b');
    expect(slugPart('a-b')).toBe('a-b');
  });
});

describe('isReservedRoute', () => {
  it('reserves the fixed pages, the homepage and the CMS/API/static folders', () => {
    for (const r of ['/', '/map/', '/أرشيف/', '/مقالات/', '/palestine-map/', '/404/', '/admin/', '/admin/x/', '/auth/', '/api/', '/api/github/x/', '/uploads/a/', '/icons/', '/_astro/']) {
      expect(isReservedRoute(r), r).toBe(true);
    }
  });
  it('does not reserve ordinary page and post routes', () => {
    for (const r of ['/about/', '/2025/05/12/صورة-من-معرض-حالة-ذاتية/', '/مصنع-اصلان-2/', '/mapx/']) expect(isReservedRoute(r), r).toBe(false);
  });
});

describe('assertUniqueRoutes (I2)', () => {
  const fm = (file: string) => {
    const t = readFileSync(file, 'utf8');
    const get = (k: string) => JSON.parse(new RegExp(`^${k}: (.*)$`, 'm').exec(t)![1]);
    return { slug: get('slug') as string, date: get('date') as string, oldPath: get('oldPath') as string };
  };

  it('throws when a new post takes a migrated post\'s URL, naming both entries', () => {
    const migrated = fm('src/content/posts/1052.md');
    const fresh = { slug: migrated.slug, date: migrated.date };
    expect(entryPath(fresh)).toBe(migrated.oldPath);
    expect(() =>
      assertUniqueRoutes([
        { name: 'posts/1052', route: entryPath(migrated) },
        { name: 'posts/2025-05-12-x', route: entryPath(fresh) },
      ]),
    ).toThrow(/posts\/1052.*posts\/2025-05-12-x|posts\/2025-05-12-x.*posts\/1052/);
  });
  it('throws when two new slugs collapse to the same route', () => {
    const a = entryPath({ slug: 'a b', date: '2026-12-18' });
    const b = entryPath({ slug: 'a-b', date: '2026-12-18' });
    expect(() => assertUniqueRoutes([{ name: 'posts/one', route: a }, { name: 'posts/two', route: b }])).toThrow(/posts\/one/);
  });
  it('throws for an empty or reserved route', () => {
    expect(() => assertUniqueRoutes([{ name: 'pages/x', route: '/' }])).toThrow(/pages\/x/);
    expect(() => assertUniqueRoutes([{ name: 'pages/x', route: '' }])).toThrow(/pages\/x/);
    expect(() => assertUniqueRoutes([{ name: 'posts/y', route: '/admin/' }])).toThrow(/posts\/y/);
    expect(() => assertUniqueRoutes([{ name: 'posts/y', route: '/map/' }])).toThrow(/posts\/y/);
  });
  it('accepts distinct ordinary routes', () => {
    expect(() => assertUniqueRoutes([{ name: 'a', route: '/about/' }, { name: 'b', route: '/2026/12/18/x/' }])).not.toThrow();
  });
});
