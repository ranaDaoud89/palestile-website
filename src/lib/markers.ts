export type Category = 'house' | 'artist' | 'factory' | 'cultural';

export type Marker = {
  id: string;
  title: string;
  lat: number;
  lng: number;
  category: Category;
  address?: string;
  pageSlug?: string;
};

const TASHKEEL = /[ً-ٰٟـ]/g;

export function normalizeTitle(s: string): string {
  return s
    .replace(TASHKEEL, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim();
}

// comparison key: normalized, with all whitespace and punctuation removed
const key = (s: string) => normalizeTitle(s).replace(/[\s\p{P}]/gu, '');

export function matchPage(title: string, pages: { slug: string; title: string }[]): string | undefined {
  const k = key(title);
  if (!k) return undefined;
  const exact = pages.find((p) => key(p.title) === k);
  if (exact) return exact.slug;
  const loose = pages.find((p) => {
    const pk = key(p.title);
    const [short, long] = pk.length <= k.length ? [pk, k] : [k, pk];
    return short.length >= 8 && long.includes(short);
  });
  return loose?.slug;
}

export function cleanAddress(a: string | undefined): string | undefined {
  if (!a) return undefined;
  if (/^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/.test(a)) return undefined;
  const c = a.replace(/[,،]?\s*Israel\s*$/i, '').replace(/[,،\s]+$/, '').trim();
  return c || undefined;
}
