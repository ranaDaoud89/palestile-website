// Copies the MapLibre worker and the Arabic text-shaping plugin (so the map runs without any CDN) and
// the site fonts for the admin into public/vendor.
import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('public/vendor/maplibre', { recursive: true });
for (const f of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) cpSync(`node_modules/maplibre-gl/dist/${f}`, `public/vendor/maplibre/${f}`);
cpSync('node_modules/@mapbox/mapbox-gl-rtl-text/dist/mapbox-gl-rtl-text.js', 'public/vendor/mapbox-gl-rtl-text.js');

// The admin's theme and previews use the site's two typefaces; it is a static page, outside Astro's CSS pipeline.
mkdirSync('public/vendor/fonts', { recursive: true });
for (const family of ['kufam', 'readex-pro'])
  for (const subset of ['arabic', 'latin'])
    cpSync(`node_modules/@fontsource-variable/${family}/files/${family}-${subset}-wght-normal.woff2`, `public/vendor/fonts/${family}-${subset}.woff2`);
