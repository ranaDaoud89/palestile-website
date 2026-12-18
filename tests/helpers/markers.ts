import { readdirSync, readFileSync } from 'node:fs';
import { markerFromEntry } from '../../src/lib/marker-entry';
import type { Marker } from '../../src/lib/markers';

/** Reads the markers collection straight from disk (astro:content is not importable outside Astro). */
export function readMarkers(): Marker[] {
  const dir = 'src/content/markers';
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => markerFromEntry(f.replace(/\.json$/, ''), JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))));
}
