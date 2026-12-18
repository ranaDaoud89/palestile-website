import { getCollection } from 'astro:content';
import { linkMarkers, markerFromEntry } from './marker-entry';
import { entryPath } from './paths';
import type { Marker } from './markers';

/** Every URL a page or post is built at (pages by oldPath, posts by entryPath). */
async function builtRoutes(): Promise<Set<string>> {
  const entries = [...(await getCollection('pages')), ...(await getCollection('posts'))];
  return new Set(entries.map((e) => entryPath(e.data)));
}

/** All map markers, linked to their pages. Throws (failing the build) on a pageSlug with no page. */
export async function loadMarkers(): Promise<Marker[]> {
  const entries = await getCollection('markers');
  const markers = entries
    .map((e) => markerFromEntry(e.id, e.data))
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  return linkMarkers(markers, await builtRoutes());
}
