import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const schema = z.object({
  title: z.string(),
  slug: z.string(),
  wpId: z.number(),
  date: z.string(),
  category: z.enum(['archive', 'blog']).optional(),
  oldPath: z.string(),
});

export const collections = {
  pages: defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/pages' }), schema }),
  posts: defineCollection({ loader: glob({ pattern: '*.md', base: './src/content/posts' }), schema }),
};
