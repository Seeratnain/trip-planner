// The map shows the order of the day, never how to steer: straight dots for walks, dashed arcs for drives, open double dashes for an estimated ride.
// Only a ride with a timetable follows its real line.
import { mapStyle, canMap } from '../shared/kit.js';
import { time } from '../shared/core.js';
import { lineOf } from '../next/ways.js';
const LOOK = { land: '#E9EDE6', water: '#C9D8DC', park: '#D9E4D3', road: '#FFFFFF', label: '#5F574E', streets: true }, INK = '#17130F';
const ll = (p) => [p.lng, p.lat];
// Kept as a copy of next/map.js: importing it would load that version's saved trips.
const flip = (p) => [p[1], p[0]], same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-5;
/** Rises 14% of its length above the straight line. */
function arc(a, b) {
  const k = Math.cos((a[1] * Math.PI) / 180), dx = (b[0] - a[0]) * k, dy = b[1] - a[1]; let nx = -dy, ny = dx; if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  const c = [(a[0] + b[0]) / 2 + (nx * 0.28) / k, (a[1] + b[1]) / 2 + ny * 0.28]; return Array.from({ length: 33 }, (_, i) => { const t = i / 32, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
}
function along(path, f) {
  const d = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])), all = d.reduce((a, b) => a + b, 0); let left = Math.min(Math.max(f, 0), 1) * all;
  for (let i = 0; i < d.length; i++) { if (left <= d[i] || i === d.length - 1) { const t = d[i] ? Math.min(left / d[i], 1) : 0; return [path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t]; } left -= d[i]; } return path[0];
}
/** One leg as drawable pieces, in order: {kind, path, color, line, a, b}. a and b are clock minutes when a timetable knows them. */
function pieces(leg) {
  const out = []; for (const s of leg.chosen.steps) {
    if (s.kind === 'park') continue; const from = ll(s.from), to = ll(s.to), put = (kind, path, more = {}) => path.length > 1 && !same(path[0], path.at(-1)) && out.push({ kind, path, step: s, minutes: s.minutes, ...more });
    if (s.kind === 'walk') put('walk', [from, to]); else if (s.kind === 'drive') put('drive', arc(from, to)); else if (!s.trip) put('guess', arc(from, to), { line: s.lines?.[0] });
    else { let at = from; const legs = s.trip.legs; legs.forEach((g, i) => { if (g.kind === 'walk') { const next = legs[i + 1] ? flip(legs[i + 1].a) : to; put('walk', [at, next], { minutes: g.minutes }); at = next; return; } put(g.type === 3 ? 'bus' : 'train', (g.path || [g.a, g.b]).map(flip), { color: g.color ? `#${g.color}` : INK, line: lineOf(g), a: g.depart, b: g.arrive, minutes: g.arrive - g.depart }); at = flip(g.b); }); if (legs.at(-1)?.kind === 'ride') put('walk', [at, to]); }
  } return out;
}

export function createMap(el, { onStop = () => {} } = {}) {
  let map = null, ready = false, gone = false, latest = null, legs = [], pins = [], me = null, car = null, last = null, active = -2, pts = [];
  el.innerHTML = '<div class="map-in"></div><p class="map-note">Lines show order, not directions.</p><details class="map-credit"><summary aria-label="Map credits">i</summary><p><a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p></details>';
  const none = { show() {}, at() {}, remove() {} }; if (!canMap()) { el.innerHTML = '<p class="map-fail">The map did not load. The day below still works.</p>'; return none; }
  const node = (cls, html, label, click) => { const x = document.createElement(click ? 'button' : 'div'); x.className = cls; x.innerHTML = html; if (label) x.setAttribute(click ? 'aria-label' : 'title', label); if (click) x.onclick = click; return x; };
  const mark = (n, at) => new maplibregl.Marker({ element: n }).setLngLat(at).addTo(map);
  /** Pins that would cover each other slide apart; none hides another's number. */
  function spread() {
    const list = car && !car.getElement().hidden ? [...pins, { m: car, at: car.getLngLat().toArray(), size: 34 }] : pins, q = list.map((p) => { const a = map.project(p.at); return { x: a.x, y: a.y, ox: a.x, oy: a.y, h: (p.size + 2) / 2 }; });
    for (let k = 0; k < 40; k++) { let moved = false; for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) { const a = q[i], b = q[j], need = a.h + b.h, dx = b.x - a.x, dy = b.y - a.y, px = need - Math.abs(dx), py = need - Math.abs(dy); if (px <= 0.5 || py <= 0.5) continue; moved = true; if (px < py) { const s = (Math.sign(dx) || 1) * px / 2; a.x -= s; b.x += s; } else { const s = (Math.sign(dy) || 1) * py / 2; a.y -= s; b.y += s; } } if (!moved) break; }
    // A pin that had to move keeps a line to the spot it stands for.
    list.forEach((p, i) => { const dx = q[i].x - q[i].ox, dy = q[i].y - q[i].oy, far = Math.hypot(dx, dy), n = p.m.getElement(); p.m.setOffset([dx, dy]); let tie = n.querySelector('.tie'); const from = 19; if (far < from + 5) { tie?.remove(); return; } if (!tie) { tie = document.createElement('i'); tie.className = 'tie'; n.append(tie); } tie.style.width = `${far - from}px`; tie.style.transform = `rotate(${Math.atan2(-dy, -dx)}rad) translateX(${from}px)`; });
  }
  let framed = -1; const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** The whole day, or the journey under way when it runs off the edge of the day. */
  const frame = (leg = -1, move = false) => { framed = leg; const list = leg >= 0 ? legs[leg].flatMap((p) => p.path) : pts; if (!list.length) return; const b = list.reduce((x, p) => x.extend(p), new maplibregl.LngLatBounds()); map.fitBounds(b, { padding: leg >= 0 ? { top: 76, bottom: 56, left: 64, right: 76 } : { top: 60, bottom: 56, left: 40, right: 40 }, maxZoom: 14.4, animate: move && !calm(), duration: 600 }); };
  const off = (leg) => { if (leg < 0 || !legs[leg]?.length) return false; const b = pts.reduce((x, p) => x.extend(p), new maplibregl.LngLatBounds()), w = (b.getEast() - b.getWest()) * 0.35, h = (b.getNorth() - b.getSouth()) * 0.35; return legs[leg].some((p) => p.path.some(([x, y]) => x < b.getWest() - w || x > b.getEast() + w || y < b.getSouth() - h || y > b.getNorth() + h)); };
  const paint = (on) => { active = on; map.getSource('ways').setData({ type: 'FeatureCollection', features: legs.flatMap((l, i) => l.map((p) => ({ type: 'Feature', properties: { on: i === on, kind: p.kind, color: p.color || INK }, geometry: { type: 'LineString', coordinates: p.kind === 'walk' && p.path.length > 2 ? [p.path[0], p.path.at(-1)] : p.path } }))) }); };
  function draw() {
    const { v, trip, hotel, look } = latest; pins.forEach((p) => p.m.remove()); pins = []; const all = [...v.stops.map((s) => s.legView), v.home.legView]; legs = all.map((l, i) => ((i === 0 || i === all.length - 1) && !hotel ? [] : pieces(l)));
    v.stops.forEach((s, i) => { const n = node(`pin k-${look(s.place)}`, `${i + 1}`, `${i + 1}, ${s.place.name}, ${time(s.told ?? s.begin)}`, () => onStop(i)); pins.push({ m: mark(n, ll(s.place)), n, at: ll(s.place), size: 36, i }); });
    if (hotel) { const n = node('pin pin--hotel', 'Hotel', trip.hotel.name); pins.push({ m: mark(n, ll(trip.hotel)), n, at: ll(trip.hotel), size: 40 }); }
    const near = pins.filter((p) => p.i != null).map((p) => p.at), all_ = [...near, ...(hotel ? [ll(trip.hotel)] : []), ...legs.flatMap((l) => l.flatMap((p) => p.path))], wide_ = (l) => Math.max(...l.map((p) => p[0])) - Math.min(...l.map((p) => p[0])) + Math.max(...l.map((p) => p[1])) - Math.min(...l.map((p) => p[1]));
    pts = near.length > 1 && wide_(all_) > 2.2 * wide_(near) ? near : all_; // a hotel far away must not squeeze the stops together
    el.querySelector('.map-note').textContent = legs.some((l) => l.some((p) => p.kind === 'train' || p.kind === 'bus')) ? 'Solid lines are real routes. The rest show order only.' : 'Lines show order, not directions.';
    paint(-1); frame(); spread(); if (last) api.at(...last);
  }
  mapStyle(LOOK).then((style) => {
    if (gone || !el.isConnected) return; map = new maplibregl.Map({ container: el.firstChild, style, center: [-98, 39], zoom: 3, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, cooperativeGestures: false }); map.touchZoomRotate.disableRotation(); map.on('zoom', spread);
    let w = '', later; map.on('resize', () => { const c = `${el.clientWidth}x${el.clientHeight}`; if (c === w) return; w = c; clearTimeout(later); later = setTimeout(() => { if (!gone) { frame(framed); spread(); } }, 60); });
    map.once('style.load', () => { if (gone) return; map.addSource('ways', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      const L = (id, on, kinds, paint_, cap = 'butt') => map.addLayer({ id, type: 'line', source: 'ways', filter: ['all', ['==', ['get', 'on'], on], ['in', ['get', 'kind'], ['literal', kinds]]], layout: { 'line-cap': cap, 'line-join': 'round' }, paint: paint_ });
      for (const [on, k, c] of [[false, 1, '#5F574E'], [true, 1.9, INK]]) { L(`walk${on}`, on, ['walk'], { 'line-color': c, 'line-width': 2.6 * k, 'line-dasharray': [0, 2.2] }, 'round'); L(`drive${on}`, on, ['drive'], { 'line-color': c, 'line-width': 2 * k, 'line-dasharray': [3, 2] }); L(`guess${on}`, on, ['guess'], { 'line-color': c, 'line-width': 1.2 * k, 'line-gap-width': 2.4 * k, 'line-dasharray': [4, 3] }); L(`sure${on}`, on, ['train', 'bus'], { 'line-color': ['get', 'color'], 'line-width': 2.2 * k }); }
      ready = true; if (latest) draw(); });
  }).catch(() => { el.innerHTML = '<p class="map-fail">The map did not load. The day below still works.</p>'; });
  const api = {
    show(v, trip, hotel, look) { latest = { v, trip, hotel, look }; if (ready) draw(); },
    /** x: the part of the day under way, m: the clock. */
    at(x, m) {
      last = [x, m]; if (!ready || !latest) return; const leg = x.k === 'leg' ? x.i : -1; if (leg !== active) { paint(leg); const to = off(leg) ? leg : -1; if (to !== framed) frame(to, true); } const { v, hotel } = latest;
      pins.forEach((p) => { p.n.classList.toggle('is-on', x.k === 'stop' && p.i === x.i); p.n.classList.toggle('is-past', p.i != null && v.stops[p.i].end <= m && !(x.k === 'stop' && p.i === x.i)); });
      let at; if (leg >= 0 && legs[leg]?.length) { const f = Math.min(0.999, Math.max(0, (m - x.a) / Math.max(1, x.b - x.a))), total = legs[leg].reduce((s, p) => s + (p.minutes || 1), 0); let t = f * total; for (const p of legs[leg]) { const w = p.minutes || 1; if (t <= w || p === legs[leg].at(-1)) { at = along(p.path, Math.min(1, t / w)); break; } t -= w; } } else { const s = v.stops[Math.min(x.i, v.stops.length - 1)]; at = x.k === 'free' && !x.there && x.i > 0 ? ll(v.stops[x.i - 1].place) : s ? ll(s.place) : ll(latest.trip.hotel); }
      if (x.k === 'leg') { if (!me) me = mark(node('me', '', 'You'), at); else me.setLngLat(at); me.getElement().hidden = false; } else if (me) me.getElement().hidden = true;
      const where = (x.l || x.s?.legView)?.carAt; const driving = leg >= 0 && ['drive', 'fetch'].includes(x.l.chosen.mode); if (car) car.getElement().hidden = driving; if (latest.trip.hasCar && where?.lat != null && !driving) { if (!car) car = mark(node('pin-car', '<svg class="ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 11.500 4.700 6.600A1.600 1.600 0 0 1 6.200 5.500h7.600a1.600 1.600 0 0 1 1.500 1.100L17 11.500V15H3Zm.5 0h13M5 15v1.500M15 15v1.500"/></svg>', where.label), ll(where)); const c = ll(where), was = car.getLngLat(); if (was.lng !== c[0] || was.lat !== c[1] || !car.placed) { car.placed = true; car.setLngLat(c); spread(); } }
    },
    remove() { gone = true; map?.remove(); map = null; ready = false; },
  }; return api;
}
