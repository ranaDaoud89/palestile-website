import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { externalUrlSchema, pageSlugSchema } from './lib/marker-entry';
import { articleSchema } from './lib/articles';
import { entrySchema, fileId } from './lib/entry-schema';

// pages and posts: see src/lib/entry-schema.ts (date format, oldPath rules, blank hidden fields)
const schema = entrySchema;

export const collections = {
  pages: defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/pages', generateId: fileId }), schema }),
  posts: defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/posts', generateId: fileId }), schema }),
  articles: defineCollection({ loader: glob({ pattern: '*.json', base: './src/content/articles' }), schema: articleSchema }),
  markers: defineCollection({
    loader: glob({ pattern: '*.json', base: './src/content/markers' }),
    schema: z.object({
      title: z.string(),
      category: z.enum(['house', 'artist', 'factory', 'cultural']),
      location: z.string(),
      address: z.string().optional(),
      pageSlug: pageSlugSchema,
      externalUrl: externalUrlSchema.optional(),
    }),
  }),
};
