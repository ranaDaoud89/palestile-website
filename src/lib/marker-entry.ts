import { z } from 'astro/zod';
import { parseLocation } from './location';
import type { Category, Marker } from './markers';

/** Rendered as a public <a href>, so only http(s) is allowed (no javascript:/data:). */
export const externalUrlSchema = z.string().url().regex(/^https?:\/\//i);

/**
 * The slug of the page a marker links to; the map links to /<pageSlug>/. Letters, marks and digits
 * in hyphen-separated runs only, so no '/', '.', whitespace or scheme can turn it into another
 * site's address. Blank (as Decap may save an emptied field) means no page.
 */
export const pageSlugSchema = z.preprocess(
  (v) => (v === '' || v === null ? undefined : v),
  z
    .string()
    .regex(/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u, 'pageSlug: letters, digits and single hyphens only (no / . or spaces)')
    .optional(),
);

/**
 * Sets each linked marker's href to the URL of the page built at /<pageSlug>/ (`routes`: every
 * built page and post URL). Throws, naming the marker, when no page is built there, so a wrong
 * pageSlug fails `npm run build` instead of shipping a dead link.
 */
export function linkMarkers(markers: Marker[], routes: ReadonlySet<string>): Marker[] {
  return markers.map((m) => {
    if (!m.pageSlug) return m;
    const href = `/${m.pageSlug}/`;
    if (!routes.has(href)) {
      throw new Error(`Map marker error: marker ${m.id} ("${m.title}") has pageSlug "${m.pageSlug}", but no page is built at ${href}`);
    }
    return { ...m, href };
  });
}

export type MarkerData = {
  title: string;
  category: Category;
  location: string;
  address?: string;
  pageSlug?: string;
  externalUrl?: string;
};

/** Turns one `markers` collection entry (id = file name without extension) into a Marker. */
export function markerFromEntry(id: string, data: MarkerData): Marker {
  const { location, ...rest } = data;
  return { id, ...rest, ...parseLocation(location) };
}
