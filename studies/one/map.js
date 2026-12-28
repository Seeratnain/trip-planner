// The map is a diagram of order, never directions. Roads and our links are never visible together:
// below zoom 14.5 there are links and no roads; from 14.5 there are roads and no links.
import { mapStyle, canMap, fanOut, lineBadge } from '../shared/kit.js';
import { ICON, calm, esc } from './ui.js';
import { picture } from './ui.js';
export const SWITCH = 14.5;
const LOOK = { land: '#F3F4EC', water: '#C9DAE8', park: '#E3EACB', road: '#FFFFFF', label: '#5C6052', streets: true };
const ll = (p) => [p.lng, p.lat];

export function createMap(el, { onStop = () => {}, pad = () => 60 } = {}) {
  let map = null, ready = false, marks = [], links = [], car = null, wantFit = true, latest = null, whole = false, held = false, active = -1;
  el.innerHTML = '<div class="map-canvas"></div><p class="map-note">Lines show order, not roads.</p>';
  const fail = () => { el.innerHTML = '<p class="map-fail">The map did not load. Your plan still works.</p>'; };
  if (!canMap()) { fail(); return { show() {}, now() {}, fit() {}, remove() {}, resize() {} }; }
  mapStyle(LOOK).then((style) => {
    if (!el.isConnected) return;
    style.layers = style.layers.map((l) => ((l.type === 'line' && l.id !== 'waterway') || l.id === 'building' || /pier|aeroway|highway-name/.test(l.id) ? { ...l, minzoom: SWITCH } : l));
    map = new maplibregl.Map({ container: el.firstChild, style, center: [-98, 39], zoom: 3, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false });
    map.touchZoomRotate.disableRotation();
    map.on('dragstart', () => { held = true; }); map.on('zoomstart', (e) => { if (e.originalEvent) held = true; });
    map.on('zoom', near); map.on('move', place);
    map.once('style.load', () => {
      map.addSource('links', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'links', type: 'line', source: 'links', maxzoom: SWITCH, paint: { 'line-color': ['case', ['get', 'on'], '#1D2016', '#7D8271'], 'line-width': ['case', ['get', 'on'], 3, 1.5] } });
      ready = true; if (latest) draw();
    });
    map.once('idle', () => el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  }).catch(fail);
  const near = () => el.classList.toggle('is-near', map.getZoom() >= SWITCH);
  const add = (node, at, extra = {}) => { const m = new maplibregl.Marker({ element: node }).setLngLat(at).addTo(map); marks.push({ m, node, ...extra }); return m; };
  const node = (cls, html, label, click) => { const x = document.createElement(click ? 'button' : 'div'); x.className = cls; x.innerHTML = html; if (label) x.setAttribute(click ? 'aria-label' : 'title', label); if (click) x.onclick = click; return x; };
  /** Stops too close to tell apart share one pin that carries all their numbers. */
  function group(all) {
    const kept = []; for (const x of all) {
      x.node.hidden = false; if (x.i == null) { kept.push(x); continue; } x.with = [x]; const a = map.project(x.m.getLngLat());
      const k = kept.find((y) => { if (y.i == null) return false; const b = map.project(y.m.getLngLat()); return Math.hypot(a.x - b.x, a.y - b.y) < 32; });
      if (k) { k.with.push(x); x.node.hidden = true; } else kept.push(x);
    }
    for (const k of kept) if (k.i != null) { const b = k.node.querySelector(':scope > b'), text = k.with.map((x) => x.i + 1).join(', '); if (b.textContent !== text) b.textContent = text; k.node.classList.toggle('is-group', k.with.length > 1); } return kept;
  }
  /** Markers step aside for each other; a link's minutes hide when its ends are too close to hold them. */
  function place() {
    const pins = group(marks.filter((x) => x.s)); fanOut(map, pins);
    const spots = pins.map((x) => { const p = map.project(x.m.getLngLat()), o = x.m.getOffset(); return [p.x + o.x, p.y + o.y, x.s / 2 + 26, x.s / 2 + 12]; }), taken = [];
    for (const l of links) {
      const a = map.project(l.from), b = map.project(l.to), x = a.x + (b.x - a.x) * 0.38, y = a.y + (b.y - a.y) * 0.38;
      const hit = Math.hypot(a.x - b.x, a.y - b.y) < 110 || [...spots, ...taken].some((s) => Math.abs(s[0] - x) < s[2] && Math.abs(s[1] - y) < s[3]);
      l.el.classList.toggle('is-tight', hit); if (!hit) taken.push([x, y, 54, 22]);
    }
    if (car?.at) { const pin = pins.find((x) => x.id === car.at); car.m.setOffset(pin ? [pin.m.getOffset().x + 22, pin.m.getOffset().y + 22] : [0, 0]); }
  }
  function draw() {
    const { hotel, stops, legs, points } = latest; marks.forEach((x) => x.m.remove()); marks = []; links = []; car = null;
    for (const p of points) add(node('pin', picture(p, 96) || `<b class="pin-letter">${esc(p.name[0])}</b>`, p.name), ll(p), { s: 48, id: p.id });
    legs.forEach((leg, i) => leg.chosen.steps.filter((s) => s.kind !== 'park' && (s.from.lat !== s.to.lat || s.from.lng !== s.to.lng)).forEach((s) => {
      const from = ll(s.from), to = ll(s.to), only = leg.chosen.steps.filter((x) => x.kind !== 'park').length === 1, mins = Math.round(only ? leg.chosen.minutes : s.minutes), key = [from.join(), to.join()].sort().join('|'), pair = links.find((x) => x.key === key), k = 0.38;
      if (pair) { pair.legs.push(i); pair.mins.push(mins); return; } const el2 = node('mins', ''); links.push({ key, from, to, legs: [i], mins: [mins], el: el2 }); add(el2, [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]);
    }));
    if (hotel) add(node('pin pin--hotel', ICON.bed, hotel.name), ll(hotel), { s: 40, id: 'home', fixed: true });
    stops.forEach((s, i) => add(node(`pin ${s.place.fixedTime != null ? 'pin--booked' : ''}`, `${picture(s.place, 96)}<b>${i + 1}</b>`, `${i + 1}, ${s.place.name}`, () => { const g = marks.find((x) => x.i === i)?.with || []; if (g.length > 1) { held = true; map.fitBounds(g.reduce((b, x) => b.extend(x.m.getLngLat()), new maplibregl.LngLatBounds()), { padding: 80, maxZoom: 16, animate: !calm(), duration: 400 }); } else onStop(i); }), ll(s.place), { s: 48, id: s.place.id, i }));
    for (const leg of legs) if (leg.chosen.lot) add(node('pin--station', leg.chosen.steps.find((s) => s.lines?.length)?.lines.map(lineBadge)[0] || 'P', leg.chosen.lot.name), ll(leg.chosen.lot), { s: 34, id: leg.chosen.lot.id });
    paintLinks(active); near(); if (wantFit) { wantFit = false; held = false; whole = false; frame(); } place();
  }
  const paintLinks = (on) => { active = on; for (const l of links) { const n = l.legs.indexOf(on), text = n >= 0 ? `${l.mins[n]} min` : [...new Set(l.mins)].length > 1 ? `${Math.min(...l.mins)} to ${Math.max(...l.mins)} min` : `${l.mins[0]} min`; if (l.el.textContent !== text) l.el.textContent = text; } map.getSource('links').setData({ type: 'FeatureCollection', features: links.map((l) => ({ type: 'Feature', properties: { on: l.legs.includes(on) }, geometry: { type: 'LineString', coordinates: [l.from, l.to] } })) }); links.forEach((l) => l.el.classList.toggle('is-on', l.legs.includes(on))); };
  const box = (pts) => pts.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds());
  /** Stops close together, far from the hotel, get the map to themselves until the traveller is on the way there or back. */
  function together() { const s = latest.stops.map((x) => ll(x.place)); if (s.length < 2 || !latest.hotel) return null; const wide = (b) => Math.hypot(b.getEast() - b.getWest(), b.getNorth() - b.getSouth()); return wide(box(s)) < wide(box([...s, ll(latest.hotel)])) * 0.4 ? s : null; }
  function frame(move = false) {
    const near_ = !whole && together(); if (near_) { map.fitBounds(box(near_), { padding: pad(), maxZoom: 14.2, animate: move && !calm(), duration: 500 }); return; }
    const pts = [latest.hotel && ll(latest.hotel), ...latest.stops.map((s) => ll(s.place)), ...latest.legs.flatMap((l) => (l.chosen.lot ? [ll(l.chosen.lot)] : [])), ...latest.points.map(ll)].filter(Boolean); if (!pts.length) return;
    map.fitBounds(box(pts), { padding: pad(), maxZoom: 13.5, animate: move && !calm(), duration: 500 });
  }
  return {
    /** fit: reframe. Editing a day keeps the camera where the traveller left it. */
    show(data, fit = false) { latest = { hotel: null, stops: [], legs: [], points: [], ...data }; wantFit ||= fit; if (ready) draw(); },
    /** at: index of the current stop; leg: index of the leg under way; carAt: point the car is parked at. */
    now({ at = -1, leg = -1, done = -1, carAt = null, carText = '', whole: all = false }) {
      if (!ready || !latest) return; const key = `${leg}`; if (this.key !== key) { this.key = key; paintLinks(leg); }
      if (whole !== all) { whole = all; if (!held && together()) frame(true); }
      for (const x of marks) if (x.i != null) { const all_ = x.with || [x], hot = (i) => i === at || (leg >= 0 && (i === leg || i === leg - 1)); x.node.classList.toggle('is-on', all_.some((y) => hot(y.i))); x.node.classList.toggle('is-done', all_.every((y) => y.i <= done && !hot(y.i))); }
      if (!carAt) { if (car) car.m.getElement().hidden = true; return; }
      if (!car) { const n = node('pin--car', ICON.car, carText); car = { m: add(n, ll(carAt)), at: carAt.id }; }
      const c = car.m.getElement(); c.hidden = false; c.title = carText; if (car.at !== carAt.id) { car.at = carAt.id; car.m.setLngLat(ll(carAt)); if (!calm()) c.animate([{ opacity: 0 }, { opacity: 1 }], 160); } place();
    },
    fit() { if (ready && latest) frame(); }, resize() { map?.resize(); }, remove() { map?.remove(); map = null; ready = false; },
  };
}
