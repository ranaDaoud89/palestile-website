type Sortable = { data: { date: string; wpId?: number } };

/** Archive order: newest first, ties broken by higher WordPress id first (posts without one rank as 0). Used by the list and the prev/next links. */
export function sortArchive<T extends Sortable>(posts: T[]): T[] {
  return [...posts].sort((a, b) => b.data.date.localeCompare(a.data.date) || (b.data.wpId ?? 0) - (a.data.wpId ?? 0));
}

/** prev = the item before in the list (newer), next = the item after (older). */
export function neighbors<T extends { href: string }>(list: T[], href: string): { prev?: T; next?: T } {
  const i = list.findIndex((x) => x.href === href);
  if (i < 0) return { prev: undefined, next: undefined };
  return { prev: list[i - 1], next: list[i + 1] };
}
