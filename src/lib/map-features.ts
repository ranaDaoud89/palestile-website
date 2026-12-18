import type { Feature, Point } from 'geojson';
import type { Marker } from './markers';

export type MarkerProps = { id: string; title: string; category: string; href?: string };

export function markerToFeature(m: Marker): Feature<Point, MarkerProps> {
  const properties: MarkerProps = { id: m.id, title: m.title, category: m.category };
  if (m.href ?? m.pageSlug) properties.href = m.href ?? `/${m.pageSlug}/`;
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [m.lng, m.lat] }, properties };
}
