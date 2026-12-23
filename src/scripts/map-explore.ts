import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { themeStyle } from '../lib/map-style';
import { searchMarkers } from '../lib/map-search';
import { inBounds, byDistance } from '../lib/map-explore';
import { tileCanvas } from '../lib/tile-art';
import type { Category, Marker } from '../lib/markers';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const LABELS: Record<Category, string> = { house: 'بيت', artist: 'فنان', factory: 'مصنع', cultural: 'نشاط ثقافي' };
const CATS = Object.keys(LABELS) as Category[];

const root = document.querySelector<HTMLElement>('[data-x-root]')!;
const markers: Marker[] = JSON.parse(document.getElementById('markers-data')!.textContent!);
const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
const panel = $('[data-panel]');
const listView = $('[data-list-view]');
const detail = $('[data-detail]');
const listEl = $<HTMLOListElement>('[data-list]');
const countEl = $('[data-count]');
const input = $<HTMLInputElement>('[data-q]');
const grip = $<HTMLButtonElement>('[data-grip]');
const places = document.querySelector<HTMLDetailsElement>('[data-places]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSheet = () => matchMedia('(max-width: 48rem)').matches;

// the little tile pictures in the filter buttons are drawn, not downloaded
document.querySelectorAll<HTMLCanvasElement>('canvas[data-tile]').forEach((c) => c.getContext('2d')!.drawImage(tileCanvas(c.dataset.tile as Category, 22), 0, 0));

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}
function fallback() { root.classList.add('no-gl'); if (places) places.open = true; }

const toFeature = (m: Marker) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [m.lng, m.lat] }, properties: { id: m.id, category: m.category } });
const collection = (ms: Marker[]) => ({ type: 'FeatureCollection' as const, features: ms.map(toFeature) });
const imageData = (c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height);

async function start() {
  if (!hasWebGL()) return fallback();

  maplibregl.setWorkerUrl('/vendor/maplibre/maplibre-gl-worker.mjs');
  maplibregl.setRTLTextPlugin('/vendor/mapbox-gl-rtl-text.js', true);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  const style = themeStyle(await (await fetch(STYLE_URL, { signal: ctl.signal })).json());
  clearTimeout(timer);

  const inView = markers.filter((m) => m.lat > 29 && m.lat < 34 && m.lng > 33.5 && m.lng < 36.5);
  const all = new maplibregl.LngLatBounds();
  inView.forEach((m) => all.extend([m.lng, m.lat]));

  // the first frame must already leave room for the panel or sheet
  const phone = isSheet();
  const first = { top: 30, left: 30, right: 30 + (phone ? 0 : panel.getBoundingClientRect().width), bottom: 30 + (phone ? innerHeight * 0.5 : 0) };
  const map = new maplibregl.Map({ container: $('[data-canvas]'), style, bounds: all, fitBoundsOptions: { padding: first }, attributionControl: false });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), phone ? 'top-left' : 'bottom-left'); // the phone sheet covers the bottom edge

  let kind: Category | null = null;
  let selectedId: string | null = null;
  let query = '';
  let shownKey = '';

  // ---- camera padding: the panel (or sheet) covers part of the map, so keep places out from under it
  const sheetPx = () => ({ peek: 7.25 * 16, half: innerHeight * 0.5, full: innerHeight * 0.86 })[root.dataset.snap as 'peek' | 'half' | 'full'];
  const cover = () => (isSheet() ? { top: 0, left: 0, right: 0, bottom: sheetPx() } : { top: 0, bottom: 0, left: 0, right: 0 });
  // the panel sits on the inline-start side: the right edge in Arabic
  const pad = (extra = 40) => {
    const c = cover();
    const w = isSheet() ? 0 : panel.getBoundingClientRect().width;
    return { top: extra, left: extra, right: extra + w, bottom: extra + c.bottom };
  };
  const dur = (ms: number) => (reduceMotion ? 0 : ms);

  // the part of the map the visitor can actually see
  function visible() {
    const p = pad(0), r = map.getContainer().getBoundingClientRect();
    const a = map.unproject([p.left, p.top]), b = map.unproject([r.width - p.right, r.height - p.bottom]);
    return { bounds: { west: Math.min(a.lng, b.lng), east: Math.max(a.lng, b.lng), south: Math.min(a.lat, b.lat), north: Math.max(a.lat, b.lat) }, center: map.unproject([(p.left + r.width - p.right) / 2, (p.top + r.height - p.bottom) / 2]) };
  }

  const matches = (m: Marker) => kind === null || m.category === kind;

  // ---- the list that follows the map
  function row(m: Marker) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'x-item'; b.dataset.id = m.id;
    if (m.id === selectedId) b.setAttribute('aria-current', 'true');
    const thumb = document.createElement('img');
    thumb.className = 'thumb'; thumb.alt = ''; thumb.width = 52; thumb.height = 52; thumb.loading = 'lazy';
    thumb.src = m.image ?? tileCanvas(m.category, 52).toDataURL();
    const text = document.createElement('span');
    const t = document.createElement('strong'); t.textContent = m.title;
    const s = document.createElement('small'); s.textContent = [LABELS[m.category], m.address].filter(Boolean).join(' · ');
    text.append(t, s);
    b.append(thumb, text);
    b.addEventListener('click', () => select(m));
    b.addEventListener('mouseenter', () => hover(m));
    b.addEventListener('focus', () => hover(m));
    b.addEventListener('mouseleave', () => hover(null));
    b.addEventListener('blur', () => hover(null));
    li.append(b);
    return li;
  }

  function refreshList(force = false) {
    let shown: Marker[]; let label: string;
    if (query.trim()) {
      shown = searchMarkers(markers, query, 50).filter(matches);
      label = shown.length ? `${shown.length} نتيجة للبحث` : '';
    } else {
      const v = visible();
      shown = byDistance(inBounds(markers.filter(matches), v.bounds), v.center);
      label = `${shown.length} من ${markers.filter(matches).length} مكان ظاهر على الخريطة الآن`;
    }
    const key = shown.map((m) => m.id).join(',') + '|' + label;
    if (!force && key === shownKey) return;
    shownKey = key;
    countEl.textContent = label;
    listEl.replaceChildren(...shown.map(row));
    if (!shown.length) {
      const li = document.createElement('li'); li.className = 'x-empty';
      li.textContent = query.trim() ? 'ما لقينا مكان بهالاسم' : 'ما في أماكن بهالمنطقة. حرّك الخريطة أو اختر منطقة من فوق.';
      listEl.append(li);
    }
  }

  // ---- map layers: a pin is a tile
  const ZOOM = (k: number) => ['interpolate', ['linear'], ['zoom'], 5, 0.5 * k, 9, 0.75 * k, 13, 1 * k];
  function addLayers() {
    for (const c of CATS) {
      map.addImage(`tile-${c}`, imageData(tileCanvas(c, 34)), { pixelRatio: 2 });
      map.addImage(`tile-${c}-on`, imageData(tileCanvas(c, 34, 2, true)), { pixelRatio: 2 });
    }
    map.addSource('places', { type: 'geojson', data: collection(markers) });
    map.addSource('hover', { type: 'geojson', data: collection([]) });
    map.addSource('selected', { type: 'geojson', data: collection([]) });
    const icon = (suffix: string) => ['concat', 'tile-', ['get', 'category'], suffix];
    const base = { type: 'symbol', layout: { 'icon-allow-overlap': true, 'icon-ignore-placement': true } } as const;
    map.addLayer({ ...base, id: 'pins', source: 'places', layout: { ...base.layout, 'icon-image': icon(''), 'icon-size': ZOOM(1) as any } });
    map.addLayer({ ...base, id: 'pin-hover', source: 'hover', layout: { ...base.layout, 'icon-image': icon(''), 'icon-size': ZOOM(1.3) as any } });
    map.addLayer({ ...base, id: 'pin-selected', source: 'selected', layout: { ...base.layout, 'icon-image': icon('-on'), 'icon-size': ZOOM(1.5) as any } });
  }

  const setSource = (id: string, ms: Marker[]) => (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(collection(ms));
  let hovered: string | null = null;
  function hover(m: Marker | null) {
    const id = m?.id ?? null;
    if (id === hovered) return;
    hovered = id;
    if (map.getSource('hover')) setSource('hover', m && m.id !== selectedId ? [m] : []);
    listEl.querySelectorAll('.x-item').forEach((el) => el.classList.toggle('is-hover', (el as HTMLElement).dataset.id === id));
  }

  // ---- the open place replaces the list inside the same panel
  function setSnap(s: 'peek' | 'half' | 'full') {
    root.dataset.snap = s;
    grip.setAttribute('aria-expanded', String(s !== 'peek'));
    grip.setAttribute('aria-label', s === 'peek' ? 'توسيع قائمة الأماكن' : 'تصغير قائمة الأماكن');
  }

  function select(m: Marker) {
    selectedId = m.id;
    hover(null);
    setSource('selected', [m]);
    const photo = $('[data-photo]');
    photo.hidden = !m.image;
    photo.replaceChildren(...(m.image ? [Object.assign(new Image(), { src: m.image, alt: '' })] : []));
    $('[data-kind-label]').replaceChildren(Object.assign(new Image(22, 22), { src: tileCanvas(m.category, 22).toDataURL(), alt: '' }), LABELS[m.category]);
    $('[data-title]').textContent = m.title;
    const addr = $('[data-address]'); addr.textContent = m.address ?? ''; addr.hidden = !m.address;
    const link = $<HTMLAnchorElement>('[data-link]');
    const href = m.href ?? m.externalUrl;
    link.hidden = !href;
    if (href) link.href = href;
    link.textContent = m.href ? 'اقرأ المزيد' : 'الموقع الخارجي';
    if (m.href) { link.removeAttribute('target'); link.removeAttribute('rel'); } else { link.target = '_blank'; link.rel = 'noopener'; }
    listView.hidden = true; detail.hidden = false;
    $('[data-scroll]').scrollTop = 0;
    if (isSheet() && root.dataset.snap === 'peek') setSnap('half');
    map.flyTo({ center: [m.lng, m.lat], zoom: Math.max(map.getZoom(), 15), padding: pad(0), duration: dur(900) });
    history.replaceState(null, '', `#place-${m.id}`);
    detail.focus({ preventScroll: true });
  }

  function back() {
    const id = selectedId;
    selectedId = null;
    setSource('selected', []);
    detail.hidden = true; listView.hidden = false;
    history.replaceState(null, '', location.pathname + location.search);
    refreshList(true);
    if (id) listEl.querySelector<HTMLElement>(`.x-item[data-id="${id}"]`)?.focus();
  }

  function goTo(bounds: [number, number, number, number]) {
    if (selectedId) { selectedId = null; setSource('selected', []); detail.hidden = true; listView.hidden = false; }
    map.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding: pad(40), maxZoom: 16, duration: dur(800) });
  }

  // ---- wiring
  map.on('load', () => {
    addLayers();
    map.on('moveend', () => refreshList());
    refreshList(true);
    const linked = /^#place-(.+)$/.exec(location.hash);
    const m = linked && markers.find((x) => x.id === linked[1]);
    if (m) select(m);
  });

  // a click on a pin opens it; where several pins overlap, zoom until they part, the list shows them meanwhile
  map.on('click', (e) => {
    const box: [maplibregl.PointLike, maplibregl.PointLike] = [[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]];
    const ids = [...new Set(map.queryRenderedFeatures(box, { layers: ['pin-selected', 'pins'] }).map((f) => String(f.properties!.id)))];
    const hit = ids.map((id) => markers.find((m) => m.id === id)!).filter(Boolean);
    if (hit.length === 1) select(hit[0]);
    else if (hit.length > 1) {
      const b = new maplibregl.LngLatBounds();
      hit.forEach((m) => b.extend([m.lng, m.lat]));
      map.fitBounds(b, { padding: pad(70), maxZoom: 17, duration: dur(700) });
    }
  });
  map.on('mousemove', (e) => {
    const f = map.queryRenderedFeatures([[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]], { layers: ['pins'] })[0];
    map.getCanvas().style.cursor = f ? 'pointer' : '';
    hover(f ? markers.find((m) => m.id === String(f.properties!.id)) ?? null : null);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((btn) => btn.addEventListener('click', () => {
    const k = btn.dataset.kind!;
    kind = k === 'all' || kind === k ? null : (k as Category);
    document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === 'all' ? kind === null : b.dataset.kind === kind)));
    map.setFilter('pins', kind ? ['==', ['get', 'category'], kind] : null);
    refreshList(true);
  }));
  document.querySelectorAll<HTMLButtonElement>('[data-region]').forEach((btn) => btn.addEventListener('click', () => {
    query = ''; input.value = '';
    if (btn.dataset.region === 'all') { const b = all.toArray(); goTo([b[0][0], b[0][1], b[1][0], b[1][1]]); }
    else goTo(JSON.parse(btn.dataset.bounds!));
    if (isSheet() && root.dataset.snap === 'full') setSnap('half');
  }));

  input.addEventListener('input', () => { query = input.value; if (query.trim() && detail.hidden === false) back(); if (query.trim() && isSheet()) setSnap('full'); refreshList(true); });
  input.addEventListener('focus', () => { if (isSheet() && root.dataset.snap === 'peek') setSnap('half'); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const m = searchMarkers(markers, query, 1).filter(matches)[0]; if (m) { e.preventDefault(); input.blur(); select(m); } }
    else if (e.key === 'Escape' && input.value) { e.stopPropagation(); input.value = ''; query = ''; refreshList(true); }
  });
  $('[data-back]').addEventListener('click', back);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !detail.hidden) back(); });

  // bottom sheet: tap the handle to step through the heights, or drag it
  const order = ['peek', 'half', 'full'] as const;
  let startY = 0, startH = 0, dragging = false, moved = false;
  grip.addEventListener('pointerdown', (e) => { startY = e.clientY; startH = panel.getBoundingClientRect().height; dragging = true; moved = false; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    if (Math.abs(e.clientY - startY) > 6) moved = true;
    if (moved) { panel.style.transition = 'none'; panel.style.height = `${Math.max(100, Math.min(innerHeight * 0.9, startH + startY - e.clientY))}px`; }
  });
  grip.addEventListener('pointerup', (e) => {
    dragging = false;
    const cur = root.dataset.snap as (typeof order)[number];
    if (!moved) { setSnap(order[(order.indexOf(cur) + 1) % 3]); return; }
    const h = panel.getBoundingClientRect().height;
    panel.style.transition = ''; panel.style.height = '';
    const heights = { peek: 7.25 * 16, half: innerHeight * 0.5, full: innerHeight * 0.86 };
    setSnap(order.reduce((best, s) => (Math.abs(heights[s] - h) < Math.abs(heights[best] - h) ? s : best), cur));
  });
}
start().catch(fallback); // style fetch failed, timed out, or MapLibre threw: show the places list instead of an empty box
