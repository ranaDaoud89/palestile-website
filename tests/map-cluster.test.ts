import { describe, it, expect } from 'vitest';
import { clusterMarkers } from '../src/lib/map-cluster';
import type { Marker } from '../src/lib/markers';

const mk = (id: string, lat: number, lng: number): Marker => ({ id, title: id, lat, lng, category: 'house' });
const jerusalemA = mk('a', 31.7767, 35.2345);
const jerusalemB = mk('b', 31.7772, 35.2351); // about 70 m from a
const nablus = mk('n', 32.2211, 35.2544);

describe('clusterMarkers', () => {
  it('merges nearby markers into one cluster at a low zoom, keeping far ones apart', () => {
    const out = clusterMarkers([jerusalemA, jerusalemB, nablus], 8);
    expect(out).toHaveLength(2);
    const pair = out.find((c) => c.members.length === 2)!;
    expect(pair.members.map((m) => m.id).sort()).toEqual(['a', 'b']);
    expect(pair.lat).toBeCloseTo(31.77695, 4);
    expect(pair.lng).toBeCloseTo(35.2348, 4);
  });
  it('splits them again when zoomed in', () => {
    expect(clusterMarkers([jerusalemA, jerusalemB], 16)).toHaveLength(2);
  });
  it('gives every cluster a stable key', () => {
    const a = clusterMarkers([jerusalemA, jerusalemB, nablus], 8).map((c) => c.key).sort();
    const b = clusterMarkers([nablus, jerusalemB, jerusalemA], 8).map((c) => c.key).sort();
    expect(a).toEqual(b);
  });
  it('returns an empty list for no markers', () => {
    expect(clusterMarkers([], 8)).toEqual([]);
  });
});
