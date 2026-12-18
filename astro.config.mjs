import { defineConfig } from 'astro/config';
import rehypeSanitizeHtml from './src/lib/rehype-sanitize-html.mjs';
import rehypeSocialIcons from './src/lib/rehype-social-icons.mjs';

export default defineConfig({
  site: 'https://palestile.com',
  // sanitise first: the social icons plugin adds trusted raw SVG afterwards
  markdown: { rehypePlugins: [rehypeSanitizeHtml, rehypeSocialIcons] },
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'ar',
    locales: ['ar'],
    routing: { prefixDefaultLocale: false },
  },
});
