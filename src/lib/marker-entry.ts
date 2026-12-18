import { parseLocation } from './location';
import type { Category, Marker } from './markers';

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
