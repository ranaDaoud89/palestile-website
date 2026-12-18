import { z } from 'astro/zod';
import { externalUrlSchema } from './marker-entry';
import { articleDateSchema } from './date-field';

/** Schema of one press article (src/content/articles/*.json). `url` is http(s) only. */
export const articleSchema = z.object({
  title: z.string(),
  url: externalUrlSchema,
  image: z.string().optional(),
  date: articleDateSchema,
});

export type ParsedArticle = { title: string; url: string; image?: string };

const clean = (s: string) => s.replace(/[​-‏﻿]/g, '').replace(/\s+/g, ' ').trim();

/** One-time migration helper: reads the WordPress page body (image, then `[Title](url)`, repeated). */
export function parseArticles(md: string): ParsedArticle[] {
  const out: ParsedArticle[] = [];
  let image: string | undefined;
  const token = /!\[[^\]]*\]\(([^)\s]+)\)|\[([^\]]+)\]\((https?:[^)\s]+)\)/g;
  for (const m of md.matchAll(token)) {
    if (m[1] !== undefined) image = m[1];
    else {
      out.push({ title: clean(m[2]), url: m[3], ...(image ? { image } : {}) });
      image = undefined;
    }
  }
  return out;
}
