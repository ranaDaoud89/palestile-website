import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { externalUrlSchema } from './lib/marker-entry';
import { articleSchema } from './lib/articles';
import { postDateSchema } from './lib/date-field';

const schema = z.object({
  title: z.string(),
  slug: z.string(),
  wpId: z.number().optional(),
  date: postDateSchema,
  category: z.enum(['archive', 'blog']).optional(),
  oldPath: z.string().optional(),
  cover: z.string().optional(),
});

export const collections = {
  pages: defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/pages' }), schema }),
  posts: defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/posts' }), schema }),
  articles: defineCollection({ loader: glob({ pattern: '*.json', base: './src/content/articles' }), schema: articleSchema }),
  markers: defineCollection({
    loader: glob({ pattern: '*.json', base: './src/content/markers' }),
    schema: z.object({
      title: z.string(),
      category: z.enum(['house', 'artist', 'factory', 'cultural']),
      location: z.string(),
      address: z.string().optional(),
      pageSlug: z.string().optional(),
      externalUrl: externalUrlSchema.optional(),
    }),
  }),
};
