/** Public URL path of a post. Migrated posts keep their WordPress path; new ones get /YYYY/MM/DD/slug/. */
export function entryPath(d: { slug: string; date: string; oldPath?: string }): string {
  if (d.oldPath) return d.oldPath;
  const [y, m, day] = d.date.slice(0, 10).split('-');
  const slug = d.slug
    .replace(/[^\p{L}\p{M}\p{N}-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
  return `/${y}/${m}/${day}/${slug}/`;
}
