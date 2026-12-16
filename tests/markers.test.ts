import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { normalizeTitle, matchPage, cleanAddress, parseMarkerLink, type Marker } from '../src/lib/markers';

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

describe('parseMarkerLink', () => {
  it('turns a palestile.com link into a page slug (decoded)', () => {
    const html = '<a href="https://palestile.com/%d8%b9%d8%a8%d9%88%d8%af/">تفاصيل أكثر</a>';
    expect(parseMarkerLink(html)).toEqual({ pageSlug: 'عبود' });
  });
  it('keeps a link to another site as externalUrl', () => {
    expect(parseMarkerLink('<a href="https://daratalfunun.org/">x</a>')).toEqual({ externalUrl: 'https://daratalfunun.org/' });
  });
  it('skips placeholder hrefs and takes the first real link', () => {
    const html = '<a href="LINK TO PAGE">x</a><a href="https://palestile.com/%d9%85%d8%a7%d9%8a/">y</a>';
    expect(parseMarkerLink(html)).toEqual({ pageSlug: 'ماي' });
  });
  it('skips palestile.com pages that do not exist and takes the next link', () => {
    const html = '<a href="https://palestile.com/gone/">x</a><a href="https://palestile.com/real/">y</a>';
    expect(parseMarkerLink(html, (s) => s === 'real')).toEqual({ pageSlug: 'real' });
  });
  it('ignores Google Maps links', () => {
    expect(parseMarkerLink('<a href="https://www.google.com/maps/place/Reds">x</a>')).toEqual({});
  });
  it('returns nothing when there is no link', () => {
    expect(parseMarkerLink('<p>القدس</p>')).toEqual({});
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

describe('markers.json links', () => {
  const markers: Marker[] = JSON.parse(readFileSync('src/data/markers.json', 'utf8'));
  const by = (t: string) => markers.find((m) => m.title === t)!;
  it('keeps the page links WordPress had for places whose title differs from the page title', () => {
    expect(by('بيت عائلة الشخاشير').pageSlug).toBe('بيت-عائلة-الشخشير');
    expect(by('الفنان عبد القادر بصلات').pageSlug).toBe('عبود');
  });
  it('keeps outside links for places that have no page of their own', () => {
    expect(by('دارة الفنون').externalUrl).toBe('https://daratalfunun.org/');
    expect(markers.filter((m) => m.externalUrl).length).toBeGreaterThanOrEqual(10);
  });
});

import { arabicAddress } from '../src/lib/markers';
describe('arabicAddress', () => {
  it('keeps only the Arabic parts of a mixed address', () => {
    expect(arabicAddress('مدرسة دار الطفل العربي - القدس, Abo Obaida, Jerusalem')).toBe('مدرسة دار الطفل العربي - القدس');
  });
  it('drops an address that has no Arabic at all', () => {
    expect(arabicAddress('Assaf Al Nshasheby 1, Jerusalem')).toBeUndefined();
  });
  it('keeps a plain Arabic address and handles none', () => {
    expect(arabicAddress('أم الفحم')).toBe('أم الفحم');
    expect(arabicAddress(undefined)).toBeUndefined();
  });
});
