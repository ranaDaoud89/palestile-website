import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { searchMarkers } from '../src/lib/map-search';
import type { Marker } from '../src/lib/markers';

const m = (id: string, title: string, address?: string, category: Marker['category'] = 'house'): Marker => ({
  id, title, address, category, lat: 32, lng: 35,
});
const list = [
  m('1', 'بيت الشرق', 'القدس'),
  m('2', 'مصنع أصلان', 'نابلس', 'factory'),
  m('3', 'مصنع بيت لحم'),
  m('4', 'الفنانة دعاء أبو سعدة', undefined, 'artist'),
];

describe('searchMarkers', () => {
  it('returns nothing for an empty or blank query', () => {
    expect(searchMarkers(list, '')).toEqual([]);
    expect(searchMarkers(list, '   ')).toEqual([]);
  });
  it('matches a partial title ignoring hamza forms', () => {
    expect(searchMarkers(list, 'اصلان').map((x) => x.id)).toEqual(['2']);
  });
  it('matches ya/alef-maqsura and ta-marbuta variants', () => {
    expect(searchMarkers(list, 'الفنانه دعاء').map((x) => x.id)).toEqual(['4']);
  });
  it('ranks titles that start with the query before titles that contain it', () => {
    expect(searchMarkers(list, 'بيت').map((x) => x.id)).toEqual(['1', '3']);
  });
  it('matches the address and the category label', () => {
    expect(searchMarkers(list, 'نابلس').map((x) => x.id)).toEqual(['2']);
    expect(searchMarkers(list, 'مصنع').map((x) => x.id)).toEqual(['2', '3']);
    expect(searchMarkers(list, 'فنان').map((x) => x.id)).toEqual(['4']);
  });
  it('honours the limit', () => {
    expect(searchMarkers(list, 'م', 2)).toHaveLength(2);
  });
});

describe('built map page', () => {
  it('has a labelled search field with a results list', () => {
    const html = readFileSync('dist/map/index.html', 'utf8');
    expect(html).toMatch(/<input[^>]*type="search"[^>]*data-search/);
    expect(html).toContain('data-search-results');
    expect(html).toMatch(/role="combobox"/);
  });
});
