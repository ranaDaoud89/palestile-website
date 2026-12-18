/** Parses the GeoJSON Point string that Decap's `map` widget stores: {"type":"Point","coordinates":[lng,lat]}. */
export function parseLocation(v: string): { lat: number; lng: number } {
  let o: any;
  try { o = JSON.parse(v); } catch { throw new Error(`invalid location JSON: ${v}`); }
  const c = o?.coordinates;
  if (o?.type !== 'Point' || !Array.isArray(c) || c.length < 2) throw new Error(`location is not a GeoJSON Point: ${v}`);
  const [lng, lat] = c;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error(`location out of range: ${v}`);
  }
  return { lat, lng };
}
