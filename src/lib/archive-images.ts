import { pageByWpId } from './content';

/** Thumbnails for archive posts, taken from the original archive gallery page (WordPress page 66). Key: post oldPath. */
export async function archiveImages(): Promise<Map<string, string>> {
  const gallery = await pageByWpId(66);
  const out = new Map<string, string>();
  const re = /\[!\[[^\]]*\]\((\/uploads\/[^)\s]+)\)\]\(([^)\s]+)\)/g;
  for (const m of (gallery?.body ?? '').matchAll(re)) {
    try { out.set(decodeURIComponent(m[2]), m[1]); } catch { out.set(m[2], m[1]); }
  }
  return out;
}
