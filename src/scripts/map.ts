import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { themeStyle } from '../lib/map-style';
import { markerToFeature } from '../lib/map-features';
import { clusterMarkers, type Cluster } from '../lib/map-cluster';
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

  const hiddenKinds = new Set<string>();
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
  const makeCluster = (c: Cluster) => {
    const b = document.createElement('button');
    b.className = 'cluster';
    b.type = 'button';
    b.textContent = String(c.members.length);
    b.setAttribute('aria-label', `${c.members.length} أماكن متقاربة، اضغط للتكبير`);
    b.addEventListener('click', () => {
      const bb = new maplibregl.LngLatBounds();
      c.members.forEach((m) => bb.extend([m.lng, m.lat]));
      map.fitBounds(bb, { padding: 90, maxZoom: 16 });
    });
    return b;
  };

  function render() {
    const visible = markers.filter((m) => !hiddenKinds.has(m.category));
    const next = clusterMarkers(visible, map.getZoom());
    const keep = new Set(next.map((c) => c.key));
    for (const [k, mk] of shown) if (!keep.has(k)) { mk.remove(); shown.delete(k); }
    for (const c of next) {
      if (shown.has(c.key)) continue;
      const el = c.members.length === 1 ? makePin(c.members[0]) : makeCluster(c);
      shown.set(c.key, new maplibregl.Marker({ element: el, anchor: c.members.length === 1 ? 'bottom' : 'center' }).setLngLat([c.lng, c.lat]).addTo(map));
    }
    for (const [k, mk] of shown) mk.getElement().classList.toggle('is-selected', selectedId !== null && k === `m${selectedId}`);
  }

  const select = (m: Marker) => {
    selectedId = m.id;
    showCard(m);
    map.flyTo({ center: [m.lng, m.lat], zoom: Math.max(map.getZoom(), 15), speed: 0.9 });
    render();
  };
  const close = () => { card.hidden = true; selectedId = null; render(); };
  map.on('zoomend', render);
  render();
  const fromHash = /^#place-(.+)$/.exec(location.hash);
  const linked = fromHash && markers.find((m) => m.id === fromHash[1]);
  if (linked) map.once('load', () => select(linked)); // arrived from a place page's "see it on the map" link

  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const on = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(on));
      if (on) hiddenKinds.delete(btn.dataset.filter!); else hiddenKinds.add(btn.dataset.filter!);
      const open = markers.find((m) => m.id === selectedId);
      if (open && hiddenKinds.has(open.category)) { card.hidden = true; selectedId = null; }
      render();
    });
  });
  document.querySelectorAll<HTMLElement>('[data-place]').forEach((a) => {
    a.addEventListener('click', (e) => { const m = markers.find((x) => x.id === a.dataset.place); if (m) { e.preventDefault(); select(m); } });
  });
  setupSearch((m) => {
    // a place in a hidden category would show a card but no pin: switch its filter back on first
    const btn = document.querySelector<HTMLButtonElement>(`[data-filter="${m.category}"]`);
    if (btn && btn.getAttribute('aria-pressed') !== 'true') btn.click();
    select(m);
  });
  card.querySelector('[data-close]')!.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !card.hidden) close(); });
}
start().catch(fallback); // style fetch failed, timed out, or MapLibre threw: show the places list instead of an empty box
