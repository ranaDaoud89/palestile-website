import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { markerFromEntry, externalUrlSchema, pageSlugSchema, linkMarkers } from '../src/lib/marker-entry';
import { entryPath } from '../src/lib/paths';
import { parse } from 'yaml';

const dir = 'src/content/markers';
// ids of the markers migrated from WordPress
const ORIGINAL_IDS = ['2', '5', '9', '10', '11', '13', '14', '15', '16', '18', '19', '20', '21', '22', '23', '24', '26', '28', '29', '32', '33', '34', '35', '36', '37', '38', '39', '40', '41', '42', '44', '45', '46', '47', '48', '49', '50', '51', '52', '53', '54', '55', '56', '98', '100', '103', '104', '105', '107', '108'];
const files = () => readdirSync(dir).filter((f) => f.endsWith('.json'));
/** The URL every page and post is built at (pages by oldPath, posts by entryPath). */
const routesIn = (d: string) =>
  readdirSync(d)
    .filter((f) => f.endsWith('.md'))
    .map((f) => entryPath(parse(readFileSync(`${d}/${f}`, 'utf8').split('---')[1])));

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
  it('has at least the 50 migrated markers (the CMS adds more)', () => {
    expect(files().length).toBeGreaterThanOrEqual(50);
  });
  it('every marker file has a valid location', () => {
    for (const f of files()) {
      const d = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
      expect(() => markerFromEntry(f.replace(/\.json$/, ''), d), f).not.toThrow();
    }
  });
  it('every pageSlug is a page whose built URL is exactly /<pageSlug>/', () => {
    const routes = new Set([...routesIn('src/content/pages'), ...routesIn('src/content/posts')]);
    for (const f of files()) {
      const d = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
      if (d.pageSlug) expect(routes.has(`/${d.pageSlug}/`), `marker ${f.replace(/\.json$/, '')}: no page is built at /${d.pageSlug}/`).toBe(true);
    }
  });
  it('the original 50 markers are still there', () => {
    const ids = new Set(files().map((f) => f.replace(/\.json$/, '')));
    for (const id of ORIGINAL_IDS) expect(ids.has(id), id).toBe(true);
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

describe('pageSlugSchema (I3)', () => {
  it('accepts a page slug with Arabic letters, digits and hyphens, and treats blank as absent', () => {
    for (const v of ['مصنع-اصلان-2', 'about', 'دعاءأبو-سعدة', 'palestine-map']) expect(pageSlugSchema.safeParse(v).success, v).toBe(true);
    for (const v of ['', null, undefined]) expect(pageSlugSchema.safeParse(v).data, String(v)).toBeUndefined();
  });
  it('refuses anything that could leave the page: slashes, dots, whitespace, schemes', () => {
    for (const v of ['/evil.com', 'evil.com', '..', 'a/b', 'a b', ' a', 'a\tb', 'javascript:alert(1)', 'a?x', 'a#x', '%2F', '-', 'a--b', '-a']) {
      expect(pageSlugSchema.safeParse(v).success, JSON.stringify(v)).toBe(false);
    }
  });
});

describe('linkMarkers (I3)', () => {
  const m = (id: string, pageSlug?: string) => ({ id, title: 't', category: 'house' as const, lat: 32, lng: 35, ...(pageSlug ? { pageSlug } : {}) });
  it('links a marker to the page built at /<pageSlug>/', () => {
    expect(linkMarkers([m('1', 'about'), m('2')], new Set(['/about/']))).toEqual([{ ...m('1', 'about'), href: '/about/' }, m('2')]);
  });
  it('throws, naming the marker, when no page is built there', () => {
    expect(() => linkMarkers([m('7', 'missing')], new Set(['/about/']))).toThrow(/marker 7.*missing/);
    // a post slug is not enough: posts live under /YYYY/MM/DD/
    expect(() => linkMarkers([m('8', 'x')], new Set(['/2026/12/18/x/']))).toThrow(/marker 8/);
  });
});
