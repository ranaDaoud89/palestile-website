/** Routes the site serves itself (dedicated pages, the CMS, functions, static folders). No entry may take them. */
export const RESERVED_ROUTES: ReadonlySet<string> = new Set(['/', '/map/', '/أرشيف/', '/مقالات/', '/palestine-map/', '/404/']);
export const RESERVED_PREFIXES: ReadonlyArray<string> = ['/admin/', '/auth/', '/api/', '/uploads/', '/icons/', '/brand/', '/vendor/', '/_astro/'];

/** WordPress pages served by their own .astro route instead of [...slug] (wpId -> the route they own). */
export const DEDICATED_PAGES: ReadonlyMap<number, string> = new Map([
  [24, '/map/'],
  [66, '/أرشيف/'],
  [73, '/مقالات/'],
  [1977, '/palestine-map/'],
]);

export function isReservedRoute(route: string): boolean {
  return RESERVED_ROUTES.has(route) || RESERVED_PREFIXES.some((p) => route.startsWith(p));
}

/** The URL segment a slug becomes: anything but letters, marks, digits and '-' turns into one '-'. */
export function slugPart(slug: string): string {
  return slug
    .replace(/[^\p{L}\p{M}\p{N}-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Public URL path of a post. Migrated posts keep their WordPress path; new ones get /YYYY/MM/DD/slug/.
 * Throws (failing the build with the reason) when no usable path can be made.
 */
export function entryPath(d: { slug: string; date: string; oldPath?: string }): string {
  if (d.oldPath) return d.oldPath;
  const date = DATE.exec(String(d.date ?? ''));
  if (!date) throw new Error(`entryPath: date "${d.date}" does not start with YYYY-MM-DD`);
  const slug = slugPart(String(d.slug ?? ''));
  if (!/[\p{L}\p{N}]/u.test(slug)) throw new Error(`entryPath: slug "${d.slug}" has no letter or digit, so it has no URL`);
  return `/${date[1]}/${date[2]}/${date[3]}/${slug}/`;
}

/**
 * Fails the build when two entries would be built at the same URL (one would silently replace the
 * other), or an entry's URL is empty or belongs to the site itself. `name` identifies the entry
 * in the message, e.g. "posts/1052".
 */
export function assertUniqueRoutes(entries: ReadonlyArray<{ name: string; route: string }>): void {
  const seen = new Map<string, string>();
  for (const { name, route } of entries) {
    if (!route || route === '/' || !route.startsWith('/') || !route.endsWith('/') || route.includes('//')) {
      throw new Error(`Content route error: ${name} has an empty or malformed URL "${route}"`);
    }
    if (isReservedRoute(route)) throw new Error(`Content route error: ${name} uses the reserved URL ${route}`);
    const key = route.normalize('NFC').toLowerCase();
    const other = seen.get(key);
    if (other) throw new Error(`Content route error: ${other} and ${name} would both be built at ${route}`);
    seen.set(key, name);
  }
}
