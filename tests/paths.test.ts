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
