export type PageOption = { slug: string; title: string; image?: string };

/** The pages a marker's pageSlug can name: those built at a single-segment URL, /<slug>/. */
export function pageOptions(pages: { path: string; title: string; image?: string }[]): PageOption[] {
  return pages
    .flatMap(({ path, ...rest }) => {
      const slug = /^\/([^/]+)\/$/.exec(path)?.[1];
      return slug ? [{ slug, ...rest }] : [];
    })
    .sort((a, b) => a.title.localeCompare(b.title, 'ar'));
}
