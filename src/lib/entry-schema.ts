import { z } from 'astro/zod';
import { postDate } from './date-field';
import { DEDICATED_PAGES, isReservedRoute } from './paths';

/** Decap writes hidden, empty fields as "" or null; treat them as absent. */
const blankToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);
const DATED_PATH = /^\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/$/;

/** Front matter shared by the pages and posts collections. */
export const entrySchema = z
  .object({
    title: z.string(),
    slug: z.string(),
    wpId: z.preprocess(blankToUndefined, z.number().optional()),
    date: z.preprocess(postDate, z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'date must start with YYYY-MM-DD')),
    category: z.enum(['archive', 'blog']).optional(),
    oldPath: z.preprocess(blankToUndefined, z.string().optional()),
    cover: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.oldPath === undefined) return;
    const ownsRoute = d.wpId !== undefined && DEDICATED_PAGES.get(d.wpId) === d.oldPath;
    if (isReservedRoute(d.oldPath) && !ownsRoute) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['oldPath'], message: `oldPath ${d.oldPath} is reserved for the site` });
    } else if (d.wpId === undefined && !DATED_PATH.test(d.oldPath)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['oldPath'], message: 'without a wpId, oldPath must look like /YYYY/MM/DD/slug/' });
    }
  });

/**
 * Entry id for pages and posts: the file name without ".md". Astro's default is the front-matter
 * slug, and two files sharing a slug would silently overwrite each other before the route check.
 */
export const fileId = ({ entry }: { entry: string }): string => entry.replace(/\.md$/i, '');
