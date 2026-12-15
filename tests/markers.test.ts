import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { normalizeTitle, matchPage, cleanAddress, type Marker } from '../src/lib/markers';

const pages = [
  { slug: 'a', title: 'متحف التراث الفلسطيني' },
  { slug: 'b', title: 'دعاءأبو سعدة' },
  { slug: 'c', title: 'مصنع اصلان' },
  { slug: 'd', title: 'بيت عائلة بزبرت (الحسيني)' },
];

describe('normalizeTitle', () => {
  it('ignores stray tabs and spaces', () => {
    expect(normalizeTitle('بيت عائلة بزبزت\t')).toBe(normalizeTitle('بيت عائلة بزبزت'));
  });
  it('unifies alef forms and removes tashkeel', () => {
    expect(normalizeTitle('مصنع أصلان')).toBe(normalizeTitle('مصنع اصلان'));
    expect(normalizeTitle('الفنّان')).toBe(normalizeTitle('الفنان'));
  });
});

describe('matchPage', () => {
  it('matches an exact title', () => {
    expect(matchPage('متحف التراث الفلسطيني', pages)).toBe('a');
  });
  it('matches despite a missing space and alef variants', () => {
    expect(matchPage('دعاء أبو سعدة', pages)).toBe('b');
    expect(matchPage('مصنع أصلان', pages)).toBe('c');
  });
  it('returns undefined when no page fits', () => {
    expect(matchPage('اسم غير موجود', pages)).toBeUndefined();
  });
});

describe('cleanAddress', () => {
  it('drops raw coordinates and the Israel suffix', () => {
    expect(cleanAddress('31.78, 35.23')).toBeUndefined();
    expect(cleanAddress('أم الفحم، Israel')).toBe('أم الفحم');
  });
});

describe('markers.json', () => {
  const markers: Marker[] = JSON.parse(readFileSync('src/data/markers.json', 'utf8'));
  it('has markers in all 4 categories', () => {
    expect(new Set(markers.map((m) => m.category)).size).toBe(4);
  });
  it('has no duplicate place (same title and coordinates)', () => {
    const keys = markers.map((m) => `${m.title}|${m.lat}|${m.lng}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('has no address mentioning Israel and valid coordinates', () => {
    for (const m of markers) {
      expect(m.address ?? '').not.toMatch(/Israel/i);
      expect(Number.isFinite(m.lat) && Number.isFinite(m.lng)).toBe(true);
    }
  });
});
