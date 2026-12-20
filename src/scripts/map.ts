import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { themeStyle } from '../lib/map-style';
import { markerToFeature } from '../lib/map-features';
import { searchMarkers } from '../lib/map-search';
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
  const photo = card.querySelector<HTMLImageElement>('[data-photo]')!;
  photo.hidden = !m.image;
  if (m.image) photo.src = m.image;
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

function setupSearch(pick: (m: Marker) => void) {
  const wrap = root.querySelector<HTMLElement>('[data-search-wrap]')!;
  const input = wrap.querySelector<HTMLInputElement>('[data-search]')!;
  const results = wrap.querySelector<HTMLUListElement>('[data-search-results]')!;
  let found: Marker[] = [];
  let active = -1;
  wrap.hidden = false;

  const setOpen = (open: boolean) => { results.hidden = !open; input.setAttribute('aria-expanded', String(open)); };
  const highlight = (i: number) => {
    active = i;
    results.querySelectorAll('li[role="option"]').forEach((li, n) => li.setAttribute('aria-selected', String(n === i)));
    if (i >= 0) input.setAttribute('aria-activedescendant', `sr-${found[i].id}`); else input.removeAttribute('aria-activedescendant');
  };
  const choose = (m: Marker) => { input.value = m.title; setOpen(false); input.blur(); pick(m); };
  const draw = () => {
    results.replaceChildren();
    if (!input.value.trim()) { found = []; setOpen(false); return; }
    found = searchMarkers(markers, input.value);
    if (!found.length) {
      const li = document.createElement('li');
      li.className = 'empty'; li.textContent = 'ما لقينا مكان بهالاسم';
      results.append(li);
    }
    for (const m of found) {
      const li = document.createElement('li');
      li.id = `sr-${m.id}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      const img = document.createElement('img');
      img.src = `/icons/${m.category}.png`; img.alt = ''; img.width = 24; img.height = 24;
      const name = document.createElement('span'); name.textContent = m.title;
      const kind = document.createElement('small'); kind.textContent = LABELS[m.category];
      li.append(img, name, kind);
      li.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus so the click lands
      li.addEventListener('click', () => choose(m));
      results.append(li);
    }
    setOpen(true);
    highlight(-1);
  };

  input.addEventListener('input', draw);
  input.addEventListener('focus', () => { if (input.value.trim()) draw(); });
  input.addEventListener('blur', () => setOpen(false));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!found.length) return;
      e.preventDefault();
      setOpen(true);
      highlight(e.key === 'ArrowDown' ? (active + 1) % found.length : (active - 1 + found.length) % found.length);
    } else if (e.key === 'Enter') {
      const m = found[active >= 0 ? active : 0];
      if (m) { e.preventDefault(); choose(m); }
    } else if (e.key === 'Escape' && !results.hidden) {
      e.stopPropagation(); setOpen(false);
    }
  });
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
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

  let kind: string | null = null; // null: every kind
  let pagesOnly = false;
  const matches = (x: Marker) => (kind === null || x.category === kind) && (!pagesOnly || !!x.href);
  let selectedId: string | null = null;
  const shown = new Map<string, maplibregl.Marker>();

  const makePin = (m: Marker) => {
    const b = document.createElement('button');
    b.className = 'pin';
    b.type = 'button';
    b.dataset.category = m.category;
    b.setAttribute('aria-label', m.title);
    const img = document.createElement('img');
    img.src = `/icons/${m.category}.png`; img.alt = ''; img.width = 40; img.height = 40;
    b.append(img);
    b.addEventListener('click', () => select(m));
    return b;
  };
  function render() {
    const visible = new Set(markers.filter(matches).map((m) => `m${m.id}`));
    for (const [k, mk] of shown) if (!visible.has(k)) { mk.remove(); shown.delete(k); }
    for (const m of markers) {
      const k = `m${m.id}`;
      if (!visible.has(k) || shown.has(k)) continue;
      shown.set(k, new maplibregl.Marker({ element: makePin(m), anchor: 'bottom' }).setLngLat([m.lng, m.lat]).addTo(map));
    }
    for (const [k, mk] of shown) mk.getElement().classList.toggle('is-selected', selectedId !== null && k === `m${selectedId}`);
    syncFilterUi(visible.size);
  }

  // chips show how many places each choice would leave, given the "has a page" switch; the status line says how many are on the map now
  function syncFilterUi(count: number) {
    document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      const k = btn.dataset.filter!;
      btn.setAttribute('aria-pressed', String(k === 'all' ? kind === null : kind === k));
      const n = markers.filter((x) => (k === 'all' || x.category === k) && (!pagesOnly || !!x.href)).length;
      const b = btn.querySelector('b'); if (b) b.textContent = String(n);
    });
    document.querySelector('[data-pages-only]')?.setAttribute('aria-pressed', String(pagesOnly));
    const status = document.querySelector('[data-filter-status]');
    if (status) status.textContent = count === markers.length ? `كل الأماكن (${count})` : `يظهر ${count} من ${markers.length}`;
    document.querySelectorAll<HTMLElement>('[data-places] li').forEach((li) => {
      const id = li.querySelector<HTMLElement>('[data-place]')?.dataset.place;
      const x = markers.find((y) => y.id === id);
      li.hidden = !!x && !matches(x);
    });
  }

  function applyFilter() {
    const open = markers.find((x) => x.id === selectedId);
    if (open && !matches(open)) { card.hidden = true; selectedId = null; }
    render();
    const shownNow = markers.filter(matches).filter((x) => inView.includes(x));
    if (!shownNow.length || (open && matches(open))) return; // keep the camera where an open card put it
    const bb = new maplibregl.LngLatBounds();
    shownNow.forEach((x) => bb.extend([x.lng, x.lat]));
    map.fitBounds(bb, { padding: 80, maxZoom: 14, duration: 700 });
  }

  const select = (m: Marker) => {
    selectedId = m.id;
    showCard(m);
    map.flyTo({ center: [m.lng, m.lat], zoom: Math.max(map.getZoom(), 15), speed: 0.9 });
    render();
  };
  const close = () => { card.hidden = true; selectedId = null; render(); };
  render();
  const fromHash = /^#place-(.+)$/.exec(location.hash);
  const linked = fromHash && markers.find((m) => m.id === fromHash[1]);
  if (linked) map.once('load', () => select(linked)); // arrived from a place page's "see it on the map" link

  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.filter!;
      kind = k === 'all' || kind === k ? null : k; // a second press on the active kind goes back to all
      applyFilter();
    });
  });
  document.querySelector('[data-pages-only]')?.addEventListener('click', () => { pagesOnly = !pagesOnly; applyFilter(); });
  document.querySelectorAll<HTMLElement>('[data-place]').forEach((a) => {
    a.addEventListener('click', (e) => { const m = markers.find((x) => x.id === a.dataset.place); if (m) { e.preventDefault(); select(m); } });
  });
  setupSearch((m) => {
    // a place the filters hide would show a card but no pin: clear them first
    if (!matches(m)) { kind = null; pagesOnly = false; render(); }
    select(m);
  });
  card.querySelector('[data-close]')!.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !card.hidden) close(); });
}
start().catch(fallback); // style fetch failed, timed out, or MapLibre threw: show the places list instead of an empty box
