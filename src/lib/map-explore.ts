import type { Marker } from './markers';

export type Bounds4 = [west: number, south: number, east: number, north: number];
export type Region = { id: string; label: string; bounds: Bounds4 };

/** Where the places cluster. A marker belongs to the first region that contains it, so counts never double up. */
export const REGIONS: Region[] = [
  { id: 'jerusalem', label: 'القدس', bounds: [35.17, 31.74, 35.27, 31.86] },
  { id: 'ramallah', label: 'رام الله', bounds: [35.1, 31.86, 35.25, 31.99] },
  { id: 'nablus', label: 'نابلس', bounds: [35.18, 32.15, 35.35, 32.3] },
  { id: 'amman', label: 'عمّان', bounds: [35.88, 31.88, 35.99, 31.99] },
  { id: 'gaza', label: 'غزة', bounds: [34.2, 31.2, 34.6, 31.6] },
  { id: 'coast', label: 'الساحل والجليل', bounds: [34.7, 32.0, 35.2, 33.4] },
];

const inside = (b: Bounds4, m: Pick<Marker, 'lat' | 'lng'>) => m.lng >= b[0] && m.lng <= b[2] && m.lat >= b[1] && m.lat <= b[3];

export function regionOf(m: Pick<Marker, 'lat' | 'lng'>): string | undefined {
  return REGIONS.find((r) => inside(r.bounds, m))?.id;
}

export function regionCounts(markers: Marker[]): (Region & { count: number })[] {
  return REGIONS.map((r) => ({ ...r, count: markers.filter((m) => regionOf(m) === r.id).length })).filter((r) => r.count > 0);
}

export function inBounds(markers: Marker[], b: { west: number; south: number; east: number; north: number }): Marker[] {
  return markers.filter((m) => inside([b.west, b.south, b.east, b.north], m));
}

/** Nearest first. Squared degrees are fine at this scale: only the order matters. */
export function byDistance(markers: Marker[], c: { lng: number; lat: number }): Marker[] {
  const d = (m: Marker) => (m.lng - c.lng) ** 2 + (m.lat - c.lat) ** 2;
  return [...markers].sort((a, b) => d(a) - d(b));
}
