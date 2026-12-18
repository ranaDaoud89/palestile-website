export type Category = 'house' | 'artist' | 'factory' | 'cultural';

export type Marker = {
  id: string;
  title: string;
  lat: number;
  lng: number;
  category: Category;
  address?: string;
  pageSlug?: string;
  href?: string; // URL of the linked page, checked at build time (see linkMarkers)
  externalUrl?: string;
  image?: string; // first photo of the linked page; filled in at build time for the map card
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

/** Reads the "تفاصيل أكثر" link WordPress stored in a marker's description. First real URL wins. */
export function parseMarkerLink(html: string | undefined, isPage: (slug: string) => boolean = () => true): { pageSlug?: string; externalUrl?: string } {
  for (const m of (html ?? '').matchAll(/href=["']([^"']+)["']/g)) {
    let url: URL;
    try { url = new URL(m[1]); } catch { continue; } // placeholders such as "LINK TO PAGE"
    if (!/^https?:$/.test(url.protocol)) continue;
    if (/(^|\.)palestile\.com$/.test(url.hostname)) {
      const slug = decodeURIComponent(url.pathname).replace(/^\/|\/$/g, '');
      if (slug && !slug.includes('/') && isPage(slug)) return { pageSlug: slug };
      continue;
    }
    if (/(^|\.)google\.[a-z.]+$/.test(url.hostname) && url.pathname.startsWith('/maps')) continue; // we replaced Google Maps
    return { externalUrl: url.href };
  }
  return {};
}

/** The address as shown in the Arabic UI: only the comma-separated parts that contain Arabic. Latin-only addresses are dropped rather than shown untranslated. */
export function arabicAddress(a: string | undefined): string | undefined {
  if (!a) return undefined;
  const parts = a.split(/[,،]/).map((p) => p.trim()).filter((p) => /[؀-ۿ]/.test(p));
  return parts.length ? parts.join('، ') : undefined;
}
