import { defineConfig } from 'astro/config';
import rehypeSocialIcons from './src/lib/rehype-social-icons.mjs';

export default defineConfig({
  site: 'https://palestile.com',
  markdown: { rehypePlugins: [rehypeSocialIcons] },
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'ar',
    locales: ['ar'],
    routing: { prefixDefaultLocale: false },
  },
});
