import { getCollection } from 'astro:content';
import { markerFromEntry } from './marker-entry';
import type { Marker } from './markers';

export async function loadMarkers(): Promise<Marker[]> {
  const entries = await getCollection('markers');
  return entries
    .map((e) => markerFromEntry(e.id, e.data))
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}
