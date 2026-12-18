import { z } from 'astro/zod';
import { parseLocation } from './location';
import type { Category, Marker } from './markers';

/** Rendered as a public <a href>, so only http(s) is allowed (no javascript:/data:). */
export const externalUrlSchema = z.string().url().regex(/^https?:\/\//i);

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
