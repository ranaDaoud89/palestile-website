import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://palestile.com',
  trailingSlash: 'always',
  i18n: {
    defaultLocale: 'ar',
    locales: ['ar'],
    routing: { prefixDefaultLocale: false },
  },
});
