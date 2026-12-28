import { createStore, dateText, dateOf, time, clock, ampm, span, esc, soon, localIso, shortAddress, placeProblem, importLines, PRIORITY, photoFor, cityOf, fromInput, toInput, km } from '../shared/core.js';
import { $, $$, calm, wide, say, detail, nameOf, carAfter, mapStyle, canMap, bow, along, centreOf, timeline, partAt, img, creditFor, creditList, moreFields, readMore, searchBox, lineInk, into, sayAfter, refocus } from '../shared/kit.js';

const store = createStore('follow');
const { state } = store;
let demo = null; // the example, playing behind the first question
const tray = $('#tray'), toast = $('#toast');
const C = { land: '#12463B', water: '#6DBBCB', park: '#1B5A49', road: '#2E6B5A', label: '#CFE3D6' };
const INK = '#0B2B24', GO = '#FF6A4D', WHITE = '#FFFFFF';
const CAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 10.2 6.5 5.6A2 2 0 0 1 8.400 4.4h7.2a2 2 0 0 1 1.9 1.2l1.9 4.6c1 .3 1.6 1.2 1.6 2.200v5.2h-2v2h-3v-2H8v2H5v-2H3v-5.200c0-1 .6-1.9 1.6-2.200Zm2.3-.4h10.2l-1.4-3.400H8.300L6.900 9.800Z"/></svg>';
const BED = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5h3v7h6V8h7a4 4 0 0 1 4 4v7h-3v-3H5v3H2Zm6 6.500a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/></svg>';
const PLAY = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 1.500 16 9 3 16.500Z"/></svg>', STOP = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 2h4v14H3Zm8 0h4v14h-4Z"/></svg>';

let view = 'day', day = 0, now = 0, parts = [], v = null, playing = null, level = 'mid', compare = null, editing = null, presetDay = null, before = null;
const src = () => demo || store;
const tripNow = () => src().state.trip;
const wd = (d, o = { weekday: 'long' }) => dateText(tripNow(), d, o);

// ================= the map =================
let map = null, ready = false, marks = [], others = [], you, car, lines = [], camera = '', focusMarks = {};
function startMap() {
  if (!canMap()) { mapFailed(); return; }
  mapStyle(C).then((style) => {
    const h = tripNow()?.hotel || { lng: -118.33, lat: 34.05 };
    map = new maplibregl.Map({ container: 'map', style, center: [h.lng, h.lat], zoom: 10, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
    map.touchZoomRotate.disableRotation();
    map.once('style.load', () => {
      $('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      const empty = { type: 'FeatureCollection', features: [] };
      for (const s of ['others', 'route', 'done', 'ways']) map.addSource(s, { type: 'geojson', data: empty });
      const L = (id, source, filter, paint, layout = {}) => map.addLayer({ id, type: 'line', source, filter, layout: { 'line-cap': 'round', 'line-join': 'round', ...layout }, paint });
      const is = (k) => ['==', ['get', 'k'], k];
      L('others', 'others', ['has', 'day'], { 'line-color': WHITE, 'line-width': 2, 'line-opacity': 0.32 });
      L('others-hit', 'others', ['has', 'day'], { 'line-color': WHITE, 'line-width': 18, 'line-opacity': 0.01 });
      for (const [s, o] of [['route', 0.4], ['done', 1]]) {
        L(`${s}-under`, s, ['has', 'k'], { 'line-color': INK, 'line-width': 9, 'line-opacity': s === 'route' ? 0.75 : 1 });
        L(`${s}-edge`, s, is('transit'), { 'line-color': WHITE, 'line-width': 7, 'line-opacity': o });
        L(`${s}-solid`, s, ['!=', ['get', 'k'], 'walk'], { 'line-color': ['get', 'c'], 'line-width': 5, 'line-opacity': o });
        L(`${s}-dots`, s, is('walk'), { 'line-color': WHITE, 'line-width': 5, 'line-opacity': Math.max(o, 0.6), 'line-dasharray': [0, 2] });
      }
      const big = ['case', ['get', 'on'], 8, 4];
      L('ways-under', 'ways', ['has', 'k'], { 'line-color': INK, 'line-width': ['case', ['get', 'on'], 14, 9] });
      L('ways-edge', 'ways', is('transit'), { 'line-color': WHITE, 'line-width': ['case', ['get', 'on'], 11, 6] });
      L('ways-solid', 'ways', ['!=', ['get', 'k'], 'walk'], { 'line-color': ['get', 'c'], 'line-width': big, 'line-opacity': ['case', ['get', 'on'], 1, 0.7] });
      L('ways-dots', 'ways', is('walk'), { 'line-color': WHITE, 'line-width': 6, 'line-dasharray': [0, 2] });
      map.on('click', 'others-hit', (e) => { if (view === 'day' && !compare && !demo) setDay(e.features[0].properties.day); });
      map.on('click', 'route-under', (e) => { if (demo || compare || view !== 'day') return; const p = parts.find((x) => x.legIndex === e.features[0].properties.leg); if (p) { pause(); settle(p.a + 0.5); } });
      map.on('move', spread);
      you = who('who--you', '<i></i>'); car = who('who--car', `<i>${CAR}</i>`);
      ready = true; repaint(true); setTimeout(() => $('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 4000); map.once('idle', () => $('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
    });
  }).catch(mapFailed);
}
function mapFailed() { $('#map').innerHTML = '<p class="mapfail">The map did not load. Your plan is here.</p>'; lift('full'); }
function who(cls, html) { const el = document.createElement('div'); el.className = `who ${cls}`; el.innerHTML = html; return { el, m: new maplibregl.Marker({ element: el }).setLngLat([0, 0]).addTo(map), at: null }; }
const place$ = (w, p, nudge) => { const show = Boolean(p); w.el.style.display = show ? '' : 'none'; if (show) { w.m.setLngLat(p); w.at = p; w.el.firstElementChild.style.transform = nudge ? `translate(${nudge[0]}px, ${nudge[1]}px)` : ''; w.el.style.zIndex = 6; } };
const setData = (s, features) => map.getSource(s)?.setData({ type: 'FeatureCollection', features });
const feat = (pts, properties) => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: pts } });

function buildLines(view_, trip) {
  if (!view_?.home) return [];
  const mid = centreOf([[trip.hotel.lng, trip.hotel.lat], ...view_.stops.map((s) => [s.place.lng, s.place.lat])]);
  return timeline(view_, trip).filter((p) => p.from[0] !== p.to[0] || p.from[1] !== p.to[1]).map((p) => ({ part: p, pts: bow(p.from, p.to, mid, 0.13), k: p.kind, c: p.step.lines?.[0]?.color || GO, leg: p.legIndex }));
}
const SIZE = { must: 56, want: 46, maybe: 34 };
function marker(p, { n = '', off = false, tag = '', click, size }) {
  const el = document.createElement('div'); el.className = `mk ${off ? 'mk--off' : ''}`; el.style.setProperty('--s', `${size || SIZE[p.priority] || 46}px`);
  el.innerHTML = `<span class="stem"></span><button aria-label="${esc(p.name)}">${photoFor(p) ? `<span class="crop">${img(p, 160)}</span>${n ? `<span class="n">${n}</span>` : ''}` : n || '•'}${tag ? `<span class="tag">${esc(tag)}</span>` : ''}</button>`;
  el.querySelector('button').onclick = (e) => { e.stopPropagation(); click?.(); };
  const m = new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
  marks.push({ m, el, p, s: size || SIZE[p.priority] || 46 }); return marks[marks.length - 1];
}
function homeMark(h, tag) { const el = document.createElement('div'); el.className = 'home'; el.innerHTML = BED + (tag ? '<span class="tag">Hotel</span>' : ''); el.setAttribute('role', 'img'); el.setAttribute('aria-label', `Hotel: ${h.name}`); const m = new maplibregl.Marker({ element: el }).setLngLat([h.lng, h.lat]).addTo(map); marks.push({ m, el, home: true, p: h, s: 34 }); }

/** Neighbours that overlap step apart, each keeping a line to its true spot. */
function spread() {
  const ms = marks.filter((x) => x.el.isConnected); if (ms.length < 2) return;
  const pos = ms.map((x) => { const q = map.project([x.p.lng, x.p.lat]); return { x: q.x, y: q.y, ox: q.x, oy: q.y }; });
  for (let k = 0; k < 40; k++) for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
    const need = (ms[i].s + ms[j].s) / 2 + 5; let dx = pos[j].x - pos[i].x, dy = pos[j].y - pos[i].y; const d = Math.hypot(dx, dy) || 0.01;
    if (d >= need) continue; if (d < 1) { dx = Math.cos(j * 2.1); dy = Math.sin(j * 2.1); } const f = (need - d) / 2 / Math.max(d, 1);
    if (!ms[i].home) { pos[i].x -= dx * f; pos[i].y -= dy * f; } if (!ms[j].home) { pos[j].x += dx * f; pos[j].y += dy * f; }
  }
  ms.forEach((x, i) => { if (x.home) return; const dx = pos[i].x - pos[i].ox, dy = pos[i].y - pos[i].oy, b = x.el.querySelector('button'), st = x.el.querySelector('.stem'), d = Math.hypot(dx, dy); x.off = [dx, dy]; b.style.transform = `translate(${dx}px, ${dy}px)`; st.style.width = `${d}px`; st.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; });
  if (view === 'day' && !compare) people();
}
const shown = () => (wide() ? 0 : visible());
const pad = (extra = 0) => (wide() ? { left: 440 + 70 + extra, right: 80 + extra, top: 80 + extra, bottom: 96 + 90 + extra } : { left: 46 + extra, right: 46 + extra, top: 64 + extra, bottom: Math.min(shown(), innerHeight * 0.66) + 56 + extra });
const shift = () => { const p = pad(); return [(p.left - p.right) / 2, (p.top - p.bottom) / 2]; };
function frame(points, key, opt = {}) {
  if (!map || !points.length || key === camera) return; camera = key;
  const b = points.reduce((x, p) => x.extend(p), new maplibregl.LngLatBounds());
  map.resize(); map.fitBounds(b, { padding: pad(), maxZoom: 14.6, animate: !calm() && !opt.jump, duration: opt.ms || 700 });
}
function repaint(jump) {
  if (!ready) return; const t = tripNow();
  marks.forEach((x) => x.m.remove()); marks = []; others.forEach((m) => m.remove()); others = [];
  ['others', 'route', 'done', 'ways'].forEach((s) => setData(s, [])); place$(you); place$(car); camera = '';
  if (making) { paintMaking(); return; }
  if (!t) return;
  homeMark(t.hotel, view !== 'day' || !v?.stops.length); if (view === 'day' && v?.stops.length && !compare) marks[0].m.setOffset([-20, -20]);
  const hot = [t.hotel.lng, t.hotel.lat];
  if (compare) { paintWays(); return; }
  if (view === 'day' && v?.home) {
    lines = buildLines(v, t);
    setData('route', lines.map((l) => feat(l.pts, { k: l.k, c: l.c, leg: l.leg })));
    if (!demo) setData('others', Array.from({ length: t.days }, (_, d) => d).filter((d) => d !== day).flatMap((d) => buildLines(store.dayView(d), t).map((l) => feat(l.pts, { day: d }))));
    v.stops.forEach((s) => marker(s.place, { n: String(s.index + 1), click: () => { if (demo) return; pause(); settle(s.begin + 0.5); } }));
    if (!demo) store.unplaced().forEach((u) => marker(u.place, { off: true, click: () => room(u.place.id) }));
    frameDay(jump); tick();
  } else {
    t.places.forEach((p) => { const w = store.whereIs(p.id); marker(p, { off: Boolean(state.plan) && !w, tag: editing === p.id ? p.name : '', size: editing === p.id ? 84 : 0, click: () => (view === 'places' && !editing ? point(p.id) : edit(p.id)) }); });
    if (editing) { const p = t.places.find((x) => x.id === editing); if (p) { camera = 'edit'; map.easeTo({ center: [p.lng, p.lat], zoom: 13.4, offset: shift(), duration: calm() ? 0 : 700 }); } } else frame([hot, ...t.places.map((p) => [p.lng, p.lat])], 'all', { jump });
    if (view === 'day' && t.hasCar) { place$(you, hot, [-26, 26]); place$(car, hot, [22, 26]); }
  }
}
// Stops a short walk apart get their own close view while you are among them.
function clusters() {
  const out = []; let c = null;
  v.stops.forEach((s, i) => { if (i && km(v.stops[i - 1].place, s.place) < 1.7) c.push(s); else { c = [s]; out.push(c); } });
  return out.filter((x) => x.length > 1);
}
function frameDay(jump) {
  const t = tripNow(), all = [[t.hotel.lng, t.hotel.lat], ...lines.flatMap((l) => l.pts)];
  const c = clusters().find((g) => now >= g[0].arrive - 1 && now <= g[g.length - 1].end + 1);
  if (c) frame([...c.map((s) => [s.place.lng, s.place.lat])], `c${c[0].place.id}`, { jump }); else frame(all, 'day', { jump });
}
function people() {
  if (!parts.length || !ready) return; const p = partAt(parts, now), moving = lines.find((l) => l.part === p || (l.part.a === p.a && l.k === p.kind));
  const f = (now - p.a) / Math.max(p.b - p.a, 0.01), at = moving ? along(moving.pts, f) : p.to;
  const mk = p.stop && marks.find((x) => x.p.id === p.stop.place.id), o = mk?.off || [0, 0], low = mk ? mk.s / 2 + 16 : 28;
  if (p.kind === 'drive') { place$(you); place$(car, at); return; }
  const carHere = p.car && Math.hypot(p.car[0] - at[0], p.car[1] - at[1]) < 1e-4;
  const cm = p.car && !carHere && marks.find((x) => !x.home && Math.hypot(x.p.lng - p.car[0], x.p.lat - p.car[1]) < 1e-5), co = cm?.off || [0, 0];
  if (moving) place$(you, at); else place$(you, at, [o[0] - (carHere ? 22 : 0), o[1] + low]);
  place$(car, p.car, carHere && !moving ? [o[0] + 20, o[1] + low] : cm ? [co[0], co[1] + cm.s / 2 + 18] : null);
}

// ================= time =================
const T0 = () => parts[0]?.a ?? 540, T1 = () => (v?.home ? v.home.arrive : 1320);
function tick() {
  const p = partAt(parts, now), done = now >= T1() - 0.05;
  if (ready && lines.length) {
    setData('done', lines.filter((l) => l.part.a < now).map((l) => { const f = Math.min((now - l.part.a) / (l.part.b - l.part.a), 1), n = Math.max(1, Math.floor(f * (l.pts.length - 1))); return feat(f >= 1 ? l.pts : [...l.pts.slice(0, n + 1), along(l.pts, f)], { k: l.k, c: l.c }); }));
    people(); frameDay();
    marks.forEach((x) => { if (x.home || !x.p.id) return; const on = p.stop?.place.id === x.p.id && ['visit', 'wait'].includes(p.kind); x.el.style.zIndex = on ? 5 : ''; });
  }
  if (demo) return;
  const knob = $('.knob', tray); if (!knob) return;
  const tr = knob.parentElement, x = ((now - T0()) / (T1() - T0())) * tr.clientWidth;
  knob.style.transform = `translateX(${x}px)`;
  const w = words(p, done);
  $('.clock').innerHTML = `${clock(now)}<small>${ampm(now)}</small>`;
  tr.setAttribute('aria-valuenow', String(Math.round(now))); tr.setAttribute('aria-valuetext', `${time(now)}. ${w.plain}`);
  if (w.key !== tick.key) { tick.key = w.key; $('.saying > span').innerHTML = w.say; $('.detail').innerHTML = w.detail; $('.do').innerHTML = w.do; const h = $('.hero'); if (h) { const s = v.stops, one = [done ? s[s.length - 1].place : null, p.kind === 'free' ? p.next?.place : p.stop?.place, p.leg?.to, p.leg?.from, s[0].place].find((x) => x && photoFor(x)); h.innerHTML = one ? img(one, 480) : ''; h.hidden = !one; } $$('.list [data-at]').forEach((b) => b.toggleAttribute('data-on', false)); if (!wide() && level === 'mid' && mid() > parseFloat(tray.style.getPropertyValue('--vis')) + 2) lift('mid', true); }
}
function words(p, done) {
  const L = p.leg, to = L ? (L.to.id === 'home' ? 'the hotel' : into(L.to.name)) : '', carSay = (here) => (!tripNow().hasCar || !p.carLabel ? '' : here ? 'The car is parked here.' : `The car stays at ${esc(p.carLabel)}.`);
  const legDo = L ? `<div class="acts">${L.options.length > 1 ? `<button class="btn" data-ways="${p.legIndex}">Other ways</button>` : ''}${p.step?.url ? `<a class="link" href="${esc(p.step.url)}" target="_blank" rel="noopener">Open in Google Maps</a>` : ''}</div>` : '';
  const mk = (key, plain, detail_, do_ = '', html) => ({ key, plain, say: html || esc(plain), detail: detail_, do: do_ });
  if (done) return mk('end', 'Back at the hotel', `${v.stops.length} ${v.stops.length === 1 ? 'stop' : 'stops'}, ${span(v.driveMinutes)} of driving.`, day + 1 < tripNow().days ? `<button class="btn" data-day="${day + 1}">On to ${esc(wd(day + 1))}</button>` : '');
  if (p.kind === 'free') return p.b - p.a > 120 ? mk(`f${p.a}`, `Nothing planned until ${time(p.b)}`, p.stop ? carSay(true) : (tripNow().hasCar ? 'You and the car are at the hotel.' : 'You are at the hotel.'), `<button class="btn" data-do="addDay">Add a place to ${esc(wd(day))}</button>`) : mk(`f${p.a}`, p.stop ? `Time to spare at ${p.stop.place.name}` : 'At the hotel', `Leave at ${time(p.b)}${p.next ? ` for ${esc(p.next.place.name)}` : ''}.`, p.next ? `<button class="link" data-go="${p.b + 0.5}">Skip to leaving</button>` : '');
  if (p.kind === 'visit' || p.kind === 'wait') { const s = p.stop, here = p.carLabel === s.place.name; return p.kind === 'wait' ? mk(`w${s.index}`, `Early for ${s.place.name}`, `It starts at ${time(p.b)}. ${carSay(here)}`) : mk(`v${s.index}`, s.place.fixedTime != null ? `${s.place.name}, booked for ${time(s.place.fixedTime)}` : `At ${s.place.name}`, `Until ${time(s.end)}, ${span(s.end - s.begin)}. ${carSay(here)}`, `<button class="link" data-edit="${esc(s.place.id)}">Change this stop</button>`); }
  if (p.kind === 'park') return mk(`p${p.legIndex}`, p.step.atLot ? `Parking at ${p.step.atName.replace(/ station$/i, '')}` : to === 'the hotel' ? 'Parking at the hotel' : `Finding parking near ${to.replace(/^the .* at /, '')}`, `Allow ${Math.round(p.step.minutes)} min.${p.step.atLot ? ` ${esc(L.chosen.lot.price)}. The car waits here.` : ` You arrive at ${time(L.arrive)}.`}`, legDo);
  if (p.kind === 'drive') return mk(`d${p.legIndex}`, `Driving to ${into(p.step.toName).replace(/ station$/i, '')}`, `${Math.round(p.step.minutes)} min on the road${L.chosen.parkMinutes ? `, ${Math.round(L.chosen.parkMinutes)} to park` : ''}. You arrive ${L.chosen.mode === 'parkride' ? `at ${esc(to)} ` : ''}at ${time(L.arrive)}.`, legDo);
  if (p.kind === 'transit' && L.chosen.mode === 'fetch') { const n = p.step.lines, badge = n.map((l) => `<b class="line" style="--line:${l.color};--line-ink:${lineInk(l.id)}">${l.id}</b>`).join(' and '), word = n.length > 1 ? 'Lines' : 'Line'; return mk(`t${p.legIndex}`, n.length ? `On the ${n.map((l) => l.id).join(' and ')} ${word} back to the car` : 'Riding back to the car', `${Math.round(p.step.minutes)} min to ${esc(p.carLabel)}, then drive to ${esc(to)}.`, legDo, n.length ? `On the ${badge} ${word} back to the car` : ''); }
  if (p.kind === 'walk') return L.chosen.mode === 'fetch' ? mk(`k${p.legIndex}`, 'Walking back to the car', `${Math.round(p.step.minutes)} min to ${esc(p.carLabel)}, then drive to ${esc(to)}.`, legDo) : mk(`k${p.legIndex}`, `Walking to ${to}`, `${Math.round(p.step.minutes)} min. ${carSay()}`, legDo);
  const ln = p.step.lines; return mk(`t${p.legIndex}`, ln.length ? `On the ${ln.map((l) => l.id).join(' and ')} ${ln.length > 1 ? 'Lines' : 'Line'} to ${to}` : `Transit to ${to}`, ln.length ? `${esc(p.step.board)} to ${esc(p.step.alight)}, ${Math.round(p.step.minutes)} min. ${carSay()}` : `About ${Math.round(p.step.minutes)} min. Check the route in Google Maps.`, legDo, ln.length ? `On the ${ln.map((l) => `<b class="line" style="--line:${l.color};--line-ink:${lineInk(l.id)}">${l.id}</b>`).join(' and ')} ${ln.length > 1 ? 'Lines' : 'Line'} to ${esc(to)}` : '');
}
const setNow = (m) => { now = Math.min(Math.max(m, T0()), T1()); tick(); };
const events = () => [...new Set([T0(), ...parts.map((p) => p.a), T1()])];
function settle(m) { if (calm() || !window.gsap) { setNow(m); return; } const o = { m: now }; gsap.to(o, { m, duration: 0.45, ease: 'power2.out', overwrite: true, onUpdate: () => setNow(o.m) }); }
const hop = (dir) => { const e = events(), n = dir > 0 ? e.find((x) => x > now + 0.6) : [...e].reverse().find((x) => x < now - 0.6); pause(); setNow((n ?? (dir > 0 ? T1() : T0())) + (dir > 0 || n ? 0.01 : 0)); };
function pause() { playing?.kill(); playing = null; const b = $('.play', tray); if (b) b.innerHTML = `${PLAY}Play the day`; }
function play(onEnd) {
  if (!window.gsap || calm()) return; if (now >= T1() - 1) now = T0();
  const o = { m: now }; const tl = gsap.timeline({ onUpdate: () => setNow(o.m), onComplete: () => { pause(); onEnd?.(); } });
  parts.filter((p) => p.b > now).forEach((p) => tl.to(o, { m: p.b, duration: { visit: 0.75, free: 0.4, wait: 0.3, park: 0.5 }[p.kind] ?? Math.min(2.2, 0.9 + (p.b - p.a) / 30), ease: ['drive', 'walk', 'transit'].includes(p.kind) ? 'power1.inOut' : 'none' }));
  playing = tl; const b = $('.play', tray); if (b) b.innerHTML = `${STOP}Pause`;
}
function wireTrack() {
  const tr = $('.track', tray); if (!tr) return; let held = false;
  const at = (e) => { const b = tr.getBoundingClientRect(); setNow(T0() + ((e.clientX - b.left) / b.width) * (T1() - T0())); };
  tr.onpointerdown = (e) => { held = true; tr.setPointerCapture(e.pointerId); pause(); gsap?.killTweensOf?.(tr); at(e); };
  tr.onpointermove = (e) => { if (held) at(e); };
  tr.onpointerup = tr.onpointercancel = (e) => { if (!held) return; held = false; const near = events().reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a)); if (Math.abs(near - now) < 6 && Math.abs(near - now) > 0.1) settle(near + 0.01); };
  tr.onkeydown = (e) => { const k = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (k) { pause(); setNow(now + k); } else if (e.key === 'PageDown') hop(1); else if (e.key === 'PageUp') hop(-1); else if (e.key === 'Home') setNow(T0()); else if (e.key === 'End') setNow(T1()); else return; e.preventDefault(); };
}

// ================= the tray =================
const visible = () => (level === 'full' ? innerHeight * 0.88 : level === 'half' ? innerHeight * 0.62 : level === 'low' ? 160 : mid());
const mid = () => { const m = $('.measure', tray); const h = m ? m.offsetHeight + 52 + 12 : 380; return Math.min(h, innerHeight * 0.72); };
function lift(l, quick) {
  level = l; tray.classList.toggle('up', l === 'full'); if (wide()) { tray.style.transform = ''; return; }
  const h = visible(), y = tray.offsetHeight - h; tray.style.setProperty('--vis', `${h}px`);
  if (quick || calm() || !window.gsap) tray.style.transform = `translateY(${y}px)`; else gsap.to(tray, { y, duration: 0.32, ease: 'power3.out', overwrite: true });
  $('.lift', tray)?.setAttribute('aria-label', l === 'full' ? 'Show more map' : 'Show the whole list');
}
function shell(inner, cls = '') {
  const tabs = making ? '' : `<nav class="tabs" aria-label="Main">${[['day', 'Day'], ['places', 'Places'], ['trip', 'Trip']].map(([k, t]) => `<button data-view="${k}" ${view === k && !compare ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav><button class="lift" data-do="lift" aria-label="Show the whole list"><svg viewBox="0 0 26 26" aria-hidden="true"><path d="m5 17 8-8 8 8"/></svg></button>`;
  tray.innerHTML = `${tabs ? `<div class="head">${tabs}</div>` : ''}<div class="body ${cls}">${inner}</div>`;
  const head = $('.head', tray); if (head) { let y0 = null; head.onpointerdown = (e) => { y0 = e.clientY; }; head.onpointerup = (e) => { const d = e.clientY - (y0 ?? e.clientY); y0 = null; if (Math.abs(d) < 24) return; const o = ['low', view === 'day' && !compare ? 'mid' : 'half', 'full'], i = Math.max(0, o.indexOf(level)); lift(o[Math.min(2, Math.max(0, i + (d < 0 ? 1 : -1)))]); }; head.onpointerleave = head.onpointerup; }
}
function render(jump) {
  if (making) { drawMaking(); return; } if (!state.trip) { startMaking(); return; }
  if (day >= state.trip.days) day = 0; const back = refocus(tray);
  v = store.dayView(day); parts = v ? timeline(v, state.trip) : []; tick.key = '';
  if (view === 'day') drawDay(); else if (view === 'places') drawPlaces(); else drawTrip();
  back(); repaint(jump);
}
function drawDay() {
  const t = state.trip, left = store.unplaced();
  const names = `<nav class="whichday" aria-label="Days">${Array.from({ length: t.days }, (_, d) => `<button data-day="${d}" ${d === day ? 'aria-current="date"' : ''}>${esc(dateText(t, d, { weekday: 'short' }))} ${dateOf(t, d).getDate()}</button>`).join('')}</nav>`;
  const plain = (h, p, b) => { shell(`<div class="measure stack">${names}<h1 class="title">${h}</h1>${p ? `<p class="quiet" role="status">${p}</p>` : ''}${b ? `<div>${b}</div>` : ''}</div>`, 'body--day'); lift('mid', true); };
  if (state.error) { plain('The plan could not be made', 'Your places are safe.', '<button class="btn" data-do="retry">Try again</button>'); return; }
  if (!t.places.length) { plain('Add the places you saved', '', '<button class="btn" data-view="places">Add places</button>'); return; }
  if (!v) { plain('Finding the best order', 'This takes a few seconds.', '<div class="track" aria-hidden="true"></div>'); return; }
  if (!v.stops.length) { plain(`Nothing planned on ${esc(wd(day))}`, '', `<button class="btn" data-do="addDay">Add a place to ${esc(wd(day))}</button>`); return; }
  const W = T1() - T0();
  const segs = parts.map((p) => { const w = ((p.b - p.a) / W) * 100, l = ((p.a - T0()) / W) * 100; const line = p.step?.lines?.[0]?.color; return p.kind === 'free' ? '' : `<span class="seg seg--${p.kind} ${p.kind === 'visit' && p.stop.place.fixedTime != null ? 'seg--booked' : ''}" style="left:${l}%;width:${w}%${line ? `;--line:${line}` : p.kind === 'transit' ? ';--line:var(--quiet)' : ''}">${p.kind === 'visit' && w > 5 ? p.stop.index + 1 : ''}</span>`; }).join('');
  const legs = [...v.stops.map((s) => ({ l: s.legView, s })), { l: v.home.legView, s: null }];
  const list = legs.map(({ l, s }, i) => { const ride = l.chosen.steps.find((x) => x.lines?.length); return `<li><button class="via via--${l.chosen.mode === 'walk' ? 'walk' : ride ? 'ride' : 'drive'}" ${ride ? `style="--mode:${ride.lines[0].color}"` : ''} data-go="${l.depart + 0.5}"><span class="quiet">${clock(l.depart)}</span><i></i><b>${say(l.chosen, !s)}</b></button></li>${s ? `<li><button class="stop" data-go="${s.begin + 0.5}"><time>${clock(s.begin)}</time><span class="pic">${img(s.place, 120) || i + 1}</span><span><b>${esc(s.place.name)}</b><span class="quiet">${span(s.end - s.begin)}${s.place.fixedTime != null ? ', booked' : ''}</span></span></button></li>` : `<li class="stop"><time>${clock(l.arrive)}</time><span class="pic">${BED.replace('<svg', '<svg width="26"')}</span><b>${esc(t.hotel.name)}</b></li>`}`; }).join('');
  shell(`<div class="measure">${names}${wide() ? '<figure class="hero"></figure>' : ''}<div class="now"><h1 class="clock"></h1><button class="play" data-do="play">${PLAY}Play the day</button><span class="steps"><button class="link" data-do="prev">Previous</button><button class="link" data-do="next">Next</button></span><div class="tell"><div><p class="saying"><span></span></p><p class="detail"></p></div>${wide() ? '' : '<figure class="hero"></figure>'}</div></div>
  <div class="trackwrap"><div class="track" role="slider" tabindex="0" aria-label="Time of day" aria-valuemin="${Math.round(T0())}" aria-valuemax="${Math.round(T1())}">${segs}<span class="knob"></span></div><div class="ends"><span>${time(T0())}</span><span>${time(T1())}</span></div></div><div class="do"></div></div>
  ${left.length ? `<button class="notfit" data-do="left">${left.length} ${left.length === 1 ? 'place' : 'places'} did not fit</button>` : ''}<ol class="list">${list}</ol><div class="end">${v.held ? '<button class="link" data-do="release">Use the planner’s choice for this day</button>' : ''}<p class="quiet">Travel times are estimates, not live traffic. Curves show direction, not streets.${t.example ? ' Opening hours in this example are samples.' : ''}</p></div>`, 'body--day');
  if (now < T0() || now > T1() || render.fresh) { const first = parts.find((p) => p.kind === 'free' && p.b - p.a > 120) ? T0() : v.stops[0].legView.depart + 0.5; now = first; render.fresh = false; }
  tick(); wireTrack(); lift(level === 'full' ? 'full' : 'mid', true);
}
const setDay = (d) => { pause(); day = d; render.fresh = true; compare = null; view = 'day'; if (level !== 'full') level = 'mid'; render(); };

// ================= ways to travel =================
const legAt = (i) => (i < v.stops.length ? v.stops[i].legView : v.home.legView);
function openWays(i) { pause(); compare = { i, pick: legAt(i).chosen.mode }; drawWays(); repaint(); }
function drawWays() {
  const l = legAt(compare.i), was = compare.i ? v.stops[compare.i - 1].legView.carAt?.label : 'the hotel', pick = l.options.find((o) => o.mode === compare.pick), same = compare.pick === l.chosen.mode;
  const verb = { walk: 'Walk', drive: 'Drive', fetch: 'Go back for the car', parkride: 'Park and ride', transit: `Take ${nameOf(pick) === 'Transit' ? 'transit' : `the ${nameOf(pick)}`}` }[pick.mode];
  shell(`<div class="measure stack"><h1 class="title" style="font-size:30px;line-height:33px">${l.to.id === 'home' ? 'Back to the hotel' : `Getting to ${esc(into(l.to.name))}`}</h1><div>${l.options.map((o) => `<button class="way" data-way="${o.mode}" aria-pressed="${o.mode === compare.pick}"><span class="m">${Math.round(o.minutes)}<small>min</small></span><span><b>${say(o, l.to.id === 'home').replace(/, (about )?\d+ min$/, '').replace(/, about \d+ min/, '')}</b><br><span class="quiet">${o.lot ? `Parking ${esc(o.lot.price.replace(/^Free/, 'free'))}. ` : ''}<span data-after="${o.mode}"></span></span></span>${state.trip.hasCar ? `<span class="c">${CAR}${esc(carAfter(o, l, state.trip, was).replace(/^the hotel$/, 'At the hotel').replace(/ station$/, '')).replace(/&#47;|\//g, '/<wbr>')}</span>` : ''}</button>`).join('')}</div>
  <div class="acts acts--stay"><button class="btn" data-do="take" ${same ? 'disabled' : ''}>${same ? 'In your plan now' : esc(verb)}</button><button class="link" data-do="shut">${same ? 'Back to the day' : 'Keep as it was'}</button>${v.held ? '<button class="link" data-do="release">Use the planner’s choice</button>' : ''}</div></div>`);
  sayAfter(tray, store, day, l); level = 'mid'; lift('mid', true);
}
function paintWays() {
  const l = legAt(compare.i), was = compare.i ? v.stops[compare.i - 1].legView.carAt : { ...state.trip.hotel }, bows = [0.05, 0.3, -0.22, 0.5], all = [];
  const feats = l.options.flatMap((o, n) => { const steps = o.steps.filter((s) => s.kind !== 'park'); return steps.map((s, k) => { const pts = bow([s.from.lng, s.from.lat], [s.to.lng, s.to.lat], null, steps.length > 1 ? bows[n] / 1.5 : bows[n]); all.push(...pts); if (k === steps.length - 1) { const b = document.createElement('button'); b.className = 'mins'; b.textContent = `${Math.round(o.minutes)} min`; b.setAttribute('aria-pressed', String(o.mode === compare.pick)); b.onclick = (e) => { e.stopPropagation(); choose(o.mode); }; b.style.zIndex = o.mode === compare.pick ? 7 : 4; others.push(new maplibregl.Marker({ element: b }).setLngLat(along(pts, 0.42 + n * 0.1)).addTo(map)); } return feat(pts, { k: s.kind, c: s.lines[0]?.color || (s.kind === 'transit' ? '#CFE3D6' : GO), on: o.mode === compare.pick }); }); });
  setData('ways', feats.sort((a, b) => a.properties.on - b.properties.on));
  if (l.from.id !== 'home') marker(v.stops[compare.i - 1].place, { n: String(compare.i) }); if (l.to.id !== 'home') marker(l.to, { n: String(compare.i + 1) });
  if (state.trip.hasCar) { const o = l.options.find((x) => x.mode === compare.pick), at = o.lot || (o.mode === 'drive' || o.mode === 'fetch' ? l.to : was); if (at) place$(car, [at.lng, at.lat], [0, o.lot ? 0 : 44]); }
  frame(all, `w${compare.i}`);
}
function choose(m) { compare.pick = m; const a = car?.at; drawWays(); const cam = camera; repaint(); if (a && !calm() && window.gsap && car.at) { const to = car.at, o = { t: 0 }; gsap.to(o, { t: 1, duration: 0.5, ease: 'power2.inOut', onUpdate: () => car.m.setLngLat([a[0] + (to[0] - a[0]) * o.t, a[1] + (to[1] - a[1]) * o.t]) }); } $(`[data-way="${m}"]`, tray)?.focus({ preventScroll: true }); }

// ================= places =================
function drawPlaces() {
  if (editing) { drawEdit(); return; }
  const o = { must: 0, want: 1, maybe: 2 }, t = state.trip, ps = [...t.places].sort((a, b) => o[a.priority] - o[b.priority]);
  shell(`<div class="fixed"><h1 class="title">${presetDay != null ? `Add to ${esc(wd(presetDay))}` : t.places.length ? `${t.places.length} ${t.places.length === 1 ? 'place' : 'places'}` : 'Add the places you saved'}</h1><form class="searching" role="search"><input type="search" aria-label="Find a place" placeholder="Find a place" autocomplete="off" enterkeyhint="search"><button class="btn">Find</button></form></div><div class="hits"></div><button class="link" data-do="paste">Paste a list instead</button><div class="rows">${ps.map((p) => { const w = store.whereIs(p.id); return `<button class="row" data-edit="${esc(p.id)}" data-row="${esc(p.id)}"><span class="pic">${img(p, 180) || esc(p.name[0])}</span><span><b>${esc(p.name)}</b><span class="quiet">${span(p.duration)}, ${PRIORITY[p.priority].toLowerCase()}<br>${w ? `${esc(wd(w.day))} at ${time(w.begin)}` : state.plan && !state.planning ? 'Did not fit' : ''}</span></span></button>`; }).join('')}</div>`);
  searchBox($('form', tray), $('.hits', tray), { near: () => t.hotel, row: (x) => `<b>${esc(x.name)}</b><span class="quiet">${esc(shortAddress(x))}</span>`, onResults: (rs) => { if (!ready || !rs.length) return; others.forEach((m) => m.remove()); others = []; rs.forEach((r) => { const el = document.createElement('div'); el.className = 'mins'; el.textContent = r.name; others.push(new maplibregl.Marker({ element: el }).setLngLat([r.lng, r.lat]).addTo(map)); }); frame(rs.map((r) => [r.lng, r.lat]).concat([[t.hotel.lng, t.hotel.lat]]), `s${rs[0].name}`); }, onPick: (x) => { store.addPlace(x, presetDay != null ? { day: presetDay } : {}); note(`${x.name} added`); presetDay = null; } });
  lift(level === 'full' ? 'full' : 'half', true);
}
function point(id) { const r = $(`[data-row="${id}"]`, tray); if (!r) return; $$('[data-on]', tray).forEach((x) => x.removeAttribute('data-on')); r.setAttribute('data-on', ''); r.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); r.focus({ preventScroll: true }); }
function paste(near, done, title = 'Paste your list') {
  shell(`<div class="stack"><h1 class="title">${title}</h1><textarea aria-label="Places, one per line" placeholder="One place per line, or full Google Maps links"></textarea><div class="acts"><button class="btn" data-ok>Find these places</button><button class="link" data-back>Back</button></div></div>`); lift('half', true);
  $('textarea', tray).focus(); $('[data-back]', tray).onclick = () => render(); $('[data-ok]', tray).onclick = () => { const x = $('textarea', tray).value; if (x.trim()) landing(x, near, done); };
}
/** Pasted places land on the map one by one; anything not found is listed. */
function landing(text, near, done) {
  const off = new Set(); let seen = 0;
  shell('<div class="stack"><h1 class="title">Finding your places</h1><div class="checks"></div><div class="acts"><button class="btn" data-ok disabled>Checking…</button><button class="link" data-back>Back</button></div></div>'); lift('half', true);
  const stop = importLines(text, near, (items) => {
    const box = $('.checks', tray); if (!box) { stop?.(); return; } const good = items.filter((x) => x.match), bad = items.filter((x) => x.problem), wait = items.filter((x) => x.pending).length;
    if (ready) good.slice(seen).forEach((x) => { const m = marker({ ...x.match, priority: 'want' }, { n: String(good.indexOf(x) + 1) }); if (!calm() && window.gsap) gsap.from(m.el.querySelector('button'), { opacity: 0, duration: 0.3 }); }); seen = good.length;
    if (ready && good.length) frame([[near.lng, near.lat], ...good.map((x) => [x.match.lng, x.match.lat])], `i${good.length}`); spread_();
    $('.title', tray).textContent = wait ? 'Finding your places' : `Found ${good.length} of ${items.length}`;
    box.innerHTML = good.map((x) => { const i = items.indexOf(x); return `<label><input type="checkbox" data-i="${i}" ${off.has(i) ? '' : 'checked'}><span><b>${esc(x.match.name)}</b><span class="quiet">${esc(shortAddress(x.match))}</span></span></label>`; }).join('') + (bad.length ? `<h2 class="sub" style="margin:12px 0 4px">Could not find these</h2>${bad.map((x) => `<p style="padding:6px 0"><b>${esc(x.text)}</b><br><span class="quiet">${esc(x.problem)}</span></p>`).join('')}` : '');
    const ok = $('[data-ok]', tray), count = () => { const n = good.filter((x) => !off.has(items.indexOf(x))).length; ok.disabled = !n || wait > 0; ok.textContent = wait ? `Looking up ${wait} more` : `Arrange ${n} ${n === 1 ? 'place' : 'places'}`; }; count();
    box.onchange = (e) => { const i = Number(e.target.dataset.i); if (e.target.checked) off.delete(i); else off.add(i); count(); };
    ok.onclick = () => done(good.filter((x) => !off.has(items.indexOf(x))).map((x) => x.match));
  });
  $('[data-back]', tray).onclick = () => { stop(); render(); };
}
const spread_ = () => { if (ready) spread(); };
function edit(id) { pause(); editing = id; before = view; view = 'places'; compare = null; level = 'half'; render(); }
function drawEdit() {
  const p = state.trip.places.find((x) => x.id === editing); if (!p) { editing = null; drawPlaces(); return; }
  shell(`<form class="stack stack--wide"><h1 class="title">${esc(p.name)}</h1>
  <fieldset><legend class="sub" style="margin-bottom:8px">How much do you want to go?</legend><div class="sizes">${Object.entries(PRIORITY).map(([k, t]) => `<label><input type="radio" name="priority" value="${k}" ${p.priority === k ? 'checked' : ''}><span><i style="--s:${SIZE[k]}px">${img(p, 120)}</i>${t}</span></label>`).join('')}</div></fieldset>
  <div><div class="long"><label class="sub" for="dur">How long?</label><output>${span(p.duration)}</output></div><input id="dur" name="duration" type="range" min="15" max="${Math.max(300, p.duration)}" step="15" value="${p.duration}"></div>
  <div class="booked"><label><input type="checkbox" name="booked" ${p.fixedTime != null ? 'checked' : ''}>Booked</label><input type="time" name="fixed" aria-label="Booked time" value="${toInput(p.fixedTime)}" ${p.fixedTime == null ? 'hidden' : ''}></div>
  <button type="button" class="link" data-more aria-expanded="false" style="justify-self:start">More about this place</button><div class="more" hidden><label>Name<input type="text" name="name" value="${esc(p.name)}"></label><label>Exact minutes<input type="text" inputmode="numeric" name="exact" value="${p.duration}"></label>${moreFields(p, state.trip, (d) => dateText(state.trip, d))}</div>
  <div><button type="button" class="link" data-remove>Remove from trip</button><p class="quiet">${creditFor(p)}</p></div><p class="err" role="alert" hidden></p><div class="acts acts--stay"><button class="btn">Save</button><button type="button" class="link" data-x>Cancel</button></div></form>`);
  lift(level === 'full' ? 'full' : 'half', true);
  const f = $('form', tray), leave = () => { editing = null; view = before === 'day' ? 'day' : 'places'; level = view === 'day' ? 'mid' : 'half'; };
  f.duration.oninput = () => { $('output', f).textContent = span(Number(f.duration.value)); f.exact.value = f.duration.value; };
  f.booked.onchange = () => { f.fixed.hidden = !f.booked.checked; if (f.booked.checked) f.fixed.focus(); };
  f.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.more != null) { const m = $('.more', f); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); if (!m.hidden) lift('full'); } if (b.dataset.x != null) { leave(); render(); } if (b.dataset.remove != null) { leave(); const undo = store.removePlace(p.id); note(`${p.name} removed`, 'Undo', undo); } };
  f.onsubmit = (e) => { e.preventDefault(); const next = { ...p, name: f.elements.name.value.trim(), priority: f.priority.value, duration: Number(f.exact.value), fixedTime: f.booked.checked ? fromInput(f.fixed.value) : null, ...readMore(f) }; const bad = placeProblem(next) || (f.booked.checked && next.fixedTime == null ? 'Add the booked time.' : ''); const er = $('.err', f); er.hidden = !bad; er.textContent = bad; if (bad) { er.scrollIntoView({ block: 'center' }); return; } leave(); store.updatePlace(p.id, next); };
}
function room(id) {
  const u = store.unplaced().find((x) => x.place.id === id); if (!u) return; const p = u.place;
  shell(`<div class="measure stack"><h1 class="title">${esc(p.name)} did not fit</h1><p>${esc(u.reason)}</p><div class="acts">${p.duration > 30 ? `<button class="btn" data-a>Stay ${span(Math.max(30, p.duration - 30))} instead</button>` : ''}${state.trip.days < 10 ? '<button class="link" data-b>Add a day</button>' : ''}<button class="link" data-edit="${esc(id)}">Change it</button><button class="link" data-c>Back</button></div></div>`); level = 'mid'; lift('mid', true);
  const a = $('[data-a]', tray), b = $('[data-b]', tray); if (a) a.onclick = () => store.updatePlace(id, { duration: Math.max(30, p.duration - 30) }); if (b) b.onclick = () => store.updateTrip({ days: state.trip.days + 1 }); $('[data-c]', tray).onclick = () => render();
}

// ================= the trip =================
function drawTrip() {
  const t = state.trip;
  shell(`<div class="stack"><h1 class="title">Your trip</h1><div class="facts"><button data-set="hotel"><span>Hotel</span><b>${esc(t.hotel.name)}</b></button><button data-set="dates"><span>Dates</span><b>${t.days} ${t.days === 1 ? 'day' : 'days'} from ${esc(dateText(t, 0, { weekday: 'long', month: 'short', day: 'numeric' }))}</b></button><button data-set="car"><span>Car</span><b>${t.hasCar ? (t.style === 'less' ? 'Yes, driving less' : 'Yes, fastest way') : 'No car'}</b></button><button data-set="hours"><span>Out</span><b>${time(t.dayStart)} to ${time(t.dayEnd)}</b></button></div><div class="acts">${t.hasCar ? '<button class="link" data-set="lots">Your own car parks</button>' : ''}<button class="link" data-set="credits">Photo credits</button><button class="link" data-set="remove">Delete this trip</button></div></div>`);
  lift(level === 'full' ? 'full' : 'half', true);
}
const back = '<button class="link" data-view="trip">Back</button>';
function setting(k) {
  const t = state.trip, open = (title, html) => { shell(`<div class="stack stack--wide"><h1 class="title">${title}</h1>${html}</div>`); lift('half', true); };
  if (k === 'hotel') { open('Where are you staying?', `${hotelForm}<div>${back}</div>`); searchBox($('form', tray), $('.hits', tray), { row: hit, onPick: (x) => store.updateTrip({ hotel: x }) }); }
  if (k === 'dates') { open('When are you there?', `<form class="stack"><div class="pair"><label>First day<input type="date" name="s" required value="${t.startDate}"></label><label>Days<select name="n">${Array.from({ length: 10 }, (_, i) => `<option ${i + 1 === t.days ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label></div><div class="acts"><button class="btn">Save</button>${back}</div></form>`); $('form', tray).onsubmit = (e) => { e.preventDefault(); store.updateTrip({ startDate: e.target.s.value, days: Number(e.target.n.value) }); }; }
  if (k === 'hours') { open('When are you out?', `<form class="stack"><div class="pair"><label>Start the day<input type="time" name="a" required value="${toInput(t.dayStart)}"></label><label>Be back by<input type="time" name="b" required value="${toInput(t.dayEnd)}"></label></div><p class="err" role="alert" hidden></p><div class="acts"><button class="btn">Save</button>${back}</div></form>`); $('form', tray).onsubmit = (e) => { e.preventDefault(); const a = fromInput(e.target.a.value), b = fromInput(e.target.b.value); if (!(b - a >= 120)) { const x = $('.err', tray); x.hidden = false; x.textContent = 'Leave at least two hours between the two.'; return; } store.updateTrip({ dayStart: a, dayEnd: b }); }; }
  if (k === 'car') { open('Are you bringing a car?', `<div class="stack">${[['fastest', 'Yes, take the fastest way', ''], ['less', 'Yes, but drive less', 'Park once and ride where it makes sense'], ['no', 'No car', '']].map(([c, a, b]) => `<button class="pick" data-c="${c}" aria-pressed="${c === (t.hasCar ? t.style : 'no')}">${a}${b ? `<small>${b}</small>` : ''}</button>`).join('')}</div><div>${back}</div>`); $$('[data-c]', tray).forEach((b) => { b.onclick = () => store.updateTrip(b.dataset.c === 'no' ? { hasCar: false, legModes: {}, hold: {} } : { hasCar: true, style: b.dataset.c, legModes: {}, hold: {} }); }); }
  if (k === 'lots') { open('Your own car parks', `<p class="quiet">Add one you trust and the planner can use it for park and ride.</p>${(t.lots || []).map((l) => `<div class="acts"><b>${esc(l.name)}</b><button class="link" data-rm="${esc(l.id)}">Remove</button></div>`).join('')}<div><form class="searching" role="search"><input type="search" aria-label="Car park" placeholder="Car park or address"><button class="btn">Find</button></form><div class="hits"></div></div><div>${back}</div>`); searchBox($('form', tray), $('.hits', tray), { near: () => t.hotel, row: hit, onPick: (x) => { store.addLot(x); note(`${x.name} added`); } }); $$('[data-rm]', tray).forEach((b) => { b.onclick = () => store.removeLot(b.dataset.rm); }); }
  if (k === 'credits') open('Photo credits', `${creditList(t)}<div>${back}</div>`);
  if (k === 'remove') { open('Delete this trip?', `<p>All its places and days go with it. This cannot be undone.</p><div class="acts"><button class="btn" data-yes>Delete trip</button>${back}</div>`); $('[data-yes]', tray).onclick = () => { view = 'day'; store.reset(); }; }
}
const hit = (x) => `<b>${esc(x.name)}</b><span class="quiet">${esc(shortAddress(x))}</span>`;
const hotelForm = '<div><form class="searching" role="search"><input type="search" aria-label="Hotel or address" placeholder="Hotel or address" autocomplete="off" enterkeyhint="search"><button class="btn">Find</button></form><div class="hits"></div></div>';

// ================= setting up =================
let making = null;
function startMaking() {
  making = { step: 0, hotel: null, start: null, days: 0, hasCar: null }; drawMaking();
  demo = createStore('follow-demo'); demo.subscribe((s) => { if (!demo || !s.plan || s.planning) return; v = demo.dayView(2); parts = timeline(v, s.trip); now = T0(); render_demo(); }); demo.loadExample();
}
function render_demo() { if (!ready) { setTimeout(render_demo, 200); return; } if (!making || making.step || !demo) return; const m = making; making = null; repaint(true); making = m; if (calm()) setNow(parts[Math.floor(parts.length / 2)].a); else play(); }
function endDemo() { if (!demo) return; pause(); demo.reset(); demo = null; v = null; parts = []; lines = []; }
function drawMaking() {
  const m = making, first = (() => { const d = new Date(`${soon(0)}T12:00:00`); d.setDate(d.getDate() - d.getDay() + 28 * (m.page || 0)); return d; })(), days = Array.from({ length: 35 }, (_, i) => { const d = new Date(first); d.setDate(d.getDate() + i); return d; }), months = [...new Set([days[0] < new Date(`${soon(0)}T00:00:00`) ? new Date(`${soon(0)}T12:00:00`) : days[0], days[34]].map((d) => d.toLocaleDateString('en-US', { month: 'long' })))].join(' to '), end = m.start && (() => { const d = new Date(`${m.start}T12:00:00`); d.setDate(d.getDate() + m.days - 1); return localIso(d); })();
  const steps = [
    `<h1 class="title">Where are you staying?</h1><p class="quiet">Then bring the places you saved. You get days that fit, on one map.</p>${hotelForm}<button class="link" data-do="example" style="justify-self:start">Open the Los Angeles example</button>`,
    `<h1 class="title">When are you there?</h1><p class="quiet" aria-live="polite">${m.days ? `${m.days} ${m.days === 1 ? 'day' : 'days'}, ${new Date(`${m.start}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}${m.days > 1 ? ` to ${new Date(`${end}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}` : ''}` : 'Tap the first day, then the last.'}</p><div class="month"><b class="sub">${months}</b><span class="acts">${m.page ? '<button class="link" data-page="-1">Earlier</button>' : ''}<button class="link" data-page="1">Later</button></span></div><div class="fortnight">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => `<span aria-hidden="true">${x}</span>`).join('')}${days.map((d) => { const iso = localIso(d); return iso < soon(0) ? '<span></span>' : `<button data-iso="${iso}" aria-pressed="${Boolean(m.start && iso >= m.start && iso <= end)}" aria-label="${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}">${d.getDate() === 1 ? `<small>${d.toLocaleDateString('en-US', { month: 'short' })}</small>` : ''}${d.getDate()}</button>`; }).join('')}</div><div class="acts"><button class="btn" data-do="dates" ${m.days ? '' : 'disabled'}>Continue</button></div>`,
    `<h1 class="title">Are you bringing a car?</h1>${m.hasCar ? '<button class="pick" data-style="fastest">Take the fastest way<small>Usually the car</small></button><button class="pick" data-style="less">Drive less<small>Park once and ride where it makes sense</small></button><button class="link" data-do="nocar" style="justify-self:start">No car after all</button>' : '<div class="pair"><button class="pick" data-do="yescar">Bring a car</button><button class="pick" data-do="nocar">No car</button></div>'}`,
    `<h1 class="title">Add your places</h1><textarea aria-label="Places, one per line" placeholder="Paste your list, one place per line"></textarea><div class="acts"><button class="btn" data-do="find">Find these places</button><button class="link" data-do="later">Add them later</button></div>`];
  shell(`<div class="measure stack" style="padding-top:20px">${steps[m.step]}${m.step ? '<button class="link" data-do="backstep" style="justify-self:start">Back</button>' : ''}</div>`); tray.classList.remove('up');
  level = 'mid'; const fit = () => { if (!$('.measure', tray)) return; const h = Math.min($('.measure', tray).offsetHeight + 24, innerHeight * 0.86); if (!wide()) { tray.style.setProperty('--vis', `${h + 52}px`); tray.style.transform = `translateY(${tray.offsetHeight - h}px)`; } }; fit(); if (!m.watch) m.watch = new ResizeObserver(() => making && fit()); m.watch.disconnect(); m.watch.observe($('.measure', tray));
  if (m.step === 0) searchBox($('form', tray), $('.hits', tray), { row: hit, onPick: (x) => { m.hotel = x; m.city = ''; cityOf(x).then((c) => { m.city = c; }); endDemo(); step(1); } });
  if (m.step === 1) wireDates();
  if (m.step) $('.title', tray).setAttribute('tabindex', '-1');
}
function step(n) { making.step = n; drawMaking(); repaint(); }
function paintMaking() {
  const m = making; if (!m.hotel) return; homeMark(m.hotel, true); const h = [m.hotel.lng, m.hotel.lat];
  if (camera !== 'home') { camera = 'home'; map.easeTo({ center: h, zoom: 12, offset: shift(), duration: calm() ? 0 : 1100 }); }
  if (m.hasCar) { place$(car, h, [44, 0]); }
}
function wireDates() {
  const g = $('.fortnight', tray), m = making; let from = null;
  const set = (a, b) => { const [x, y] = a <= b ? [a, b] : [b, a]; m.start = x; m.days = Math.min(10, Math.round((new Date(`${y}T12:00:00`) - new Date(`${x}T12:00:00`)) / 864e5) + 1); const e = new Date(`${x}T12:00:00`); e.setDate(e.getDate() + m.days - 1); const last = localIso(e); $$('button', g).forEach((b2) => b2.setAttribute('aria-pressed', String(b2.dataset.iso >= x && b2.dataset.iso <= last))); $('[data-do="dates"]', tray).disabled = false; };
  g.onpointerdown = (e) => { const b = e.target.closest('[data-iso]'); if (b) { from = m.days === 1 && b.dataset.iso > m.start ? m.start : b.dataset.iso; e.target.releasePointerCapture?.(e.pointerId); set(from, b.dataset.iso); } };
  g.onpointermove = (e) => { if (!from) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-iso]'); if (b) set(from, b.dataset.iso); };
  onpointerup = () => { if (from) { from = null; if (making?.step === 1) drawMaking(); } };
  g.onclick = (e) => { const b = e.target.closest('[data-iso]'); if (!b || e.detail) return; if (m.days === 1 && b.dataset.iso > m.start) set(m.start, b.dataset.iso); else set(b.dataset.iso, b.dataset.iso); drawMaking(); $(`[data-iso="${b.dataset.iso}"]`, tray)?.focus(); };
  $$('[data-page]', tray).forEach((b) => { b.onclick = () => { m.page = Math.max(0, (m.page || 0) + Number(b.dataset.page)); drawMaking(); ($(`[data-page="${b.dataset.page}"]`, tray) || $('[data-page]', tray)).focus(); }; });
}
function finish(places = []) {
  const m = making, city = m.city || m.hotel.name; m.watch?.disconnect(); making = null; view = places.length ? 'day' : 'places'; day = 0; render.fresh = true;
  store.create({ name: city, hotel: m.hotel, startDate: m.start, days: m.days, hasCar: Boolean(m.hasCar), style: m.style || 'fastest', places: places.map((x, i) => ({ id: `n${Date.now().toString(36)}${i}`, name: x.name, address: x.address || '', lat: x.lat, lng: x.lng, link: x.link || '', priority: 'want', duration: 60, open: null, close: null, closedDays: [], fixedTime: null, day: null, parking: 'normal' })) });
}

// ================= wiring =================
let timer; function note(text, label, act) { toast.innerHTML = `<span>${esc(text)}</span>${label ? `<button>${label}</button>` : ''}`; toast.className = 'on'; if (act) $('button', toast).onclick = () => { act(); toast.className = ''; }; clearTimeout(timer); timer = setTimeout(() => { toast.className = ''; }, label ? 9000 : 4000); }
tray.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, a = d.do;
  if (d.view) { pause(); view = d.view; editing = null; compare = null; if (d.view !== 'places') presetDay = null; level = view === 'day' ? 'mid' : 'half'; render(); }
  else if (d.day) setDay(Number(d.day));
  else if (d.go) { pause(); settle(Number(d.go)); if (level === 'full' && !wide()) lift('mid'); $('.body', tray).scrollTop = 0; }
  else if (d.ways) openWays(Number(d.ways));
  else if (d.way) choose(d.way);
  else if (d.edit) edit(d.edit);
  else if (d.set) setting(d.set);
  else if (d.style) { making.style = d.style; making.hasCar = true; step(3); }
  else if (a === 'lift') { lift(level === 'full' ? (view === 'day' && !compare ? 'mid' : 'half') : 'full'); $('.body', tray).scrollTop = 0; }
  else if (a === 'play') { if (playing) pause(); else play(); }
  else if (a === 'prev') hop(-1); else if (a === 'next') hop(1);
  else if (a === 'take') { const l = legAt(compare.i), m = compare.pick; now = l.depart + 0.5; compare = null; store.chooseMode(day, l.key, m); }
  else if (a === 'shut') { compare = null; render(); }
  else if (a === 'release') { compare = null; store.releaseDay(day); }
  else if (a === 'retry') store.retry();
  else if (a === 'addDay') { pause(); presetDay = day; view = 'places'; level = 'half'; render(); $('input', tray)?.focus(); }
  else if (a === 'left') room(store.unplaced()[0].place.id);
  else if (a === 'paste') paste(state.trip.hotel, (l) => { const x = presetDay != null ? { day: presetDay } : {}; presetDay = null; l.forEach((p) => store.addPlace(p, x)); note(`${l.length} ${l.length === 1 ? 'place' : 'places'} added`); });
  else if (a === 'example') { endDemo(); making?.watch?.disconnect(); making = null; view = 'day'; day = 0; render.fresh = true; store.loadExample(); }
  else if (a === 'dates') step(2); else if (a === 'yescar') { making.hasCar = true; step(2); } else if (a === 'nocar') { making.hasCar = false; step(3); }
  else if (a === 'backstep') { if (making.step === 1) { making.hotel = null; startMaking(); } else step(making.step - 1); }
  else if (a === 'find') { const x = $('textarea', tray).value; if (x.trim()) landing(x, making.hotel, finish); else $('textarea', tray).focus(); } else if (a === 'later') finish();
});
let w0 = wide(), h0 = innerHeight; addEventListener('resize', () => { if (wide() === w0 && Math.abs(innerHeight - h0) < 120) { tick(); return; } w0 = wide(); h0 = innerHeight; map?.resize(); render(true); });
store.subscribe((s, what) => {
  if (what === 'trip' && s.planning && s.plan && view !== 'places') return;
  if (what === 'photos' && (editing || playing)) return;
  const typing = view === 'places' && document.activeElement?.matches?.('#tray input[type="search"]');
  if (!making) { const y = $('.body', tray)?.scrollTop || 0; render(); if (view === 'places' && !editing) { $('.body', tray).scrollTop = y; if (typing) $('input[type="search"]', tray)?.focus(); } } if (s.notice) note(s.notice);
});
document.fonts?.ready.then(() => { if (!making && state.trip && view === 'day' && level === 'mid') lift('mid', true); });
if (state.trip) { render.fresh = true; store.start(); } else startMaking();
startMap();
