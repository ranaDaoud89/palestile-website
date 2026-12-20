import { existsSync, readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { markerToFeature } from '../src/lib/map-features';
import { themeStyle } from '../src/lib/map-style';
import { readMarkers } from './helpers/markers';
import type { Marker } from '../src/lib/markers';

const base: Marker = { id: '1', title: 'متحف', lat: 31.78, lng: 35.23, category: 'house' };

describe('markerToFeature', () => {
  it('omits href when the marker has no page', () => {
    const f = markerToFeature(base);
    expect(f.geometry.coordinates).toEqual([35.23, 31.78]);
    expect(f.properties).toEqual({ id: '1', title: 'متحف', category: 'house' });
  });
  it('sets href to the page path when the marker has a page', () => {
    const f = markerToFeature({ ...base, pageSlug: 'متحف-التراث' });
    expect(f.properties.href).toBe('/متحف-التراث/');
  });
});

describe('themeStyle', () => {
  const style: any = {
    version: 8,
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
      { id: 'water', type: 'fill', paint: { 'fill-color': '#00f' } },
      { id: 'label_city', type: 'symbol', layout: { 'text-field': ['get', 'name:latin'] }, paint: { 'text-color': '#000' } },
      { id: 'road_shield_us', type: 'symbol', layout: { 'text-field': ['get', 'ref'] } },
      { id: 'boundary_2', type: 'line', paint: { 'line-color': '#000' } },
    ],
  };
  it('recolors the background to the tile glaze', () => {
    const t = themeStyle(structuredClone(style));
    expect(t.layers[0].paint['background-color']).toBe('#e7e0d1');
  });
  it('prefers Arabic names on labels and hides road shields', () => {
    const t = themeStyle(structuredClone(style));
    expect(JSON.stringify(t.layers[2].layout['text-field'])).toContain('name:ar');
    expect(t.layers[3].layout.visibility).toBe('none');
  });
});

describe('themeStyle boundaries', () => {
  it('hides political boundary lines (this is a heritage map)', () => {
    const t = themeStyle({ version: 8, layers: [{ id: 'boundary_disputed', type: 'line', paint: {} }, { id: 'boundary_2', type: 'line', paint: {} }] });
    expect(t.layers.every((l: any) => l.layout.visibility === 'none')).toBe(true);
  });
});

describe('marker pages', () => {
  it('every marker with a page links to a built page', () => {
    const markers: Marker[] = readMarkers();
    for (const m of markers.filter((m) => m.pageSlug)) {
      expect(existsSync(`dist/${m.pageSlug}/index.html`), m.pageSlug).toBe(true);
    }
  });
});

import { readFileSync as rf } from 'node:fs';
describe('map page', () => {
  const html = rf('dist/map/index.html', 'utf8');
  it('keeps the identity note and the link to the historical map', () => {
    expect(html).toContain('لا تعبّر عن هويّتنا');
    expect(html).toContain('href="/palestine-map/"');
  });
  it('names every filter button for screen readers', () => {
    expect((html.match(/data-filter="[a-z]+"[^>]*aria-label="/g) ?? []).length).toBe(5); // all + the four kinds
  });
});
