import { describe, it, expect } from 'vitest';
import { REGIONS, regionOf, regionCounts, inBounds, byDistance } from '../src/lib/map-explore';
import type { Marker } from '../src/lib/markers';

const m = (id: string, lat: number, lng: number, category: Marker['category'] = 'house'): Marker => ({ id, title: id, lat, lng, category });

describe('regionOf', () => {
  it('puts a Jerusalem house in القدس and a Jabal al-Weibdeh café in عمّان', () => {
    expect(regionOf(m('a', 31.789, 35.231))).toBe('jerusalem');
    expect(regionOf(m('b', 31.954, 35.928))).toBe('amman');
  });
  it('puts Ramallah/Birzeit, Nablus, Gaza and the coast in their own regions', () => {
    expect(regionOf(m('r', 31.904, 35.203))).toBe('ramallah');
    expect(regionOf(m('r2', 31.963, 35.183))).toBe('ramallah');
    expect(regionOf(m('n', 32.248, 35.29))).toBe('nablus');
    expect(regionOf(m('g', 31.431, 34.368))).toBe('gaza');
    expect(regionOf(m('y', 32.075, 34.766))).toBe('coast');
    expect(regionOf(m('h', 32.794, 34.99))).toBe('coast');
  });
  it('returns undefined for a place outside every region (Lebanon)', () => {
    expect(regionOf(m('l', 33.667, 35.67))).toBeUndefined();
  });
});

describe('regionCounts', () => {
  it('counts each marker once and only lists regions that have places', () => {
    const list = [m('a', 31.789, 35.231), m('b', 31.784, 35.229), m('c', 31.954, 35.928), m('x', 33.667, 35.67)];
    const counts = regionCounts(list);
    expect(counts.find((r) => r.id === 'jerusalem')?.count).toBe(2);
    expect(counts.find((r) => r.id === 'amman')?.count).toBe(1);
    expect(counts.some((r) => r.id === 'gaza')).toBe(false);
    expect(REGIONS.every((r) => r.bounds[0] < r.bounds[2] && r.bounds[1] < r.bounds[3])).toBe(true);
  });
});

describe('inBounds', () => {
  const b = { west: 35.2, south: 31.7, east: 35.3, north: 31.9 };
  it('keeps only markers inside the view', () => {
    const list = [m('in', 31.8, 35.25), m('out', 32.5, 35.25), m('edge', 31.7, 35.2)];
    expect(inBounds(list, b).map((x) => x.id)).toEqual(['in', 'edge']);
  });
});

describe('byDistance', () => {
  it('orders the nearest place to the centre first without changing the input', () => {
    const list = [m('far', 32.0, 35.5), m('near', 31.8, 35.21), m('mid', 31.9, 35.3)];
    expect(byDistance(list, { lng: 35.2, lat: 31.8 }).map((x) => x.id)).toEqual(['near', 'mid', 'far']);
    expect(list[0].id).toBe('far');
  });
});
