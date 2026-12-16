import { normalizeTitle, type Marker } from './markers';

const CATEGORY_LABEL: Record<Marker['category'], string> = {
  house: 'بيت', artist: 'فنان', factory: 'مصنع', cultural: 'نشاط ثقافي',
};

/** Search key: hamza/tashkeel normalized, ى→ي, ة→ه, punctuation dropped, single spaces. */
function key(s: string): string {
  return normalizeTitle(s).replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\p{P}\p{S}]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** Markers whose title, address or category label contain every word of the query; title matches rank first. */
export function searchMarkers(markers: Marker[], query: string, limit = 8): Marker[] {
  const words = key(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const first = words[0];
  const ranked: { m: Marker; rank: number; i: number }[] = [];
  markers.forEach((m, i) => {
    const title = key(m.title);
    const rest = `${key(m.address ?? '')} ${key(CATEGORY_LABEL[m.category])}`;
    const hay = `${title} ${rest}`;
    if (!words.every((w) => hay.includes(w))) return;
    const rank = title.startsWith(first) ? 0 : words.every((w) => title.includes(w)) ? 1 : 2;
    ranked.push({ m, rank, i });
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.i - b.i).slice(0, limit).map((r) => r.m);
}
