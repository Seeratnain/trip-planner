// The map shows where the day goes, never how to steer. Drives leap over the city as arcs and walks are plain dots, both hidden once streets appear.
// Trains and buses follow their real line, because that is where they run.
import { mapStyle, canMap } from '../shared/kit.js';
import { ICON, calm, esc, picture, shotOf } from './ui.js';
import { badge, lineOf, long, mins } from './ways.js';
export const SWITCH = 14.5;
const LOOK = { land: '#EEF1EC', water: '#C4D9DC', park: '#DCE7D8', road: '#FFFFFF', label: '#4A635F', streets: true }, INK = '#10312E', QUIET = '#4A635F';
const ll = (p) => [p.lng, p.lat], flip = (p) => [p[1], p[0]], same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-5;
/** Rises 14% of its length above the straight line. */
function arc(a, b) {
  const k = Math.cos((a[1] * Math.PI) / 180), dx = (b[0] - a[0]) * k, dy = b[1] - a[1]; let nx = -dy, ny = dx; if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  const c = [(a[0] + b[0]) / 2 + (nx * 0.28) / k, (a[1] + b[1]) / 2 + ny * 0.28]; return Array.from({ length: 33 }, (_, i) => { const t = i / 32, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
}
export function along(path, f) {
  const d = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])), all = d.reduce((a, b) => a + b, 0); let left = Math.min(Math.max(f, 0), 1) * all;
  for (let i = 0; i < d.length; i++) { if (left <= d[i] || i === d.length - 1) { const t = d[i] ? Math.min(left / d[i], 1) : 0; return [path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t]; } left -= d[i]; } return path[0];
}
/** One leg as drawable pieces, in order: {kind, path, color, line, a, b}. a and b are clock minutes when a timetable knows them. */
export function pieces(leg) {
  const out = []; for (const s of leg.chosen.steps) {
    if (s.kind === 'park') continue; const from = ll(s.from), to = ll(s.to), put = (kind, path, more = {}) => path.length > 1 && !same(path[0], path.at(-1)) && out.push({ kind, path, step: s, minutes: s.minutes, ...more });
    if (s.kind === 'walk') put('walk', [from, to]); else if (s.kind === 'drive') put('drive', arc(from, to)); else if (!s.trip) put('guess', arc(from, to), { line: s.lines?.[0] });
    else { let at = from; const legs = s.trip.legs; legs.forEach((g, i) => { if (g.kind === 'walk') { const next = legs[i + 1] ? flip(legs[i + 1].a) : to; put('walk', [at, next], { minutes: g.minutes }); at = next; return; } put(g.type === 3 ? 'bus' : 'train', (g.path || [g.a, g.b]).map(flip), { color: g.color ? `#${g.color}` : INK, line: lineOf(g), a: g.depart, b: g.arrive, minutes: g.arrive - g.depart }); at = flip(g.b); }); if (legs.at(-1)?.kind === 'ride') put('walk', [at, to]); }
  } return out;
}

export function createMap(el, { onStop = () => {}, onIdea = () => {}, pad = () => 60 } = {}) {
  let map = null, ready = false, marks = [], legs = [], car = null, me = null, tag = null, tagPath = null, wantFit = true, latest = null, held = false, active = -1, whole = true, last = null, spot = null, hinted = -1;
  el.innerHTML = '<div class="map-canvas"></div><p class="map-note">Driving and walking lines are not directions</p><button class="btn btn--line map-frame" hidden></button><details class="map-credit"><summary aria-label="Map credits">i</summary><p><a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p></details>';
  const swap = el.querySelector('.map-frame'), fail = () => { el.innerHTML = '<p class="map-fail">The map did not load. Your plan still works.</p>'; };
  if (!canMap()) { fail(); return { show() {}, now() {}, hint() {}, remove() {}, resize() {} }; }
  const setWhole = (v, move = true) => { whole = v; held = false; frame(move); label(); }, label = () => { swap.hidden = !latest?.stops.length || (whole && active < 0 && !held); swap.textContent = held || !whole ? 'Whole day' : 'This part'; };
  swap.onclick = () => setWhole(held || !whole);
  mapStyle(LOOK).then((style) => {
    if (!el.isConnected) return;
    style.layers = style.layers.map((l) => ((l.type === 'line' && l.id !== 'waterway') || l.id === 'building' || /pier|aeroway|highway-name/.test(l.id) ? { ...l, minzoom: SWITCH } : l));
    map = new maplibregl.Map({ container: el.firstChild, style, center: [-98, 39], zoom: 3, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false }); map.touchZoomRotate.disableRotation();
    const hold = () => { held = true; label(); }; map.on('dragstart', hold); map.on('zoomstart', (e) => { if (e.originalEvent) hold(); }); map.on('zoom', near); map.on('move', place); map.on('moveend', place);
    map.once('style.load', () => {
      map.addSource('ways', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }); const L = (id, on, kinds, paint, extra = {}) => map.addLayer({ id, type: 'line', source: 'ways', filter: ['all', ['==', ['get', 'on'], on], ['in', ['get', 'kind'], ['literal', kinds]]], layout: { 'line-cap': extra.cap || 'butt', 'line-join': 'round' }, paint, ...(extra.max ? { maxzoom: SWITCH } : {}) });
      L('off-drive', false, ['drive'], { 'line-color': QUIET, 'line-width': 2, 'line-dasharray': [4, 2.5] }, { max: 1 }); L('off-guess', false, ['guess'], { 'line-color': QUIET, 'line-width': 3, 'line-dasharray': [0.7, 0.9] }); L('off-walk', false, ['walk'], { 'line-color': QUIET, 'line-width': 2.5, 'line-dasharray': [0, 2.4] }, { cap: 'round', max: 1 });
      L('off-bus', false, ['bus'], { 'line-color': QUIET, 'line-width': 1, 'line-gap-width': 2 }); L('off-train', false, ['train'], { 'line-color': QUIET, 'line-width': 2.5 });
      L('on-drive', true, ['drive'], { 'line-color': INK, 'line-width': 4, 'line-dasharray': [2.25, 1.25] }, { max: 1 }); L('on-guess', true, ['guess'], { 'line-color': INK, 'line-width': 5, 'line-dasharray': [0.6, 0.8] }); L('on-walk', true, ['walk'], { 'line-color': INK, 'line-width': 4.5, 'line-dasharray': [0, 2.1] }, { cap: 'round', max: 1 });
      L('on-case', true, ['train', 'bus'], { 'line-color': '#FFFFFF', 'line-width': 10 }); L('on-bus', true, ['bus'], { 'line-color': INK, 'line-width': 1.5, 'line-gap-width': 3 }); L('on-train', true, ['train'], { 'line-color': ['get', 'color'], 'line-width': 6 });
      ready = true; if (latest) draw();
    });
  }).catch(fail);
  const near = () => el.classList.toggle('is-near', map.getZoom() >= SWITCH);
  const node = (cls, html, label_, click) => { const x = document.createElement(click ? 'button' : 'div'); x.className = cls; x.innerHTML = html; if (label_) x.setAttribute(click ? 'aria-label' : 'title', label_); if (click) x.onclick = click; return x; };
  const add = (n, at, extra = {}) => { const m = new maplibregl.Marker({ element: n }).setLngLat(at).addTo(map); marks.push({ m, node: n, ...extra }); return m; };
  /** Square pins slide apart along whichever side needs the least room, so none covers another's number. */
  function spread(list) {
    const pos = list.map((x) => { const q = map.project(x.m.getLngLat()), on = x.node.classList.contains('is-on'), half = (x.i == null ? x.s : on ? 56 : x.with?.length > 1 ? (x.with.length > 2 ? 60 : 48) : 40) / 2; return { x: q.x, y: q.y, ox: q.x, oy: q.y, half }; });
    for (let k = 0; k < 60; k++) { let moved = false; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = pos[i], b = pos[j], need = a.half + b.half + 3, dx = b.x - a.x, dy = b.y - a.y, px = need - Math.abs(dx), py = need - Math.abs(dy); if (px <= 0.5 || py <= 0.5) continue; moved = true;
      const wa = list[i].fixed ? 0 : list[j].fixed ? 1 : 0.5, side = px <= py, by = side ? px : py, way = (side ? dx : dy) || (j % 2 ? 1 : -1), s = Math.sign(way); if (side) { a.x -= s * by * wa; b.x += s * by * (1 - wa); } else { a.y -= s * by * wa; b.y += s * by * (1 - wa); }
    } if (!moved) break; }
    list.forEach((x, i) => x.m.setOffset([pos[i].x - pos[i].ox, pos[i].y - pos[i].oy]));
  }
  /** Pins that would hide each other step aside, tied to their true point by a hairline. Only when that is not enough do they share one. */
  function group(limit) {
    const kept = []; for (const x of marks.filter((y) => y.s && y.idea == null)) { x.node.hidden = false; if (x.i == null) { kept.push(x); continue; } x.with = [x]; const a = map.project(x.m.getLngLat()), k = kept.find((y) => { if (y.i == null) return false; const b = map.project(y.m.getLngLat()); return Math.hypot(a.x - b.x, a.y - b.y) < limit; }); if (k) { k.with.push(x); x.node.hidden = true; } else kept.push(x); }
    for (const k of kept) if (k.i != null) { const b = k.node.querySelector(':scope > b'), text = k.with.length > 2 ? `${k.with.length} stops` : k.with.map((x) => x.i + 1).join(', '); if (b.textContent !== text) b.textContent = text; k.node.classList.toggle('is-group', k.with.length > 1); } spread(kept); return kept;
  }
  /** The minutes sit on their line wherever no pin is in the way. */
  function settle() {
    if (!tag || !tagPath) return; const t = tag.getElement(), w = t.offsetWidth || 90, h = t.offsetHeight || 24, W = el.clientWidth, H = el.clientHeight, boxes = marks.filter((x) => !x.node.hidden && !x.node.classList.contains('pin-root') && (x.idea == null || x.idea === hinted)).map((x) => { const p = map.project(x.m.getLngLat()), o = x.m.getOffset(), s = Math.max(x.node.offsetWidth, 28) / 2 + 3; return [p.x + o.x - s, p.y + o.y - s, p.x + o.x + s, p.y + o.y + s]; }).concat([[0, 0, W, 34]]);
    let best = null; for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) for (const [ox, oy] of [[0, -h / 2 - 6], [0, h / 2 + 6], [w / 2 + 10, 0], [-w / 2 - 10, 0]]) { const at = along(tagPath, f), p = map.project(at), x = p.x + ox, y = p.y + oy, b = [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; let bad = Math.max(0, 4 - b[0]) * h + Math.max(0, b[2] - W + 4) * h + Math.max(0, 4 - b[1]) * w + Math.max(0, b[3] - H + 34) * w; for (const k of boxes) bad += Math.max(0, Math.min(b[2], k[2]) - Math.max(b[0], k[0])) * Math.max(0, Math.min(b[3], k[3]) - Math.max(b[1], k[1])); if (!best || bad < best.bad) best = { bad, at, o: [ox, oy] }; if (!bad) break; }
    tag.setLngLat(best.at).setOffset(best.o);
  }
  /** The traveller sits at the edge of a pin, not over its picture. */
  function edge() { if (!me || !spot) return; const p = map.project(spot), on = marks.some((x) => x.m !== me && x.i !== undefined && !x.node.hidden && (() => { const q = map.project(x.m.getLngLat()), o = x.m.getOffset(); return Math.hypot(q.x + o.x - p.x, q.y + o.y - p.y) < 22; })()) || (latest?.hotel && Math.hypot(map.project(ll(latest.hotel)).x - p.x, map.project(ll(latest.hotel)).y - p.y) < 18); me.setOffset(on ? [-20, 20] : [0, 0]); }
  function place() {
    let pins; for (const limit of [6, 14, 24, 36]) { pins = group(limit); if (!pins.some((x) => { const o = x.m.getOffset(); return Math.hypot(o.x, o.y) > 58; })) break; }
    for (const x of pins) { const o = x.m.getOffset(), d = Math.hypot(o.x, o.y), t = x.tail; if (!t) continue; t.hidden = d < x.s / 2; if (!t.hidden) { t.style.height = `${d}px`; t.style.transform = `rotate(${Math.atan2(o.x, -o.y)}rad)`; } }
    if (car?.at) { const pin = pins.find((x) => x.id === car.at || x.with?.some((w) => w.id === car.at)); car.m.setOffset(pin ? [pin.m.getOffset().x + 24, pin.m.getOffset().y + 24] : [0, 0]); } edge(); if (!map.isMoving()) settle();
  }
  function draw() {
    const { hotel, stops, points, ideas } = latest; marks.forEach((x) => x.m.remove()); marks = []; car = null; me = null; tag?.remove(); tag = null; legs = latest.legs.map(pieces);
    const face = (p) => picture(p, 96) || (shotOf(p) ? `<img src="${shotOf(p)}" alt="">` : `<span class="pin-letter">${esc(p.name[0])}</span>`);
    for (const p of points) add(node('pin', face(p), p.name), ll(p), { s: 44, id: p.id });
    if (hotel) add(node('pin pin--hotel', ICON.bed, hotel.name), ll(hotel), { s: 32, id: 'home', fixed: true });
    latest.legs.forEach((leg) => { if (leg.chosen.lot) add(node('pin--station', leg.chosen.steps.flatMap((s) => s.lines || []).slice(0, 1).map(badge)[0] || 'P', `${leg.chosen.lot.name}, parking`), ll(leg.chosen.lot), { s: 28, id: leg.chosen.lot.id }); });
    stops.forEach((s, i) => { const n = node('pin', `${face(s.place)}<b>${i + 1}</b><i class="pin-tick">${ICON.tick}</i>`, `${i + 1}, ${s.place.name}`, () => { const g = marks.find((x) => x.i === i)?.with || []; if (g.length > 1) { held = true; label(); map.fitBounds(box(g.map((x) => x.m.getLngLat().toArray())), { padding: 80, maxZoom: 16, animate: !calm(), duration: 400 }); } else onStop(i); }), tail = document.createElement('i'); tail.className = 'pin-tail'; tail.hidden = true; const dot = node('pin-root', ''); dot.append(tail); add(dot, ll(s.place)); add(n, ll(s.place), { s: 44, id: s.place.id, i, tail }); });
    ideas.forEach((x, i) => add(node('pin pin--idea', face(x.place), x.place.name, () => onIdea(i)), ll(x.place), { s: 32, id: x.place.id, idea: i })); for (const x of marks) if (x.idea != null) x.node.hidden = x.idea !== hinted;
    paintWays(active); near(); if (wantFit) { wantFit = false; held = false; whole = true; frame(); } place(); label(); if (last) api.now(last);
  }
  function paintWays(on) {
    active = on; map.getSource('ways').setData({ type: 'FeatureCollection', features: legs.flatMap((l, i) => l.map((p) => ({ type: 'Feature', properties: { on: i === on, kind: p.kind, color: p.color || INK }, geometry: { type: 'LineString', coordinates: p.path } }))) });
    tag?.remove(); tag = null; const list = legs[on] || [], big = [...list].sort((a, b) => b.minutes - a.minutes)[0]; if (!big) return;
    const l = latest.legs[on], exact = list.some((p) => p.a != null) && l.chosen.mode === 'transit'; tag = new maplibregl.Marker({ element: node('mins', `${big.line ? badge(big.line) : ''}${big.kind === 'guess' ? 'Estimate, no timetable: ' : exact ? '' : 'About '}${long(mins(l.chosen))}`), anchor: 'center' }).setLngLat(along(big.path, 0.5)).addTo(map); tagPath = big.path; settle();
  }
  const box = (pts) => pts.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds());
  /** Opens on the whole day, hotel and car park included. While playing, both ends of the part under way. */
  function frame(move = false) {
    const go = (pts, maxZoom) => pts.length && map.fitBounds(box(pts), { padding: pad(), maxZoom, animate: move && !calm(), duration: 600 });
    if (!whole && legs[active]?.length) return go(legs[active].flatMap((p) => p.path), latest.legs[active].chosen.mode === 'walk' ? 15 : 14.2);
    go([latest.hotel && ll(latest.hotel), ...latest.stops.map((s) => ll(s.place)), ...latest.legs.flatMap((l) => (l.chosen.lot ? [ll(l.chosen.lot)] : [])), ...latest.points.map(ll), ...legs.flatMap((l) => l.flatMap((p) => p.path))].filter(Boolean), 14);
  }
  const api = {
    show(data, fit = false) { latest = { hotel: null, stops: [], legs: [], points: [], ideas: [], ...data }; wantFit ||= fit; if (ready) draw(); },
    /** at: current stop. leg: leg under way. me: where the traveller is. follow: the camera keeps to the part being played. */
    now(args) {
      last = args; const { at = -1, leg = -1, done = -1, carAt = null, carText = '', follow = false, end = false } = args; if (!ready || !latest) return; if (active !== leg) { paintWays(leg); if (follow && !held) { if (leg >= 0) { whole = false; frame(true); } else if (end) { whole = true; frame(true); } } label(); }
      for (const x of marks) if (x.i != null) { const w = x.with || [x], hot = (i) => i === at || (leg >= 0 && (i === leg || i === leg - 1)); x.node.classList.toggle('is-on', w.some((y) => hot(y.i))); x.node.classList.toggle('is-done', w.every((y) => y.i <= done && !hot(y.i))); } place();
      if (carAt) { if (!car) { const n = node('pin--car', ICON.car, carText); car = { m: add(n, ll(carAt)), at: carAt.id }; } const c = car.m.getElement(); c.hidden = false; c.title = carText; if (car.at !== carAt.id) { car.at = carAt.id; car.m.setLngLat(ll(carAt)); } place(); } else if (car) car.m.getElement().hidden = true;
      if (spot) api.at(spot);
    },
    at(where) { spot = where; if (!ready || !where) return; if (!me) me = add(node('pin--me', '', 'You'), where); else me.setLngLat(where); edge(); },
    hint(i) { hinted = i; for (const x of marks) if (x.idea != null) { x.node.classList.toggle('is-on', x.idea === i); x.node.hidden = x.idea !== i; } },
    whole() { if (ready && latest) setWhole(true, false); }, resize() { if (!map) return; const c = map.getCanvas(), was = [c.clientWidth, c.clientHeight]; map.resize(); if (ready && latest && !held && (Math.abs(c.clientWidth - was[0]) > 8 || Math.abs(c.clientHeight - was[1]) > 8)) frame(); }, remove() { map?.remove(); map = null; ready = false; },
  }; return api;
}
