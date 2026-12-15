import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { themeStyle } from '../lib/map-style';
import { markerToFeature } from '../lib/map-features';
import type { Marker } from '../lib/markers';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const LABELS: Record<string, string> = { house: 'بيت', artist: 'فنان', factory: 'مصنع', cultural: 'نشاط ثقافي' };

const root = document.querySelector<HTMLElement>('[data-map-root]')!;
const markers: Marker[] = JSON.parse(document.getElementById('markers-data')!.textContent!);
const card = root.querySelector<HTMLElement>('[data-card]')!;
const canvas = root.querySelector<HTMLElement>('[data-canvas]')!;
const list = document.querySelector<HTMLDetailsElement>('[data-places]');

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

function showCard(m: Marker) {
  const f = markerToFeature(m).properties;
  card.querySelector('[data-title]')!.textContent = m.title;
  card.querySelector('[data-category]')!.textContent = LABELS[m.category];
  const addr = card.querySelector<HTMLElement>('[data-address]')!;
  addr.textContent = m.address ?? '';
  addr.hidden = !m.address;
  const link = card.querySelector<HTMLAnchorElement>('[data-link]')!;
  const href = f.href ?? m.externalUrl;
  link.hidden = !href;
  if (href) link.href = href;
  link.textContent = f.href ? 'اقرأ المزيد' : 'الموقع الخارجي';
  if (f.href) link.removeAttribute('target'); else { link.target = '_blank'; link.rel = 'noopener'; }
  card.hidden = false;
  card.focus();
}

function fallback() { root.classList.add('no-gl'); if (list) list.open = true; }

async function start() {
  if (!hasWebGL()) { root.classList.add('no-gl'); if (list) list.open = true; return; }

  maplibregl.setWorkerUrl('/vendor/maplibre/maplibre-gl-worker.mjs');
  maplibregl.setRTLTextPlugin('/vendor/mapbox-gl-rtl-text.js', true);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  const style = themeStyle(await (await fetch(STYLE_URL, { signal: ctl.signal })).json());
  clearTimeout(timer);
  const inView = markers.filter((m) => m.lat > 29 && m.lat < 34 && m.lng > 33.5 && m.lng < 36.5);
  const bounds = new maplibregl.LngLatBounds();
  inView.forEach((m) => bounds.extend([m.lng, m.lat]));

  const map = new maplibregl.Map({ container: canvas, style, bounds, fitBoundsOptions: { padding: 60 }, attributionControl: { compact: true } });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-left');

  const pins = new Map<string, HTMLButtonElement>();
  const select = (m: Marker) => { showCard(m); map.flyTo({ center: [m.lng, m.lat], zoom: Math.max(map.getZoom(), 12), speed: 0.9 }); };
  for (const m of markers) {
    const b = document.createElement('button');
    b.className = 'pin';
    b.type = 'button';
    b.dataset.category = m.category;
    b.setAttribute('aria-label', m.title);
    const img = document.createElement('img');
    img.src = `/icons/${m.category}.png`; img.alt = ''; img.width = 40; img.height = 40;
    b.append(img);
    b.addEventListener('click', () => select(m));
    pins.set(m.id, b);
    new maplibregl.Marker({ element: b, anchor: 'bottom' }).setLngLat([m.lng, m.lat]).addTo(map);
  }

  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(on));
      for (const m of markers) if (m.category === btn.dataset.filter) pins.get(m.id)!.hidden = !on;
    });
  });
  document.querySelectorAll<HTMLElement>('[data-place]').forEach((a) => {
    a.addEventListener('click', (e) => { const m = markers.find((x) => x.id === a.dataset.place); if (m) { e.preventDefault(); select(m); } });
  });
  const close = () => { card.hidden = true; };
  card.querySelector('[data-close]')!.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !card.hidden) close(); });
}
start().catch(fallback); // style fetch failed, timed out, or MapLibre threw: show the places list instead of an empty box
