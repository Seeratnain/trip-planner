import { createStore, dateText, time, clock, ampm, span, esc, soon, localIso, shortAddress, placeProblem, importLines, PRIORITY, photoFor, fromInput, toInput, findPlaces } from '../shared/core.js';
import { $, $$, calm, wide, say, detail, nameOf, carAfter, mapStyle, canMap, bow, centreOf, timeline, img, creditFor, creditList, moreFields, readMore, searchBox, lineInk, into, fanOut, sayAfter, refocus } from '../shared/kit.js';
import { releaseDays } from '../../app/js/planner.js';

const store = createStore('weekend');
const { state } = store;
const app = $('#app'), panel = $('#sheet'), toast = $('#toast');
const CAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 10.2 6.5 5.6A2 2 0 0 1 8.400 4.4h7.2a2 2 0 0 1 1.9 1.2l1.9 4.600c1 .3 1.6 1.2 1.6 2.200v5.2h-2v2h-3v-2H8v2H5v-2H3v-5.200c0-1 .6-1.9 1.6-2.200Zm2.300-.4h10.2l-1.4-3.400H8.300L6.900 9.800Z"/></svg>';
let view = 'days', day = 0, mapDay = null, all = false, ways = null, drawer = false, rects = null, pending = null, oldTimes = null, map = null, slide = '';
const wd = (d, o = { weekday: 'long' }) => dateText(state.trip, d, o);
const range = (a, b) => (ampm(a) === ampm(b) ? `${clock(a)} to ${time(b)}` : `${time(a)} to ${time(b)}`);
const wants = (p) => state.trip.places.find((x) => x.id === p);

// ================= time, drawn to scale =================
function bounds() {
  const vs = Array.from({ length: state.trip.days }, (_, d) => store.dayView(d)).filter((v) => v?.home);
  const a = state.trip.dayStart, b = Math.max(a + 480, ...vs.map((v) => v.home.arrive));
  return [Math.floor(a / 60) * 60, Math.ceil(b / 30) * 30];
}
/** Lays one day out in pixels. Desktop keeps true clock positions; a phone lets the day grow and folds long empty stretches. */
function layout(v, ppm, minBand, strict) {
  const [A] = bounds(), out = [], parts = timeline(v, state.trip); let y = 0;
  const legs = [...v.stops.map((s) => ({ leg: s.legView, stop: s })), { leg: v.home.legView, stop: null }]; let t = Math.min(state.trip.dayStart, v.depart);
  const add = (o, h) => { out.push({ ...o, y, h }); y += h; };
  legs.forEach(({ leg, stop }, i) => {
    if (strict) y = Math.max(y, (t - A) * ppm);
    const gap = leg.depart - t; if (gap > 1) { const real = gap * ppm, h = strict ? (leg.depart - A) * ppm - y : gap > 100 ? 140 : Math.max(24, real); if (h > 3) add({ kind: 'free', until: leg.depart, mins: gap, cut: !strict && gap > 100, after: i }, h); }
    const tb = (leg.arrive - leg.depart) * ppm; add({ kind: 'leg', leg, i }, Math.min(strict ? 1e4 : 112, Math.max(minBand, tb))); t = leg.arrive;
    if (stop) { if (stop.begin - stop.arrive > 3) add({ kind: 'wait', mins: stop.begin - stop.arrive, until: stop.begin }, Math.max(strict ? 0 : 24, (stop.begin - stop.arrive) * ppm)); const h = strict ? Math.max(34, (stop.end - A) * ppm - y) : Math.max(58, (stop.end - stop.begin) * ppm); add({ kind: 'visit', stop }, h); t = stop.end; }
  });
  // The car: one bar for every stretch it stands still, read off the same layout.
  const at = (m) => { for (const o of out) { const [a, b] = o.kind === 'leg' ? [o.leg.depart, o.leg.arrive] : o.kind === 'visit' ? [o.stop.begin, o.stop.end] : [o.until - o.mins, o.until]; if (m >= a - 0.01 && m <= b + 0.01) return o.y + ((m - a) / Math.max(b - a, 0.01)) * o.h; } return y; };
  const lanes = []; if (state.trip.hasCar) parts.forEach((p) => { if (!p.car || p.kind === 'park') return; const l = lanes[lanes.length - 1]; if (l && l.label === p.carLabel && Math.abs(l.b - p.a) < 1) l.b = p.b; else lanes.push({ label: p.carLabel, a: p.a, b: p.b }); });
  return { items: out, height: y, lanes: lanes.map((l) => ({ ...l, y: at(l.a), h: at(l.b) - at(l.a) })).filter((l) => l.h > 6) };
}
const scale = () => { const [a, b] = bounds(); if (all) return Math.min(0.8, (innerHeight - 220) / (b - a)); if (!wide()) return 1.8; return Math.max(0.86, (innerHeight - 76 - 40 - 28 * 2 - 12 - 24) / (b - a)); };

function block(p, h, stop, extra = '') {
  const pic = photoFor(p), booked = p.fixedTime != null, tall = h >= (wide() ? 118 : 178), size = tall && pic ? 'tall' : h < 50 ? 'tiny' : h < 92 ? 'short' : '';
  const t = stop ? (booked ? time(p.fixedTime) : size === 'tiny' ? clock(stop.begin) : range(stop.begin, stop.end)) : '';
  const words = booked && size !== 'tiny' ? `<span class="t" data-t="${p.id}">${t}</span><b>${esc(p.name)}</b><span class="l">Booked, ends ${time(stop?.end ?? p.fixedTime + p.duration)}</span>` : `<b>${esc(p.name)}</b>${t ? `<span class="t" data-t="${p.id}">${t}</span>` : ''}${size === '' || !stop ? `<span class="l">${span(p.duration)}</span>` : ''}`;
  return `<button class="item visit ${size ? `visit--${size}` : ''} ${booked ? 'visit--booked' : ''} ${pic ? '' : 'bare'}" data-place="${esc(p.id)}" style="height:${h}px;${extra}" aria-label="${esc(`${p.name}, ${t || span(p.duration)}`)}">${pic ? `<span class="pic">${img(p, tall ? 400 : 160)}</span>` : ''}<span class="words"><span class="row">${words}</span></span>${stop ? '<span class="grip" data-grip></span>' : ''}</button>`;
}
const rideVars = (o) => { const share = `--share:${Math.round(((o.driveMinutes + o.parkMinutes) / Math.max(o.minutes, 1)) * 100)}%;`; const l = o.steps.find((s) => s.lines?.length)?.lines[0]; return share + (l ? `--ride:${l.color};--ride-ink:${lineInk(l.id)};` : ''); };
function bandText(o, home) {
  const d = Math.round(o.driveMinutes), p = Math.round(o.parkMinutes), w = Math.round(o.steps.find((s) => s.kind === 'walk')?.minutes || 0), t = Math.round(o.minutes), ride = o.steps.find((s) => s.kind === 'transit');
  return o.mode === 'walk' ? `Walk ${t} min` : o.mode === 'drive' ? `Drive ${d}, park ${p}` : o.mode === 'fetch' ? `${ride ? `${ride.lines.length ? ride.lines.map((l) => l.id).join(' and ') : 'Ride'} ${Math.round(ride.minutes)} to the car, ` : w ? `Walk ${w} to the car, ` : ''}${ride || w ? 'drive' : 'Drive'} ${d}, park ${p}` : o.mode === 'parkride' ? `Drive ${d}, park, ride ${t - d - p}` : `${nameOf(o)}, ${t} min`;
}
function column(d) {
  const v = store.dayView(d), t = state.trip, strict = wide() && !all, off = !all && d !== (mapDay ?? day) ? 'data-off' : '', ppm = scale();
  const head = `<h2><span>${esc(wd(d))}<span class="d">, ${esc(dateText(t, d, { month: 'short', day: 'numeric' }))}</span></span>${wide() && v?.stops.length ? `<button class="link" data-map="${d}">${mapDay === d ? 'Close map' : 'Map'}</button>` : ''}</h2>`;
  const hotel = (m, label) => `<button class="hotel" data-panel="trip"><span>${esc(t.hotel.name)}</span><time>${m == null ? '' : `${label} ${time(m)}`}</time></button>`;
  const [A, B] = bounds();
  if (!v || !v.stops.length) { const h = strict ? (B - A) * ppm : all ? 200 : 300; return `<section class="day ${v ? '' : 'day--working'}" data-day="${d}" ${off}>${head}<p class="note">${v ? 'Nothing planned yet.' : 'Arranging your days'}</p>${hotel()}<div class="run" style="height:${h}px">${v ? `<div class="item gap" style="height:${h}px"><b>Free all day</b><button class="link" data-add="${d}">Add a place</button></div>` : `<div class="item gap" style="height:${h}px" role="status">${state.trip.places.length ? 'Arranging your days' : '<b>Add your first place</b><button class="link" data-add="0">Add a place</button>'}</div>`}</div>${hotel()}</section>`; }
  const L = layout(v, ppm, all ? 4 : wide() ? 22 : 28, strict || all);
  const items = L.items.map((o) => {
    const pos = `transform:translateY(${o.y}px);`;
    if (o.kind === 'visit') return block(o.stop.place, o.h - 2, o.stop, pos);
    if (o.kind === 'leg') return `<button class="item band band--${o.leg.chosen.mode} ${o.h > 42 ? 'band--tall' : ''}" data-ways="${d}:${o.i}" style="height:${o.h - 2}px;${pos}${rideVars(o.leg.chosen)}" aria-label="${esc(`${bandText(o.leg.chosen)}. See other ways`)}"><span>${bandText(o.leg.chosen)}</span>${all ? '' : `<u>${o.leg.options.length > 1 ? 'Change' : 'Details'}</u>`}</button>`;
    if (o.kind === 'wait' && o.mins < 60) return `<div class="item gap gap--thin" style="height:${o.h - 2}px;${pos}"><span>${o.h > 18 ? `Wait until ${time(o.until)}` : ''}</span></div>`;
    return `<div class="item gap ${o.cut ? 'gap--cut' : ''} ${o.h < 70 ? 'gap--thin' : ''}" style="height:${o.h - 2}px;${pos}">${o.h >= 70 ? `<b>Free until ${time(o.until)}</b><button class="link" data-add="${d}">Add a place</button>` : o.h >= 18 ? `<span>Free until ${time(o.until)}</span>` : ''}</div>`;
  }).join('');
  const lanes = L.lanes.map((l) => `<div class="lane" style="height:${l.h}px;transform:translateY(${l.y}px)" role="img" aria-label="Car parked at ${esc(l.label)}, ${range(l.a, l.b)}">${l.h > 44 ? `<span>${l.h > 26 + l.label.length * 8 ? `Car at ${esc(l.label.replace(/^.+ at /, ''))}` : l.h > 40 ? 'Car' : ''}</span>` : ''}</div>`).join('');
  return `<section class="day ${state.planning ? 'day--working' : ''}" data-day="${d}" ${off}>${head}<p class="note">Out ${range(v.depart, v.home.arrive)}.${v.held ? ' Arranged by you.' : ''}</p>${hotel(v.depart, 'Leave')}<div class="run" style="height:${L.height}px">${items}${lanes}${ways?.day === d ? '<div class="ways"></div>' : ''}</div>${hotel(v.home.arrive, 'Back')}</section>`;
}

// ================= drawing the sheet =================
function render() {
  map?.remove(); map = null;
  if (!state.trip) { make(); return; }
  if (day >= state.trip.days) day = 0; if (mapDay != null && mapDay >= state.trip.days) mapDay = null;
  const t = state.trip, w = wide(); if (w) all = false; if (w && view === 'places') { drawer = true; view = 'days'; } if (!w && drawer) { drawer = false; view = 'places'; }
  document.body.className = [mapDay != null ? 'mapping' : '', all ? 'all' : '', drawer && w ? 'drawered' : '', t.hasCar ? '' : 'nocar'].join(' ');
  const names = `<nav class="names" aria-label="Days">${Array.from({ length: t.days }, (_, d) => `<button data-to="${d}" ${d === day && !all ? 'aria-current="date"' : ''} aria-label="${esc(dateText(t, d))}">${esc(wd(d, { weekday: 'short' }))}</button>`).join('')}</nav>`;
  const tools = w ? `<div class="tools"><button class="link" data-do="drawer" ${drawer ? 'aria-current="true"' : ''}>${drawer ? 'Close places' : 'Places'}</button><button class="link" data-panel="trip">Trip</button></div>` : view === 'days' ? `<div class="tools">${mapDay == null && state.plan ? `<button class="link" data-do="all">${all ? 'One day' : 'All days'}</button>` : ''}${!all && store.dayView(day)?.stops.length ? `<button class="link" data-map="${day}">${mapDay != null ? 'Close map' : 'Map'}</button>` : ''}</div>` : '';
  const foot = `<nav class="foot" aria-label="Main">${[['days', 'Days'], ['places', 'Places'], ['trip', 'Trip']].map(([k, n]) => `<button data-view="${k}" ${k === view ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</nav>`;
  const mast = `<header class="mast"><h1>${esc(t.name)}</h1>${view === 'days' ? names : `<span class="sub">${esc(t.name)}</span>`}${tools}</header>`;
  let body;
  if (view === 'places') body = places(); else if (view === 'trip') body = `<div class="places" style="padding-top:calc(var(--head) + 16px)"><h2 class="title">Your trip</h2>${tripFacts()}</div>`;
  else if (state.error) body = '<div class="sheet"><div class="after"><h2 class="title">The plan could not be made</h2><p>Your places are safe.</p><div><button class="btn" data-do="retry">Try again</button></div></div></div>';
  else {
    const [A, B] = bounds(), ppm = scale(), hrs = w ? `<div class="hours" aria-hidden="true">${Array.from({ length: Math.floor((B - A) / 60) + 1 }, (_, i) => `<span style="top:${40 + 28 + 6 + i * 60 * ppm}px">${((A / 60 + i - 1) % 12) + 1} ${A + i * 60 < 720 ? 'am' : 'pm'}</span>`).join('')}</div>` : '', left = store.unplaced(), held = mapDay ?? day;
    body = `${drawer && w ? `<aside class="drawer">${places()}</aside>` : ''}<div class="sheet"><div class="cols">${hrs}${Array.from({ length: t.days }, (_, d) => column(d)).join('')}</div><div class="after">${left.length ? `<h2 class="sub">Did not fit</h2><div class="strip">${left.map((u) => `<div>${block(u.place, 84)}<p style="max-width:326px;padding-top:6px">${esc(u.reason)}</p></div>`).join('')}</div>` : ''}<div class="acts">${w ? Array.from({ length: t.days }, (_, d) => (t.hold?.[d] ? `<button class="link" data-release="${d}">Arrange ${esc(wd(d))} for me</button>` : '')).join('') : t.hold?.[held] ? `<button class="link" data-release="${held}">Arrange ${esc(wd(held))} for me</button>` : ''}</div><p class="quiet">Travel times are estimates, not live traffic.${t.example ? ' Opening hours in this example are samples.' : ''}</p></div></div>${mapDay != null ? '<div class="mapbox"><div class="map" role="region" aria-label="Map of the day"></div><div class="where" aria-live="polite"></div></div>' : ''}`;
  }
  app.innerHTML = mast + body + foot;
  if (ways) openWays(); if (mapDay != null) drawMap(); if (view === 'days') wireGrips();
}
const boxes = () => Object.fromEntries($$('[data-place]', app).filter((x) => x.offsetParent).map((x) => [x.dataset.place, x.getBoundingClientRect()]));
/** Blocks travel from where they were to where they now belong. */
function settle(from, gap = 0, dur = 0.45) {
  if (!from || calm() || !window.gsap) return;
  $$('[data-place]', app).filter((x) => x.offsetParent).forEach((el, i) => { const a = from[el.dataset.place]; if (!a) return; const b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if (Math.abs(dx) + Math.abs(dy) < 2) return; const y = new DOMMatrix(getComputedStyle(el).transform).m42; el.style.zIndex = 3; gsap.fromTo(el, { x: dx, y: y + dy }, { x: 0, y, duration: dur, delay: i * gap, ease: 'power2.inOut', onComplete: () => { el.style.zIndex = ''; } }); });
}
function markTimes() { const o = oldTimes; oldTimes = null; if (!o) return; $$('[data-t]', app).forEach((x) => { if (o[x.dataset.t] && o[x.dataset.t] !== x.textContent) { x.classList.add('fresh'); setTimeout(() => x.classList.remove('fresh'), 3000); } }); }
const keep = () => { rects = boxes(); oldTimes = Object.fromEntries($$('[data-t]', app).map((x) => [x.dataset.t, x.textContent])); };

// ================= ways, opened in place =================
function openWays() {
  const v = store.dayView(ways.day), box = $('.ways', app); if (!v?.home || !box) { ways = null; return; }
  const i = ways.i, l = i < v.stops.length ? v.stops[i].legView : v.home.legView, was = i ? v.stops[i - 1].legView.carAt?.label : 'the hotel'; ways.pick ||= l.chosen.mode;
  const max = Math.max(...l.options.map((o) => o.minutes)), room = box.clientWidth - 28, px = Math.min(wide() ? 6 : 5, room / max), fixed = v.stops[i]?.place.fixedTime, same = ways.pick === l.chosen.mode, po = l.options.find((o) => o.mode === ways.pick);
  const seg = (s) => { const w = s.minutes * px, n = Math.round(s.minutes), c = s.lines?.[0]; return `<i class="${s.kind}" style="width:${w}px;${c ? `--ride:${c.color};--ride-ink:${lineInk(c.id)}` : ''}">${w > 26 ? (['park', 'walk'].includes(s.kind) ? `<b>${n}</b>` : w > 74 ? `${{ drive: 'Drive', transit: c ? `${c.id} Line` : 'Ride' }[s.kind]} ${n}` : n) : ''}</i>`; };
  box.innerHTML = `<div class="topline"><h3 class="sub">To ${esc(l.to.id === 'home' ? 'the hotel' : into(l.to.name))}</h3><button class="link" data-do="shutways">Close</button></div>${l.options.map((o) => `<button class="way" data-way="${o.mode}" aria-pressed="${o.mode === ways.pick}"><span class="bar" aria-hidden="true">${o.steps.map(seg).join('')}</span><strong>${Math.round(o.minutes)} min</strong> ${say(o, l.to.id === 'home').replace(/,? (about )?\d+ min$/, '')}<p>${fixed != null ? `Leave at ${time(fixed - o.minutes)}. ` : ''}${state.trip.hasCar ? `Car ${o.mode === 'drive' || o.mode === 'fetch' ? 'comes with you' : `stays at ${esc(carAfter(o, l, state.trip, was))}`}.` : ''}${o.lot ? ` Parking ${esc(o.lot.price.replace(/^Free/, 'free'))}.` : ''} <span data-after="${o.mode}"></span></p></button>`).join('')}
  <div class="acts"><button class="btn" data-do="takeway" ${same ? 'disabled' : ''}>${same ? 'In your plan now' : { walk: 'Walk', drive: 'Drive', fetch: 'Go back for the car', parkride: 'Park and ride', transit: nameOf(po) === 'Transit' ? 'Take transit' : `Take the ${nameOf(po)}` }[po.mode]}</button>${v.held ? `<button class="link" data-release="${ways.day}">Let the planner choose</button>` : ''}</div><div class="links">${l.chosen.steps.filter((s) => s.url).map((s, n, a) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${a.length > 1 ? `Google Maps: ${{ drive: 'drive', walk: 'walk', transit: 'ride' }[s.kind]}` : 'Open in Google Maps'}</a>`).join('')}</div>`;
  sayAfter(box, store, ways.day, l);
  const band = $(`[data-ways="${ways.day}:${i}"]`, app), y = new DOMMatrix(getComputedStyle(band).transform).m42, run = box.parentElement; ways.key = l.key;
  box.style.top = '0'; box.style.transform = `translateY(${Math.max(-40, Math.min(y, wide() ? run.clientHeight - box.offsetHeight + 28 : y))}px)`;
}

// ================= the map beside the day =================
function drawMap() {
  const v = store.dayView(mapDay), t = state.trip, el = $('.map', app); if (!v?.stops.length) return;
  if (!canMap()) { el.innerHTML = '<p class="mapfail">The map did not load. Your plan still works.</p>'; return; }
  const hot = [t.hotel.lng, t.hotel.lat], pts = [hot, ...v.stops.map((s) => [s.place.lng, s.place.lat])], mid = centreOf(pts); let sel = -1; const pins = [];
  const where = (i) => { const s = v.stops[i]; $('.where', app).innerHTML = s ? `<b class="sub">${esc(s.place.name)}</b><p>${range(s.begin, s.end)}. ${say(s.legView.chosen)}.</p>` : `<b class="sub">${esc(wd(mapDay))}</b><p>${v.stops.length} ${v.stops.length === 1 ? 'stop' : 'stops'}, ${span(v.driveMinutes)} of driving.</p>`; };
  where(-1);
  const go = (i, m) => { if (i === sel) return; sel = i; $$('.visit[data-on]', app).forEach((x) => x.removeAttribute('data-on')); pins.forEach((p, n) => p.toggleAttribute('data-on', n === i)); where(i); if (i < 0) return; $(`.day:not([data-off]) [data-place="${v.stops[i].place.id}"]`, app)?.setAttribute('data-on', ''); m?.easeTo({ center: pts[i + 1], zoom: Math.max(m.getZoom(), 12.5), duration: calm() ? 0 : 450 }); };
  drawMap.go = (i) => go(i, map);
  mapStyle({ land: '#FBE9E6', water: '#A9CBE8', park: '#F5E0DA', road: '#EBC4BE', label: '#6E2F3B', streets: true }).then((style) => {
    if (!el.isConnected) return; const m = new maplibregl.Map({ container: el, style, center: hot, zoom: 10, attributionControl: { compact: true }, dragRotate: false }); map = m;
    const b = pts.reduce((x, p) => x.extend(p), new maplibregl.LngLatBounds()); m.fitBounds(b, { padding: wide() ? { top: 90, left: 90, right: 90, bottom: 170 } : { top: 60, left: 44, right: 44, bottom: 130 }, maxZoom: 15, animate: false });
    m.once('style.load', () => {
      $('.maplibregl-ctrl-attrib', el)?.classList.remove('maplibregl-compact-show');
      m.once('idle', () => $('.maplibregl-ctrl-attrib', el)?.classList.remove('maplibregl-compact-show'));
      const parts = timeline(v, t).filter((p) => p.step?.kind && p.step.kind !== 'park' && (p.from[0] !== p.to[0] || p.from[1] !== p.to[1]));
      m.addSource('w', { type: 'geojson', data: { type: 'FeatureCollection', features: parts.map((p) => ({ type: 'Feature', properties: { k: p.kind, c: p.step.lines?.[0]?.color || (p.kind === 'transit' ? '#6E2F3B' : '#3A0D18') }, geometry: { type: 'LineString', coordinates: bow(p.from, p.to, mid, 0.12) } })) } });
      m.addLayer({ id: 'e', type: 'line', source: 'w', filter: ['==', ['get', 'k'], 'transit'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#3A0D18', 'line-width': 9 } });
      m.addLayer({ id: 's', type: 'line', source: 'w', filter: ['!=', ['get', 'k'], 'walk'], layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 5 } });
      m.addLayer({ id: 'd', type: 'line', source: 'w', filter: ['==', ['get', 'k'], 'walk'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#3A0D18', 'line-width': 6, 'line-dasharray': [0, 1.9] } });
    });
    const mark = (cls, p, html, label, click, off) => { const x = document.createElement(click ? 'button' : 'div'); x.className = `pin ${cls}`; x.innerHTML = html; x.setAttribute('aria-label', label); if (click) x.onclick = click; const k = new maplibregl.Marker({ element: x }).setLngLat(p).addTo(m); all_.push({ m: k, s: cls ? 34 : 52, fixed: cls === 'pin--hotel' }); return x; }, all_ = [];
    mark('pin--hotel', hot, 'H', `Hotel: ${t.hotel.name}`);
    v.stops.forEach((s, i) => pins.push(mark('', pts[i + 1], `${img(s.place, 120) || '<i></i>'}<b>${i + 1}</b>`, `${i + 1}, ${s.place.name}`, () => { go(i, m); $(`.day:not([data-off]) [data-place="${s.place.id}"]`, app)?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); })));
    v.stops.forEach((s) => { if (s.legView.chosen.lot) mark('pin--car', [s.legView.chosen.lot.lng, s.legView.chosen.lot.lat], CAR, `Car parked at ${s.legView.chosen.lot.name}`); });
    const fan = () => fanOut(m, all_); m.on('move', fan); fan();
  }).catch(() => { el.innerHTML = '<p class="mapfail">The map did not load. Your plan still works.</p>'; });
}

// ================= moving things by hand =================
let carry = null, hush = 0;
function lift(el, x, y) {
  const p = wants(el.dataset.place), b = el.getBoundingClientRect(); if (!p) return;
  if (p.fixedTime != null && el.closest('.run')) { say2(`Booked for ${time(p.fixedTime)}. Change the time to move it.`); carry = null; return; }
  const g = el.cloneNode(true); g.classList.add('carried'); g.removeAttribute('data-place'); g.style.width = `${b.width}px`; g.style.height = `${b.height}px`; g.style.transform = `translate(${b.left}px, ${b.top}px)`; document.body.append(g);
  el.classList.add('ghost'); document.body.classList.add('carrying'); ways = null; $('.ways', app)?.remove(); carry = { ...carry, on: true, el, g, p, dx: x - b.left, dy: y - b.top }; navigator.vibrate?.(8);
}
function over(x, y) {
  const c = carry; c.g.style.transform = `translate(${x - c.dx}px, ${y - c.dy}px)`; $$('.slot', app).forEach((s) => s.remove()); $$('.over', app).forEach((s) => s.classList.remove('over')); c.to = null;
  const hit = document.elementFromPoint(x, y), tab = hit?.closest('[data-to]'), grp = hit?.closest('[data-group]'), run = hit?.closest('.day')?.querySelector('.run'); let shift = null;
  if (tab) { tab.classList.add('over'); c.to = { day: Number(tab.dataset.to), index: 99 }; } else if (grp) { grp.classList.add('over'); c.to = { group: grp.dataset.group }; } else if (run) {
    const d = Number(run.closest('.day').dataset.day), top = run.getBoundingClientRect().top, v = store.dayView(d), els = v ? v.stops.filter((s) => s.place.id !== c.p.id).map((s) => $(`[data-place="${s.place.id}"]`, run)).filter(Boolean) : [];
    const ys = els.map((e) => new DOMMatrix(getComputedStyle(e).transform).m42 - (Number(e.dataset.push) || 0)), mid = y - top - c.dy + c.g.offsetHeight / 2; let i = ys.findIndex((yy, n) => mid < yy + els[n].offsetHeight / 2); if (i < 0) i = els.length; c.to = { day: d, index: i };
    const s = document.createElement('div'); s.className = 'slot'; const line = i < els.length ? ys[i] - 4 : els.length ? ys[i - 1] + els[i - 1].offsetHeight + 2 : 0; s.style.transform = `translateY(${line}px)`; run.append(s); shift = { run, line };
  }
  if (!calm() && window.gsap) $$('.run', app).forEach((r) => $$('.item', r).forEach((e) => { const base = new DOMMatrix(getComputedStyle(e).transform).m42 - (Number(e.dataset.push) || 0), want = shift?.run === r && base >= shift.line - 1 ? 22 : 0; if ((Number(e.dataset.want) || 0) === want) return; e.dataset.want = want; const o = { v: Number(e.dataset.push) || 0 }; gsap.to(o, { v: want, duration: 0.2, ease: 'power2.out', onUpdate: () => { e.dataset.push = o.v; e.style.transform = `translateY(${base + o.v}px)`; } }); }));
  const edge = 90; if (y < edge + 40 && !tab) scrollBy(0, -9); else if (y > innerHeight - edge) scrollBy(0, 9);
}
function drop() {
  const c = carry; carry = null; hush = Date.now(); document.body.classList.remove('carrying'); const at = c.g.getBoundingClientRect(); c.g.remove(); c.el.classList.remove('ghost');
  if (c.to?.group) { if (c.p.priority !== c.to.group) { keep(); rects[c.p.id] = at; store.updatePlace(c.p.id, { priority: c.to.group }); } return; }
  if (!c.to) { render(); settle({ [c.p.id]: at }, 0, 0.3); return; }
  move(c.p.id, c.to.day, c.to.index, at);
}
/** Fixes every day in its present order with the one place moved, so nothing the traveller did not touch is reshuffled. */
function move(id, to, index, from) {
  if (!state.plan) return; const t = state.trip, was = store.whereIs(id), order = state.plan.days.map((d) => d.stops.map((s) => s.place.id)); if (was && was.day === to && (index === was.index || (index === 99 && was.index === order[to].length - 1))) { render(); if (from) settle({ [id]: from }, 0, 0.3); return; }
  order.forEach((o) => { const i = o.indexOf(id); if (i >= 0) o.splice(i, 1); }); order[to].splice(Math.min(index, order[to].length), 0, id);
  const next = releaseDays(t, [...new Set([to, ...(was ? [was.day] : [])])]); keep(); if (from) rects[id] = from;
  pending = { times: Object.fromEntries(state.plan.days.flatMap((d) => d.stops.map((s) => [s.place.id, s.begin]))), before: t, id, to, missing: store.unplaced().map((u) => u.place.id) };
  store.updateTrip({ ...next, places: t.places.map((p) => (p.id === id ? { ...p, day: to } : p)), hold: Object.fromEntries(order.map((o, d) => [d, o]).filter(([, o]) => o.length)) });
}
/** If the planner cannot honour a move, everything goes back and the reason is said. */
function judge() {
  const p = pending; if (!p) return false; pending = null; const at = store.whereIs(p.id), lost = store.unplaced().find((u) => !p.missing.includes(u.place.id));
  if (!state.notice && at?.day === p.to && !lost) {
    const was = p.times, moved = Object.keys(was).filter((id) => id !== p.id && store.whereIs(id) && Math.abs(store.whereIs(id).begin - was[id]) > 0.5).length, b = p.before;
    p.said = [`${p.before.places.find((x) => x.id === p.id).name} is now ${wd(p.to)}, ${time(at.begin)}.${moved ? ` ${moved} other ${moved === 1 ? 'stop' : 'stops'} changed time.` : ''}`, 'Undo', () => { keep(); store.updateTrip({ hold: b.hold, legModes: b.legModes, places: b.places }); }];
    setTimeout(() => say2(...p.said), 0); return false;
  }
  const pl = p.before.places.find((x) => x.id === p.id), dow = new Date(`${p.before.startDate}T12:00:00`); dow.setDate(dow.getDate() + p.to);
  const why = pl.closedDays.includes(dow.getDay()) ? `${pl.name} is closed on ${wd(p.to)}s.` : `That does not fit on ${wd(p.to)}: ${lost && lost.place.id !== p.id ? `${lost.place.name} would drop out` : 'the times or opening hours clash'}.`;
  state.notice = ''; const { hold, legModes, places } = p.before; store.updateTrip({ hold, legModes, places }); say2(why); return true;
}
app.addEventListener('pointerdown', (e) => {
  if (e.button || all || e.target.closest('[data-grip]')) return; const el = e.target.closest('.visit[data-place]'); if (!el || (mapDay != null && !wide())) return;
  carry = { x: e.clientX, y: e.clientY, el, touch: e.pointerType !== 'mouse' }; if (carry.touch) carry.timer = setTimeout(() => { if (carry && !carry.on) lift(el, carry.x, carry.y); }, 300);
});
addEventListener('pointermove', (e) => { if (!carry) return; if (!carry.on) { const d = Math.hypot(e.clientX - carry.x, e.clientY - carry.y); if (carry.touch) { if (d > 9) { clearTimeout(carry.timer); carry = null; } return; } if (d < 5) return; lift(carry.el, e.clientX, e.clientY); if (!carry) return; } over(e.clientX, e.clientY); });
addEventListener('pointerup', () => { if (!carry) return; clearTimeout(carry.timer); if (carry.on) drop(); else carry = null; });
addEventListener('pointercancel', () => { if (!carry) return; clearTimeout(carry.timer); if (carry.on) { carry.to = null; drop(); } else carry = null; });
addEventListener('touchmove', (e) => { if (carry?.on) e.preventDefault(); }, { passive: false });
app.addEventListener('contextmenu', (e) => { if (e.target.closest('.visit') && matchMedia('(pointer: coarse)').matches) e.preventDefault(); });
function wireGrips() {
  $$('[data-grip]', app).forEach((g) => { g.onpointerdown = (e) => { e.stopPropagation(); e.preventDefault(); const el = g.parentElement, p = wants(el.dataset.place), y0 = e.clientY, ppm = scale(); let mins = p.duration; g.setPointerCapture(e.pointerId); const l = $('.t', el); const old = l?.textContent; el.style.zIndex = 5;
    g.onpointermove = (m) => { mins = Math.min(720, Math.max(15, p.duration + Math.round((m.clientY - y0) / ppm / 15) * 15)); el.style.height = `${Math.max(34, mins * ppm - 2)}px`; if (l) l.textContent = `Stay ${span(mins)}`; };
    g.onpointerup = () => { hush = Date.now(); g.onpointermove = null; if (mins !== p.duration) { keep(); store.updatePlace(p.id, { duration: mins }); } else { if (l) l.textContent = old; el.style.zIndex = ''; } }; }; });
}

// ================= saved places =================
function places() {
  const t = state.trip, g = (k) => t.places.filter((p) => p.priority === k);
  const card = (p) => { const w = store.whereIs(p.id), h = Math.round(Math.min(260, 100 + p.duration * 0.9)); return block(p, h, null).replace(`<span class="l">${span(p.duration)}</span>`, `<span class="l">${span(p.duration)}${w ? `<br>${esc(wd(w.day))}, ${time(w.begin)}` : state.plan && !state.planning ? '<br>Did not fit' : ''}</span>`).replace('item visit', 'visit').replace('visit--tall', '').replace('visit--tiny', '').replace('visit--short', '').replace('style="height', 'style="min-height'); };
  return `<div class="places" ${wide() ? '' : 'style="padding-top:calc(var(--head) + 8px)"'}><h2 class="${wide() ? 'sub' : 'title'}">${t.places.length ? `${t.places.length} ${t.places.length === 1 ? 'place' : 'places'}` : 'Add your first place'}</h2><div class="adder"><form class="searching" role="search"><input type="search" aria-label="Add a place" placeholder="Add a place" autocomplete="off" enterkeyhint="search"><button class="btn">Find</button></form><div class="hits"></div><button class="link" data-do="paste" style="justify-self:start">Paste a list</button></div>${t.places.length ? Object.entries(PRIORITY).map(([k, n]) => `<section class="group" data-group="${k}"><h3 class="sub">${n}</h3>${g(k).length ? `<div class="pile">${g(k).map(card).join('')}</div>` : '<p class="quiet">None yet. Drag one here.</p>'}</section>`).join('') : ''}</div>`;
}
const hit = (x) => `<b>${esc(x.name)}</b><span class="quiet">${esc(shortAddress(x))}</span>`;
function wirePlaces() { const f = $('.adder form', app); if (f) searchBox(f, $('.adder .hits', app), { near: () => state.trip.hotel, row: hit, onPick: (x) => { keep(); store.addPlace(x); say2(`${x.name} added`); } }); }

// ================= panel =================
let after = null;
function open(title, html, pic = '') { panel.innerHTML = `<div class="panel"><button class="link close" data-close>Close</button>${pic}<h2 class="title" id="sheetTitle" tabindex="-1" style="font-size:34px;line-height:37px">${title}</h2>${html}</div>`; if (!panel.open) panel.showModal(); panel.scrollTop = 0; $('#sheetTitle').focus({ preventScroll: true }); }
const close = () => panel.close(); panel.addEventListener('close', () => { if (panel.open) return; after?.(); after = null; }); panel.addEventListener('click', (e) => { if (e.target === panel || e.target.closest('[data-close]')) close(); const s = e.target.closest('[data-set]'); if (s) setting(s.dataset.set); });
function edit(id) {
  const p = wants(id); if (!p) return; let mins = p.duration; const w = store.whereIs(id), t = state.trip;
  open(esc(p.name), `<form class="stack stack--wide">${w ? `<p>${esc(wd(w.day))}, ${range(w.begin, w.begin + p.duration)}</p>` : ''}<fieldset class="opts"><legend class="sub" style="margin-bottom:8px">How much do you want to go?</legend>${Object.entries(PRIORITY).map(([k, n]) => `<label><input type="radio" name="priority" value="${k}" ${p.priority === k ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>
  <div class="stack" style="gap:8px"><h3 class="sub" id="ln">How long?</h3><div class="stepper" role="group" aria-labelledby="ln"><button type="button" data-m="-15" aria-label="15 minutes less">−</button><output aria-live="polite">${span(mins)}</output><button type="button" data-m="15" aria-label="15 minutes more">+</button></div></div>
  <div class="booked"><label><input type="checkbox" name="booked" ${p.fixedTime != null ? 'checked' : ''}>Booked for a time</label><input type="time" name="fixed" aria-label="Booked time" value="${toInput(p.fixedTime)}" ${p.fixedTime == null ? 'hidden' : ''}></div>
  ${state.plan && p.fixedTime == null ? `<div class="stack" style="gap:8px"><h3 class="sub">Move to</h3><div class="two"><label>Day<select name="mday">${Array.from({ length: t.days }, (_, d) => `<option value="${d}" ${w?.day === d ? 'selected' : ''}>${esc(wd(d))}</option>`).join('')}</select></label><label>Position<select name="mpos"></select></label></div><div><button type="button" class="link" data-mv>Move it there</button></div></div>` : ''}
  <button type="button" class="link" data-more aria-expanded="false" style="justify-self:start">Hours, closed days and parking</button><div class="more" hidden><label>Name<input type="text" name="name" value="${esc(p.name)}"></label>${moreFields(p, t, (d) => dateText(t, d))}</div><p class="err" role="alert" hidden></p><div class="acts"><button class="btn">Save</button><button type="button" class="link" data-rm>Remove from trip</button></div><p class="quiet">${creditFor(p)}</p></form>`, photoFor(p) ? `<figure class="shot">${img(p, 420)}</figure>` : '');
  const f = $('form', panel), pos = () => { if (!f.mday) return; const d = Number(f.mday.value), n = (store.dayView(d)?.stops || []).filter((s) => s.place.id !== id); f.mpos.innerHTML = `<option value="0">First</option>${n.map((s, i) => `<option value="${i + 1}" ${w?.day === d && w.index === i + 1 ? 'selected' : ''}>After ${esc(s.place.name)}</option>`).join('')}`; }; pos(); if (f.mday) f.mday.onchange = pos;
  f.booked.onchange = () => { f.fixed.hidden = !f.booked.checked; if (f.booked.checked) f.fixed.focus(); };
  f.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) { mins = Math.min(720, Math.max(15, mins + Number(b.dataset.m))); $('output', f).textContent = span(mins); } if (b.dataset.more != null) { const m = $('.more', f); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); } if (b.dataset.mv != null) { close(); day = Number(f.mday.value); move(id, day, Number(f.mpos.value)); } if (b.dataset.rm != null) { close(); keep(); const undo = store.removePlace(id); say2(`${p.name} removed`, 'Undo', undo); } };
  f.onsubmit = (e) => { e.preventDefault(); const next = { ...p, name: f.elements.name.value.trim(), priority: f.priority.value, duration: mins, fixedTime: f.booked.checked ? fromInput(f.fixed.value) : null, ...readMore(f) }, bad = placeProblem(next) || (f.booked.checked && next.fixedTime == null ? 'Add the booked time.' : ''), er = $('.err', f); er.hidden = !bad; er.textContent = bad; if (bad) { er.scrollIntoView({ block: 'center' }); return; } close(); keep(); store.updatePlace(id, next); };
}
function tripFacts() { const t = state.trip; return `<div class="facts"><button data-set="hotel"><span class="quiet">Staying at</span><b>${esc(t.hotel.name)}</b></button><button data-set="dates"><span class="quiet">Dates</span><b>${t.days} ${t.days === 1 ? 'day' : 'days'} from ${esc(dateText(t, 0, { month: 'long', day: 'numeric' }))}</b></button><button data-set="hours"><span class="quiet">Out</span><b>${time(t.dayStart)} to ${time(t.dayEnd)}</b></button><button data-set="car"><span class="quiet">Car</span><b>${t.hasCar ? (t.style === 'less' ? 'Yes, driving less' : 'Yes, fastest way') : 'No car'}</b></button></div><div class="acts">${t.hasCar ? '<button class="link" data-set="lots">Your own car parks</button>' : ''}<button class="link" data-set="credits">Photo credits</button><button class="link" data-set="remove">Delete this trip</button></div>`; }
function setting(k) {
  const t = state.trip, form = (id) => $('form', panel);
  if (k === 'hotel') { open('Where are you staying?', '<div><form class="searching" role="search"><input type="search" aria-label="Hotel or address" placeholder="Hotel or address" autocomplete="off"><button class="btn">Find</button></form><div class="hits"></div></div>'); searchBox(form(), $('.hits', panel), { row: hit, onPick: (x) => { close(); keep(); store.updateTrip({ hotel: x }); } }); }
  if (k === 'dates') { open('Dates', `<form class="stack"><div class="two"><label>First day<input type="date" name="s" required value="${t.startDate}"></label><label>Days<select name="n">${Array.from({ length: 10 }, (_, i) => `<option ${i + 1 === t.days ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label></div><div><button class="btn">Save</button></div></form>`); form().onsubmit = (e) => { e.preventDefault(); const f = e.target; close(); keep(); store.updateTrip({ startDate: f.s.value, days: Number(f.n.value) }); }; }
  if (k === 'hours') { open('When are you out?', `<form class="stack"><div class="two"><label>Start the day<input type="time" name="a" required value="${toInput(t.dayStart)}"></label><label>Be back by<input type="time" name="b" required value="${toInput(t.dayEnd)}"></label></div><p class="err" role="alert" hidden></p><div><button class="btn">Save</button></div></form>`); form().onsubmit = (e) => { e.preventDefault(); const a = fromInput(e.target.a.value), b = fromInput(e.target.b.value); if (!(b - a >= 120)) { const x = $('.err', panel); x.hidden = false; x.textContent = 'Leave at least two hours between the two.'; return; } close(); keep(); store.updateTrip({ dayStart: a, dayEnd: b }); }; }
  if (k === 'car') { open('Do you have a car?', `<div class="opts">${[['fastest', 'Yes, fastest way'], ['less', 'Yes, but drive less'], ['no', 'No car']].map(([c, n]) => `<label><input type="radio" name="c" value="${c}" ${c === (t.hasCar ? t.style : 'no') ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div><p class="quiet">Driving less means parking once and riding where it makes sense.</p><div><button class="btn" data-ok>Save</button></div>`); $('[data-ok]', panel).onclick = () => { const c = $('input:checked', panel).value; close(); keep(); store.updateTrip(c === 'no' ? { hasCar: false, legModes: {}, hold: {} } : { hasCar: true, style: c, legModes: {}, hold: {} }); }; }
  if (k === 'lots') { open('Your own car parks', `<p>Add one you trust and the planner can use it for park and ride.</p>${(t.lots || []).map((l) => `<div class="acts"><b>${esc(l.name)}</b><button class="link" data-x="${esc(l.id)}">Remove</button></div>`).join('')}<div><form class="searching" role="search"><input type="search" aria-label="Car park" placeholder="Car park or address"><button class="btn">Find</button></form><div class="hits"></div></div>`); searchBox(form(), $('.hits', panel), { near: () => t.hotel, row: hit, onPick: (x) => { store.addLot(x); setting('lots'); } }); $$('[data-x]', panel).forEach((b) => { b.onclick = () => { store.removeLot(b.dataset.x); setting('lots'); }; }); }
  if (k === 'credits') open('Photo credits', creditList(t));
  if (k === 'remove') { open('Delete this trip?', '<p>All its places and days go with it. This cannot be undone.</p><div class="acts"><button class="btn" data-yes>Delete trip</button><button class="link" data-close>Keep it</button></div>'); $('[data-yes]', panel).onclick = () => { close(); view = 'days'; mapDay = null; drawer = false; Object.assign(draft, blank()); store.reset(); }; }
}
function addTo(d) {
  open(`Add to ${esc(wd(d))}`, `<div><form class="searching" role="search"><input type="search" aria-label="Name of a place" placeholder="Name of a place" autocomplete="off" enterkeyhint="search"><button class="btn">Find</button></form><div class="hits"></div></div>${store.unplaced().length ? `<div class="stack" style="gap:4px"><h3 class="sub">Did not fit elsewhere</h3>${store.unplaced().map((u) => `<button class="hit" data-u="${esc(u.place.id)}"><b>${esc(u.place.name)}</b></button>`).join('')}</div>` : ''}`);
  searchBox($('form', panel), $('.hits', panel), { near: () => state.trip.hotel, row: hit, onPick: (x) => { close(); keep(); store.addPlace(x, { day: d }); say2(`${x.name} added to ${wd(d)}`); } }); $$('[data-u]', panel).forEach((b) => { b.onclick = () => { close(); move(b.dataset.u, d, 99); }; }); $('input', panel).focus();
}
function pasteList() {
  open('Paste a list', '<textarea aria-label="Places, one per line" placeholder="One place per line, or full Google Maps links"></textarea><div class="found stack"></div><div><button class="btn" data-ok>Find these places</button></div>'); let stop, good = [];
  $('[data-ok]', panel).onclick = () => { if (good.length) { const l = good; close(); keep(); l.forEach((x) => store.addPlace(x)); say2(`${l.length} ${l.length === 1 ? 'place' : 'places'} added`); return; } const x = $('textarea', panel).value; if (!x.trim()) return; const b = $('[data-ok]', panel); b.disabled = true; stop = importLines(x, state.trip.hotel, (items) => { const box = $('.found', panel); if (!box) return; const ok = items.filter((i) => i.match), wait = items.filter((i) => i.pending).length; box.innerHTML = ok.map((i) => `<p><b class="sub">${esc(i.match.name)}</b><br>${esc(shortAddress(i.match))}</p>`).join('') + items.filter((i) => i.problem).map((i) => `<p class="quiet"><b>${esc(i.text)}</b><br>${esc(i.problem)}</p>`).join(''); b.textContent = wait ? `Looking up ${wait} more` : ok.length ? `Add ${ok.length} ${ok.length === 1 ? 'place' : 'places'}` : 'Try again'; if (!wait) { good = ok.map((i) => i.match); b.disabled = false; } }); }; after = () => stop?.();
}

// ================= making a trip =================
const blank = () => ({ step: 0, setup: false, city: null, cityText: '', text: '', items: [], days: 2, start: soon(), hotel: null, car: false, less: false, busy: false, err: '' });
const draft = blank(); let stopImport = null;
/** The example trip in miniature: the same photographs at the same proportions as the real sheet. */
const mini = () => { const u = wide() ? 0.62 : 0.4, f = (id, m) => `<i style="height:${m * u}px">${img({ id }, 200)}</i>`, g = (m) => `<i class="free" style="height:${m * u}px"></i>`, d = (m) => `<i style="height:${Math.max(3, m * u * 0.4)}px"></i>`; return `<button type="button" class="mini" data-do="example"><span class="three" aria-hidden="true"><span><b>Thu</b>${g(60)}${d(26)}${f('ex8', 120)}${d(27)}${f('ex2', 150)}${d(45)}${f('ex6', 90)}${d(28)}${f('ex7', 45)}</span><span><b>Fri</b>${g(380)}${d(52)}${f('ex11', 120)}</span><span><b>Sat</b>${g(50)}${d(43)}${f('ex3', 90)}${f('ex4', 60)}${f('ex5', 45)}${d(27)}${f('ex10', 45)}${d(39)}${f('ex1', 120)}${d(33)}${f('ex9', 45)}</span></span><u>Open the Los Angeles example</u></button>`; };
function make() {
  document.body.className = ''; const d = draft, ok = d.items.filter((x) => x.match), wait = d.items.filter((x) => x.pending).length, bad = d.items.filter((x) => x.problem), mins = ok.length * 60;
  if (!d.step && !d.city) {
    app.innerHTML = `<div class="make make--first"><div class="stack stack--wide"><h1 class="title">Where are you going?</h1><form class="stack"><div class="searching city"><input type="text" name="city" aria-label="City" placeholder="City" autocomplete="off" value="${esc(d.cityText)}" required><button class="btn" ${d.busy ? 'disabled' : ''}>${d.busy ? 'Finding it' : 'Next'}</button></div><p class="err" role="alert" ${d.err ? '' : 'hidden'}>${esc(d.err)}</p></form><p>Bring the places you saved. See every day at once, and move things by hand.</p></div><div class="right">${mini()}</div></div>`;
    $('form', app).onsubmit = async (e) => { e.preventDefault(); d.cityText = e.target.city.value.trim(); if (!d.cityText) return; d.busy = true; d.err = ''; make(); try { const [c] = await findPlaces(d.cityText, null); if (!c) throw new Error(); d.city = c; } catch { d.err = 'That city was not found. Check the spelling, or wait a moment and try again.'; } d.busy = false; make(); $('textarea', app)?.focus(); }; return;
  }
  if (!d.step) {
    app.innerHTML = `<div class="make make--first"><div class="stack stack--wide"><h1 class="title">What have you saved in ${esc(d.city.name)}?</h1><button class="link" data-do="restart" style="justify-self:start">Change city</button></div><form class="stack right"><textarea name="text" aria-label="Places, one per line" placeholder="Paste your list, one place per line">${esc(d.text)}</textarea><p class="err" role="alert" ${d.err ? '' : 'hidden'}>${esc(d.err)}</p><div><button class="btn">Find these places</button></div></form></div>`;
    $('form', app).onsubmit = (e) => { e.preventDefault(); d.text = e.target.text.value; if (!d.text.trim()) { d.err = 'Paste at least one place.'; make(); return; } d.err = ''; look(d.text); }; return;
  }
  const card = (x, i) => block({ id: `d${i}`, name: x.match.name, duration: 60, fixedTime: null, closedDays: [] }, 92, null).replace('item visit', 'visit').replace('style="height', 'style="min-height').replace('data-place', 'data-draft'), dt = (n) => { const q = new Date(`${d.start}T12:00:00`); q.setDate(q.getDate() + n); return q; };
  app.innerHTML = `<div class="make ${d.setup ? 'make--setup' : ''}"><div class="stack stack--wide found"><h1 class="title">${wait ? 'Finding your places' : `${ok.length} ${ok.length === 1 ? 'place' : 'places'}, about ${span(mins)}`}</h1>${wait ? `<p role="status">${wait} more to look up.</p>` : '<p>Each starts as an hour. You can stretch any of them later.</p>'}<div class="pile" style="columns:2">${ok.map((x) => card(x, d.items.indexOf(x))).join('')}</div>${bad.length ? `<div class="bad"><h2 class="sub">Not found</h2><textarea aria-label="Lines to correct" style="min-height:${40 + bad.length * 28}px">${esc(bad.map((x) => x.text).join('\n'))}</textarea><div><button class="btn" data-do="again">Try these again</button></div></div>` : ''}<button class="link" data-do="restart" style="justify-self:start">Start over</button></div>
  <div class="right stack stack--wide">${wait ? '' : !wide() && !d.setup ? `<div><button class="btn" data-do="setup" ${ok.length ? '' : 'disabled'}>Next, the days</button></div>` : `<div class="stack"><h2 class="sub">How many days?</h2><div class="plots">${Array.from({ length: d.days }, (_, n) => `<div class="plot"><b>${dt(n).toLocaleDateString('en-US', { weekday: 'short' })}</b><span>${dt(n).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span></div>`).join('')}${d.days < 10 ? '<button class="plot plot--add" data-do="plus">Add a day</button>' : ''}</div><div class="acts"><label style="width:180px">First day<input type="date" data-start min="${soon(0)}" value="${d.start}"></label>${d.days > 1 ? '<button class="link" data-do="minus" style="align-self:end">Remove a day</button>' : ''}</div></div>
  <div class="stack" style="gap:8px"><h2 class="sub">Where do your days start and end?</h2>${d.hotel ? `<div class="hotel"><span>${esc(d.hotel.name)}</span><button data-do="nohotel" style="min-height:44px;text-decoration:underline">Change</button></div>` : '<div><form class="searching" role="search"><input type="search" aria-label="Hotel or address" placeholder="Hotel or address" autocomplete="off"><button class="btn">Find</button></form><div class="hits"></div></div>'}</div>
  <div><label class="switch"><input type="checkbox" role="switch" data-car ${d.car ? 'checked' : ''}>We have a car</label>${d.car ? `<label class="switch"><input type="checkbox" role="switch" data-less ${d.less ? 'checked' : ''}>Drive less, ride where it makes sense</label>` : ''}</div>
  <div><button class="btn" data-do="arrange" ${d.hotel && ok.length ? '' : 'disabled'}>${d.hotel ? 'Arrange my days' : 'Choose where you are staying'}</button></div>`}</div></div>`;
  const f = $('form.searching', app); if (f) searchBox(f, $('.hits', app), { near: () => d.city, row: hit, onPick: (x) => { d.hotel = x; make(); } });
  const c = $('[data-car]', app); if (c) c.onchange = () => { d.car = c.checked; make(); $('[data-car]', app).focus(); }; const l = $('[data-less]', app); if (l) l.onchange = () => { d.less = l.checked; }; const s = $('[data-start]', app); if (s) s.onchange = () => { if (s.value) { d.start = s.value; make(); } };
}
function look(text, keepOld = []) { draft.step = 1; stopImport?.(); let shown = -1; stopImport = importLines(text, draft.city, (items) => { draft.items = [...keepOld, ...items]; const n = draft.items.filter((x) => x.match).length; make(); if (n > shown && shown >= 0 && !calm() && window.gsap) { const x = $$('[data-draft]', app).pop(); if (x) gsap.from(x, { y: -24, opacity: 0, duration: 0.3, ease: 'power2.out' }); } shown = n; }); }
function arrange() {
  const d = draft, stamp = Date.now().toString(36), from = {}; $$('[data-draft]', app).forEach((x) => { from[`n${stamp}${x.dataset.draft}`] = x.getBoundingClientRect(); }); const ps = d.items.map((x, i) => x.match && { id: `n${stamp}d${i}`, name: x.match.name, address: x.match.address || '', lat: x.match.lat, lng: x.match.lng, link: x.match.link || '', priority: 'want', duration: 60, open: null, close: null, closedDays: [], fixedTime: null, day: null, parking: 'normal' }).filter(Boolean);
  slide = 'first'; rects = from; view = 'days'; day = 0; store.create({ name: d.city.name, hotel: d.hotel, startDate: d.start, days: d.days, hasCar: d.car, style: d.less ? 'less' : 'fastest', places: ps });
}

// ================= wiring =================
let timer; function say2(text, label, act) { toast.innerHTML = `<span>${esc(text)}</span>${label ? `<button>${label}</button>` : ''}`; toast.className = 'on'; if (act) $('button', toast).onclick = () => { act(); toast.className = ''; }; clearTimeout(timer); timer = setTimeout(() => { toast.className = ''; }, label ? 9000 : 5000); }
const show = () => { const back = refocus(app); render(); back(); if (view === 'places' || drawer) wirePlaces(); };
app.addEventListener('click', (e) => {
  if (Date.now() - hush < 250) return; const b = e.target.closest('button, .all .day'); if (!b) return; const d = b.dataset, a = d.do;
  if (all && b.closest('.day')) { day = Number(b.closest('.day').dataset.day); all = false; show(); scrollTo(0, 0); return; }
  if (d.view) { view = d.view; mapDay = null; all = false; ways = null; show(); scrollTo(0, 0); }
  else if (d.to) { day = Number(d.to); all = false; ways = null; if (mapDay != null) mapDay = day; show(); scrollTo(0, 0); }
  else if (d.map) { const n = Number(d.map); ways = null; mapDay = mapDay === n ? null : n; if (mapDay != null) { day = n; drawer = false; } show(); scrollTo(0, 0); }
  else if (d.place) { if (mapDay != null) { const i = store.whereIs(d.place)?.index; if (i != null) drawMap.go?.(i); } else edit(d.place); }
  else if (d.ways) { if (mapDay != null && !wide()) return; const [q, i] = d.ways.split(':').map(Number); ways = ways?.day === q && ways.i === i ? null : { day: q, i }; show(); $('.ways .way[aria-pressed="true"]', app)?.focus({ preventScroll: true }); if (ways && !wide()) { const r = $('.ways', app).getBoundingClientRect(); if (r.bottom > innerHeight - 70) scrollBy({ top: Math.min(r.bottom - innerHeight + 84, r.top - 80), behavior: calm() ? 'auto' : 'smooth' }); } }
  else if (d.way) { ways.pick = d.way; openWays(); $(`.way[data-way="${d.way}"]`, app)?.focus({ preventScroll: true }); }
  else if (d.add) addTo(Number(d.add)); else if (d.set) setting(d.set); else if (d.panel) open('Your trip', tripFacts());
  else if (d.release) { ways = null; keep(); const n = Number(d.release), t = releaseDays(state.trip, [n]); store.updateTrip({ ...t }); }
  else if (a === 'shutways') { ways = null; show(); } else if (a === 'takeway') { keep(); const w = ways; ways = null; store.chooseMode(w.day, w.key, w.pick); }
  else if (a === 'drawer') { drawer = !drawer; mapDay = null; show(); } else if (a === 'all') { all = !all; ways = null; show(); scrollTo(0, 0); }
  else if (a === 'paste') pasteList(); else if (a === 'retry') store.retry(); else if (a === 'example') { view = 'days'; day = 0; store.loadExample(); }
  else if (a === 'setup') { draft.setup = true; make(); scrollTo(0, 0); } else if (a === 'plus') { draft.days += 1; make(); } else if (a === 'minus') { draft.days -= 1; make(); } else if (a === 'nohotel') { draft.hotel = null; make(); } else if (a === 'arrange') arrange(); else if (a === 'restart') { stopImport?.(); Object.assign(draft, blank()); make(); } else if (a === 'again') look($('.bad textarea', app).value, draft.items.filter((x) => x.match));
});
// On a phone map, slide a finger down the rail and the map follows.
const rail = (e) => { if (mapDay == null || wide() || e.clientX > 72 || !e.buttons) return; const p = document.elementFromPoint(e.clientX, e.clientY)?.closest('.visit'); if (p) drawMap.go?.(store.whereIs(p.dataset.place)?.index); }; addEventListener('pointermove', rail);
let sw = null; app.addEventListener('touchstart', (e) => { sw = e.touches.length === 1 && view === 'days' && mapDay == null && !e.target.closest('.names') ? [e.touches[0].clientX, e.touches[0].clientY] : null; if (e.touches.length === 2 && !wide()) sw = { pinch: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY) }; }, { passive: true });
app.addEventListener('touchend', (e) => { if (!Array.isArray(sw) || carry || !state.trip || all || Date.now() - hush < 300) return; const dx = e.changedTouches[0].clientX - sw[0], dy = e.changedTouches[0].clientY - sw[1]; if (Math.abs(dx) > 70 && Math.abs(dx) > 2.2 * Math.abs(dy)) { const n = day + (dx < 0 ? 1 : -1); if (n >= 0 && n < state.trip.days) { day = n; ways = null; show(); scrollTo(0, 0); } } }, { passive: true });
let W = wide(), H = innerHeight; addEventListener('resize', () => { if (panel.open || (wide() === W && Math.abs(innerHeight - H) < 120)) return; W = wide(); H = innerHeight; show(); });
store.subscribe((s, what) => {
  if (what === 'trip' && s.planning) { if (s.plan) { $$('.day', app).forEach((x) => x.classList.add('day--working')); if (view !== 'days') show(); return; } if (slide === 'first') { $$('[data-draft]', app).forEach((x) => { x.style.opacity = 0.6; }); const b = $('[data-do="arrange"]', app); if (b) { b.disabled = true; b.textContent = 'Arranging your days'; } return; } }
  if (what === 'photos' && (carry || panel.open)) return;
  if (what === 'plan' && judge()) return;
  const y = scrollY, x = $('.sheet', app)?.scrollLeft || 0, dy = $('.drawer', app)?.scrollTop || 0; show(); if (what !== 'trip') { scrollTo(0, slide === 'first' ? 0 : y); const sh = $('.sheet', app); if (sh) sh.scrollLeft = x; const dr = $('.drawer', app); if (dr) dr.scrollTop = dy; settle(rects, slide === 'first' ? 0.03 : 0, slide === 'first' ? 0.6 : 0.45); rects = null; slide = ''; markTimes(); if (s.notice) say2(s.notice); }
});
if (state.trip) store.start(); else make();
