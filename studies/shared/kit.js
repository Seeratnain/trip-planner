// Logic the three studies share. No look lives here: each study owns its own markup, type and motion.
import { esc, span, time, photoFor, src, safeLink, toInput, fromInput, findPlaces, placeUrl } from './core.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wide = () => matchMedia('(min-width: 900px)').matches;
const r = Math.round;

// ---------- transport in one sentence ----------
const inkFor = { E: '#111111', C: '#111111', K: '#111111' };
export const lineInk = (id) => inkFor[id] || '#ffffff';
export const lineBadge = (l) => `<b class="line" style="--line:${l.color};--line-ink:${lineInk(l.id)}">${esc(l.id)}</b>`;
const rideOf = (o) => o.steps.find((s) => s.kind === 'transit');
const lineNames = (s) => s.lines.map((l) => lineBadge(l)).join(' and ') + (s.lines.length ? (s.lines.length > 1 ? ' Lines' : ' Line') : '');

/** The main sentence for a way of travelling. HTML, already escaped. */
export function say(o, toHotel = false) {
  const ride = rideOf(o);
  const walk = o.steps.find((s) => s.kind === 'walk');
  const park = r(o.parkMinutes);
  if (o.mode === 'walk') return `Walk ${r(o.minutes)} min`;
  if (o.mode === 'drive') return `Drive ${r(o.driveMinutes)} min, then ${park} to park${toHotel ? ' at the hotel' : ''}`;
  if (o.mode === 'fetch' && ride) return `${ride.lines.length ? `Take the ${lineNames(ride)}` : 'Ride'} ${r(ride.minutes)} min back to the car, then drive ${r(o.driveMinutes)}${park ? ` and park ${park}` : ''}`;
  if (o.mode === 'fetch' && r(walk?.minutes || 0) < 1) return `Collect the car, drive ${r(o.driveMinutes)} min${park ? `, then ${park} to park` : ''}`;
  if (o.mode === 'fetch') return `Walk ${r(walk?.minutes || 0)} min back to the car, then drive ${r(o.driveMinutes)}${park ? ` and park ${park}` : ''}`;
  if (o.mode === 'parkride') return `Drive ${r(o.driveMinutes)} min, park at ${esc(o.lot.name.replace(/ station$/i, ''))}, then ${ride?.lines.length ? `take the ${lineNames(ride)}` : ride ? 'ride' : 'walk'}`;
  return ride?.lines.length ? `Take the ${lineNames(ride)}, ${r(o.minutes)} min` : `Transit, about ${r(o.minutes)} min`;
}
/** A place name inside a sentence: "the concert at Disney Hall", but "The Broad" stays as it is. */
export const into = (name) => (/^(concert|dinner|lunch|brunch|breakfast|show|tour|match|game|drinks|party|festival|exhibition)\b/i.test(name) ? `the ${name[0].toLowerCase()}${name.slice(1)}` : name);
/** Two or three words: the name of a way, for a button or a band. */
export function nameOf(o) {
  const ride = rideOf(o);
  if (o.mode === 'walk') return 'Walk';
  if (o.mode === 'drive') return 'Drive';
  if (o.mode === 'fetch') return 'Go back for the car';
  if (o.mode === 'parkride') return 'Park and ride';
  return ride?.lines.length ? `${ride.lines.map((l) => l.id).join(' and ')} ${ride.lines.length > 1 ? 'Lines' : 'Line'}` : 'Transit';
}
export function detail(o) {
  const ride = rideOf(o);
  if (!ride) return '';
  if (ride.rough) return 'Check the route in Google Maps.';
  return `${esc(ride.board)} to ${esc(ride.alight)}.${o.lot ? ` Parking: ${esc(o.lot.price)}.` : ''}`;
}
/** Where the car would be left if this way were chosen. */
export function carAfter(o, leg, trip, before) {
  if (!trip.hasCar) return '';
  if (o.mode === 'parkride') return o.lot.name;
  if (o.mode === 'drive' || o.mode === 'fetch') return leg.to.id === 'home' ? 'the hotel' : leg.to.name;
  return before || 'the hotel';
}

/** Writes into every [data-after="mode"] when that way would get everyone back. */
export function sayAfter(root, store, day, leg) {
  store.whatIf(day, leg.key, leg.options.map((o) => o.mode)).then((all) => { for (const el of $$('[data-after]', root)) { const w = all[el.dataset.after]; if (w) el.textContent = w.fits && w.back != null ? `Day ends at ${time(w.back)}.` : 'Makes this day too long.'; } }).catch(() => {});
}
/** Call before redrawing; call the result after, and the keyboard stays where it was. */
export function refocus(root) {
  const a = document.activeElement; if (!a || a === document.body || !root.contains(a)) return () => {};
  const d = [...a.attributes].find((x) => x.name.startsWith('data-')); if (!d) return () => {};
  return () => { if (!document.activeElement || document.activeElement === document.body) root.querySelector(`[${d.name}="${CSS.escape(d.value)}"]`)?.focus({ preventScroll: true }); };
}

// ---------- the day, minute by minute ----------
const pt = (p) => [p.lng, p.lat];
/**
 * A gapless run of parts from the start of the day until everyone is back.
 * Each part: {kind: free|visit|wait|drive|park|walk|transit, a, b (minutes), from, to, car (point|null while driving), carLabel, leg, stop}
 */
export function timeline(view, trip) {
  if (!view?.home) return [];
  const out = [];
  const home = { ...trip.hotel, id: 'home' };
  let car = trip.hasCar ? { ...home, label: 'the hotel' } : null;
  let t = Math.min(trip.dayStart, view.depart ?? trip.dayStart);
  let at = home;
  const push = (kind, b, more) => { if (b - t > 0.4) { out.push({ kind, a: t, b, from: pt(at), to: pt(at), car: car && pt(car), carLabel: car?.label || '', ...more }); } t = Math.max(t, b); };
  const legs = [...view.stops.map((s) => ({ leg: s.legView, stop: s })), { leg: view.home.legView, stop: null }];
  legs.forEach(({ leg, stop }, i) => {
    push('free', leg.depart, { stop: i ? view.stops[i - 1] : null, next: stop, until: leg.depart });
    const scale = (leg.arrive - leg.depart) / Math.max(leg.chosen.steps.reduce((n, s) => n + s.minutes, 0), 1);
    for (const s of leg.chosen.steps) {
      if (s.kind === 'park') {
        const label = s.at.id === 'home' ? 'the hotel' : (s.at.name || leg.to.name);
        car = { ...s.at, label };
        push('park', t + s.minutes * scale, { leg, legIndex: i, step: s });
        at = s.at;
      } else {
        const driving = s.kind === 'drive';
        const hold = car;
        if (driving) car = null;
        push(s.kind, t + s.minutes * scale, { from: pt(s.from), to: pt(s.to), leg, legIndex: i, step: s });
        at = s.to;
        if (driving) car = hold && { ...s.to, id: s.to.id, lat: s.to.lat, lng: s.to.lng, label: s.to.id === 'home' ? 'the hotel' : s.to.name };
      }
    }
    t = Math.max(t, leg.arrive);
    if (stop) {
      at = stop.place;
      push('wait', stop.begin, { stop });
      push('visit', stop.end, { stop });
    }
  });
  return out;
}
export const partAt = (parts, m) => parts.find((p) => m >= p.a && m < p.b) || (m < (parts[0]?.a ?? 0) ? parts[0] : parts[parts.length - 1]);

/** A gentle bow between two points, bent away from `centre` so a day reads as a loop, never as claimed streets. */
export function bow(a, b, centre, amount = 0.16, n = 28) {
  const k = Math.cos((a[1] * Math.PI) / 180);
  const dx = (b[0] - a[0]) * k, dy = b[1] - a[1];
  if (Math.hypot(dx, dy) < 1e-5) return [a, b];
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let nx = -dy, ny = dx;
  if (centre && nx * (mid[0] - centre[0]) * k + ny * (mid[1] - centre[1]) < 0) { nx = -nx; ny = -ny; }
  const c = [mid[0] + (nx * amount * 2) / k, mid[1] + ny * amount * 2];
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
}
export const along = (line, t) => {
  if (line.length < 2) return line[0];
  const x = Math.min(Math.max(t, 0), 1) * (line.length - 1), i = Math.min(Math.floor(x), line.length - 2), f = x - i;
  return [line[i][0] + (line[i + 1][0] - line[i][0]) * f, line[i][1] + (line[i + 1][1] - line[i][1]) * f];
};
export const centreOf = (points) => [points.reduce((n, p) => n + p[0], 0) / points.length, points.reduce((n, p) => n + p[1], 0) / points.length];

// ---------- the base map, recoloured ----------
let base = null;
export async function mapStyle(c) {
  base ||= fetch('https://tiles.openfreemap.org/styles/positron').then((x) => { if (!x.ok) throw new Error('style'); return x.json(); }).catch((e) => { base = null; throw e; });
  const s = structuredClone(await base);
  const keepLabels = new Set(['label_city', 'label_city_capital', 'label_town', 'water_name_point_label', ...(c.streets ? ['highway-name-major'] : [])]);
  s.layers = s.layers.filter((l) => l.id !== 'landuse_residential' && !/rail|shield|boundary|aeroway|ice_shelf|glacier|subtle|tunnel|dashline|highway_path/.test(l.id) && (l.type !== 'symbol' || keepLabels.has(l.id)))
    .map((l) => {
      const p = l.paint || {};
      if (l.type === 'background') return { ...l, paint: { 'background-color': c.land } };
      if (l.id === 'water') return { ...l, paint: { 'fill-color': c.water } };
      if (l.type === 'fill') return { ...l, paint: { 'fill-color': l.id === 'building' ? c.road : c.park, 'fill-opacity': l.id === 'building' ? 0.5 : 1 } };
      if (l.id === 'waterway') return { ...l, paint: { 'line-color': c.water, 'line-width': 1 } };
      if (l.type === 'line') return { ...l, paint: { ...p, 'line-color': /casing/.test(l.id) ? c.land : c.road } };
      return { ...l, paint: { ...p, 'text-color': c.label, 'text-halo-color': /water/.test(l.id) ? c.water : c.land, 'text-halo-width': 1.2, 'text-halo-blur': 0 } };
    });
  return s;
}
export const canMap = () => Boolean(window.maplibregl);

/** Nudges overlapping markers apart. list: {m: Marker, s: size, fixed}. */
export function fanOut(map, list) {
  const pos = list.map((x) => { const q = map.project(x.m.getLngLat()); return { x: q.x, y: q.y, ox: q.x, oy: q.y }; });
  for (let k = 0; k < 40; k++) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const need = (list[i].s + list[j].s) / 2 + 3; let dx = pos[j].x - pos[i].x, dy = pos[j].y - pos[i].y; const d = Math.hypot(dx, dy);
    if (d >= need) continue; if (d < 1) { dx = Math.cos(j * 2.1); dy = Math.sin(j * 2.1); } const f = (need - d) / 2 / Math.max(d, 1);
    if (!list[i].fixed) { pos[i].x -= dx * f; pos[i].y -= dy * f; } if (!list[j].fixed) { pos[j].x += dx * f; pos[j].y += dy * f; }
  }
  list.forEach((x, i) => x.m.setOffset([pos[i].x - pos[i].ox, pos[i].y - pos[i].oy]));
}

// ---------- pictures ----------
export function img(place, width, cls = '') {
  const p = photoFor(place);
  if (!p) return '';
  return `<img class="${cls}" src="${esc(src(p, width))}" alt="" style="object-position:${p.focus}${p.zoom ? `;transform:scale(${p.zoom});transform-origin:${p.from}` : ''}" decoding="async" loading="lazy" draggable="false">`;
}
export function creditFor(place) { const p = photoFor(place); return p ? `<a href="${esc(p.page)}" target="_blank" rel="noopener">Photo: ${esc(p.by)}${p.license ? `, ${esc(p.license)}` : ''}</a>` : ''; }
export function creditList(trip) {
  const rows = trip.places.map((p) => [p.name, photoFor(p)]).filter(([, p]) => p);
  return rows.length ? `<ul class="credits">${rows.map(([n, p]) => `<li>${esc(n)}: <a href="${esc(p.page)}" target="_blank" rel="noopener">${esc(p.by)}${p.license ? `, ${esc(p.license)}` : ''}</a></li>`).join('')}</ul>` : '<p>No photographs in this trip.</p>';
}

// ---------- the settings most people never open ----------
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function moreFields(p, trip, dayName) {
  return `<div class="more-grid">
    <label>Opens<input type="time" name="open" value="${toInput(p.open)}"></label>
    <label>Closes<input type="time" name="close" value="${toInput(p.close)}"></label>
  </div>
  <fieldset class="weekdays"><legend>Closed on</legend>${DAYS.map((d, i) => `<label><input type="checkbox" name="closed" value="${i}" ${p.closedDays.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</fieldset>
  <label>Day<select name="day"><option value="">Let the planner choose</option>${Array.from({ length: trip.days }, (_, d) => `<option value="${d}" ${p.day === d ? 'selected' : ''}>${esc(dayName(d))}</option>`).join('')}</select></label>
  <label>Parking there<select name="parking">${[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([v, t]) => `<option value="${v}" ${p.parking === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label>Saved post or link<input type="url" name="link" value="${esc(p.link)}" placeholder="https://"></label>
  ${safeLink(p.link) ? `<a class="saved" href="${esc(p.link)}" target="_blank" rel="noopener">Open the saved post</a>` : ''}
  <a class="saved" href="${esc(placeUrl(p))}" target="_blank" rel="noopener">Open in Google Maps</a>`;
}
export function readMore(form) {
  const f = new FormData(form);
  return { open: fromInput(f.get('open')), close: fromInput(f.get('close')), closedDays: f.getAll('closed').map(Number), day: f.get('day') === '' ? null : Number(f.get('day')), parking: f.get('parking'), link: (f.get('link') || '').trim() };
}

// ---------- search: only when asked, one request at a time ----------
/** form: contains an input[type=search]; list: where results go; row(result) -> inner HTML of a button. */
export function searchBox(form, list, { near = () => null, row, onPick, onResults = () => {} }) {
  let ask = 0, found = [];
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('input', form).value.trim();
    if (q.length < 2) return;
    const mine = ++ask;
    list.innerHTML = '<p class="hint" role="status">Looking…</p>';
    try {
      found = await findPlaces(q, near());
      if (mine !== ask) return;
      list.innerHTML = found.length ? found.map((x, i) => `<button type="button" class="hit" data-hit="${i}">${row(x)}</button>`).join('') : `<p class="hint" role="status">Nothing found for “${esc(q)}”. Try adding the city.</p>`;
      onResults(found);
    } catch { if (mine === ask) list.innerHTML = '<p class="hint" role="status">Search did not answer. Wait a moment and try again.</p>'; }
  });
  list.addEventListener('click', (e) => { const b = e.target.closest('[data-hit]'); if (b) onPick(found[b.dataset.hit]); });
}

/** Changes an element's text by counting its clock from the old minute to the new one. */
export function rollTime(el, from, to, fmt = time) {
  if (calm() || !window.gsap || r(from) === r(to)) { el.textContent = fmt(to); return; }
  const o = { v: from };
  gsap.to(o, { v: to, duration: 0.4, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(o.v); }, onComplete: () => { el.textContent = fmt(to); } });
}
export { span, time, esc };
