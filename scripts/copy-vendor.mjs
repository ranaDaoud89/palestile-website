// Copies the MapLibre worker and the Arabic text-shaping plugin into public/vendor so the map runs without any CDN.
import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('public/vendor/maplibre', { recursive: true });
for (const f of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) cpSync(`node_modules/maplibre-gl/dist/${f}`, `public/vendor/maplibre/${f}`);
cpSync('node_modules/@mapbox/mapbox-gl-rtl-text/dist/mapbox-gl-rtl-text.js', 'public/vendor/mapbox-gl-rtl-text.js');
