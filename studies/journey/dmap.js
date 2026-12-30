// A small, quiet map that follows what is being read. Numbered black squares, one pink. It never carries every place in the city.
import { mapStyle, canMap, fanOut } from '../shared/kit.js';
import { calm } from './fly.js';
const LOOK = { land: '#E9E9E6', water: '#CDD2D5', park: '#DFE3DC', road: '#FFFFFF', label: '#55575B', streets: true };
export const CREDIT = '<details class="map-credit"><summary aria-label="Map credits">i</summary><p><a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p></details>';
export function small(el, { onTap = () => {}, pad = 34, max = 14.6, slip = 14, points: asPoints = false } = {}) {
  let map = null, ready = false, gone = false, points = [], marks = [], fit = null; el.classList.add('dm'); el.classList.toggle('dm--points', asPoints); el.innerHTML = `<div class="dm-in"></div>${CREDIT}`; const fail = () => { el.innerHTML = ''; el.hidden = true; };
  /** Apart from each other, and never cut by the edge. */
  const apart = () => { if (asPoints) return; fanOut(map, marks); const w = el.clientWidth, h = el.clientHeight; marks.forEach(({ m }) => { const q = map.project(m.getLngLat()), o = { x: m.getOffset().x, y: m.getOffset().y }, far = Math.hypot(o.x, o.y), k = far > slip ? slip / far : 1; o.x *= k; o.y *= k; const b = m.getElement(), x = b.offsetWidth / 2 + 4, y = b.offsetHeight / 2 + 4, keep = (v, a, z) => Math.min(Math.max(v, a), Math.max(a, z)); m.setOffset([keep(q.x + o.x, x, w - x) - q.x, keep(q.y + o.y, y, h - y) - q.y]); }); };
  const api = {
    /** points: { id, lat, lng, text, label, on, off }, and for a photograph { html, cls, size }. hold: the picture is still changing, so the view stays where it is. */
    show(list, move = true, hold = false) {
      points = list; if (!ready || !list.length) return; marks.forEach((x) => x.m.remove());
      marks = list.map((p) => { const b = document.createElement('button'); b.className = `dm-pin ${p.cls || ''} ${p.on ? 'is-on' : ''} ${p.off ? 'is-off' : ''}`; if (p.skip) { b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); } b.dataset.pin = p.id; if (p.html) b.innerHTML = p.html; else b.textContent = p.text; if (p.size) b.style.cssText = `width:${p.size}px;height:${p.size}px;min-width:0`; b.setAttribute('aria-label', p.label); b.onclick = (e) => { if (!asPoints || e.detail === 0) onTap(p.id); }; return { m: new maplibregl.Marker({ element: b }).setLngLat([p.lng, p.lat]).addTo(map), s: p.size || 30 }; });
      const key = list.map((p) => p.id).join(); if (key !== fit && !(hold && fit !== null)) { const b = list.reduce((x, p) => x.extend([p.lng, p.lat]), new maplibregl.LngLatBounds()); map.fitBounds(b, { padding: Math.min(pad, el.clientHeight * 0.28), maxZoom: max, animate: move && fit !== null && !calm(), duration: 420 }); fit = key; } apart();
    },
    on(id) { points = points.map((p) => ({ ...p, on: p.id === id })); marks.forEach((x) => { const b = x.m.getElement(); b.classList.toggle('is-on', b.dataset.pin === id); }); },
    remove() { gone = true; map?.remove(); map = null; ready = false; },
  };
  /** Points too close for a finger each: the nearest one answers. */
  if (asPoints) el.addEventListener('click', (e) => { if (!map || e.target.closest('.map-credit') || e.detail === 0) return; const r = el.getBoundingClientRect(), near = points.map((p) => { const q = map.project([p.lng, p.lat]); return [Math.hypot(q.x - e.clientX + r.left, q.y - e.clientY + r.top), p]; }).sort((a, b) => a[0] - b[0])[0]; if (near?.[0] < 44) onTap(near[1].id); });
  if (!canMap()) { fail(); return api; }
  mapStyle(LOOK).then((style) => {
    if (gone || !el.isConnected) return; map = new maplibregl.Map({ container: el.firstChild, style, center: points[0] ? [points[0].lng, points[0].lat] : [0, 0], zoom: 11, interactive: false, attributionControl: false }); map.on('zoom', () => apart()); map.on('moveend', () => apart());
    map.on('resize', () => { if (points.length) { fit = null; api.show(points, false); } }); map.once('style.load', () => { if (gone) return; ready = true; api.show(points, false); });
  }).catch(fail); return api;
}
