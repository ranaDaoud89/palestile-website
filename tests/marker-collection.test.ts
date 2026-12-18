import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { markerFromEntry, externalUrlSchema } from '../src/lib/marker-entry';

const dir = 'src/content/markers';
const files = () => readdirSync(dir).filter((f) => f.endsWith('.json'));
const slugsIn = (d: string) =>
  readdirSync(d)
    .filter((f) => f.endsWith('.md'))
    .map((f) => readFileSync(`${d}/${f}`, 'utf8').match(/^slug:\s*"?(.+?)"?\s*$/m)?.[1])
    .filter((s): s is string => !!s);

describe('markerFromEntry', () => {
  it('adds lat/lng from location and keeps the id and optional fields', () => {
    const m = markerFromEntry('9', {
      title: 'متحف', category: 'house', address: 'القدس', pageSlug: 'x',
      location: '{"type":"Point","coordinates":[35.23,31.78]}',
    });
    expect(m).toEqual({ id: '9', title: 'متحف', category: 'house', address: 'القدس', pageSlug: 'x', lat: 31.78, lng: 35.23 });
  });
  it('does not invent absent optional fields', () => {
    const m = markerFromEntry('1', { title: 't', category: 'artist', location: '{"type":"Point","coordinates":[35,32]}' });
    expect(Object.keys(m).sort()).toEqual(['category', 'id', 'lat', 'lng', 'title']);
  });
});

describe('migrated marker files', () => {
  it('has 50 markers', () => {
    expect(files()).toHaveLength(50);
  });
  it('every marker file has a valid location', () => {
    for (const f of files()) {
      const d = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
      expect(() => markerFromEntry(f.replace(/\.json$/, ''), d), f).not.toThrow();
    }
  });
  it('every pageSlug resolves to an existing page or post slug', () => {
    const known = new Set([...slugsIn('src/content/pages'), ...slugsIn('src/content/posts')]);
    for (const f of files()) {
      const d = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
      if (d.pageSlug) expect(known.has(d.pageSlug), `marker ${f.replace(/\.json$/, '')}: unknown pageSlug ${d.pageSlug}`).toBe(true);
    }
  });
});

describe('externalUrlSchema', () => {
  it('accepts http(s) URLs', () => {
    expect(externalUrlSchema.safeParse('https://example.com').success).toBe(true);
    expect(externalUrlSchema.safeParse('http://example.com/a').success).toBe(true);
  });
  it('rejects javascript: and data: URLs', () => {
    expect(externalUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(externalUrlSchema.safeParse('data:text/html,x').success).toBe(false);
  });
});

describe('marker coordinates', () => {
  // Exists to catch a hand-edited swap of lng/lat (Palestine is lat ~32, lng ~35; swapped it reads lat 35, lng 32,
  // which still fits a plain range check). parseLocation stays permissive, so far-away pins remain legal; this only
  // guards the shipped data: a generous Levant box, plus lng > lat, which holds across the whole box except a swap.
  it('every marker lies in the Levant box and is not swapped', () => {
    for (const f of files()) {
      const id = f.replace(/\.json$/, '');
      const { lat, lng } = markerFromEntry(id, JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
      expect(lat >= 28 && lat <= 37 && lng >= 32 && lng <= 40 && lng > lat, `marker ${id}: lat ${lat}, lng ${lng} (swapped?)`).toBe(true);
    }
  });
});
