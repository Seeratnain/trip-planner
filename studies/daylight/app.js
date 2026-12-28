import { createStore, dateText, dateOf, time, clock, ampm, span, esc, soon, localIso, shortAddress, placeProblem, importLines, PRIORITY, PHOTOS, src, photoFor, cityOf, fromInput, toInput } from '../shared/core.js';
import { $, $$, calm, wide, say, detail, nameOf, carAfter, mapStyle, canMap, bow, img, creditFor, creditList, moreFields, readMore, searchBox, rollTime, into, fanOut, sayAfter, refocus } from '../shared/kit.js';

const store = createStore('daylight');
const { state } = store;
const app = $('#app'), sheet = $('#sheet'), toast = $('#toast');
const MAP = { land: '#FFFFFF', water: '#CFE3EA', park: '#F1F5F3', road: '#DCE3E5', label: '#4B5A61', streets: true };
const INK = '#10222B';
const CAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 10.2 6.5 5.6A2 2 0 0 1 8.4 4.4h7.2a2 2 0 0 1 1.9 1.2l1.9 4.6c1 .3 1.6 1.2 1.6 2.2v5.2h-2v2h-3v-2H8v2H5v-2H3v-5.2c0-1 .6-1.9 1.6-2.2Zm2.3-.4h10.2l-1.4-3.4H8.3L6.9 9.8ZM7 15.3a1.4 1.4 0 1 0 0-2.800 1.400 1.400 0 0 0 0 2.800Zm10 0a1.400 1.400 0 1 0 0-2.800 1.400 1.400 0 0 0 0 2.800Z"/></svg>';
let view = 'days', day = 0, watcher = null, maps = [], stageMap = null, oldTimes = null, presetDay = null;
const bandOf = (m) => (m < 660 ? 'morning' : m < 840 ? 'midday' : m < 1020 ? 'afternoon' : m < 1140 ? 'evening' : 'night');
const band = (b) => { document.body.dataset.band = b; };
const range = (a, b) => (ampm(a) === ampm(b) ? `${clock(a)} to ${time(b)}` : `${time(a)} to ${time(b)}`);
const weekday = (d, o = { weekday: 'long' }) => dateText(state.trip, d, o);

// ---------- making a trip ----------
const draft = { step: 0, hotel: null, start: null, days: 0, hasCar: null, style: 'fastest' };
const PICS = ['city', 'culver', 'palms', 'night', 'pier'], BANDS = ['midday', 'morning', 'midday', 'afternoon', 'evening'];
let month = null;
function make() {
  band(BANDS[draft.step]);
  const back = draft.step ? '<button class="link" data-do="back">Back</button>' : '';
  const ask = [
    `<h1 class="big">Plan a city trip</h1><p>Bring the places you have saved. Get days that fit together, and the best way between each stop.</p><div class="acts"><button class="btn" data-do="begin">Start a trip</button><button class="link" data-do="example">See the Los Angeles example</button></div>`,
    `<h1 class="big">Where are you staying?</h1><form class="searching" role="search"><input class="field" type="search" aria-label="Hotel or address" placeholder="Hotel or address" autocomplete="off" enterkeyhint="search"><button class="btn">Find</button></form><div class="hits"></div>`,
    `<h1 class="big">Which days?</h1>${calendar()}<button class="btn" data-do="dates" ${draft.days ? '' : 'disabled'}>${draft.days ? `${draft.days} ${draft.days === 1 ? 'day' : 'days'}, continue` : 'Pick the first and last day'}</button>`,
    `<h1 class="big">Will you have a car?</h1><div class="halves">${draft.hasCar ? '<button data-car="fastest">Get there fastest</button><button data-car="less">Drive less<small>Park once and ride where it makes sense</small></button><button data-car="no">No car after all</button>' : '<button data-car="yes">Yes</button><button data-car="no">No</button>'}</div>`,
    `<h1 class="big">What have you saved?</h1><textarea class="field" aria-label="Your places, one per line" placeholder="Paste a list, one place per line"></textarea><div class="acts"><button class="btn" data-do="find">Find these places</button><button class="link" data-do="skip">Add them later</button></div>`,
  ][draft.step];
  app.className = '';
  app.innerHTML = `<section class="make ${draft.step ? 'make--step' : ''}"><div class="pic">${photo(PICS[draft.step])}</div><div class="ask">${back}${ask}</div></section>`;
  if (draft.step === 1) {
    searchBox($('form', app), $('.hits', app), { row: (x) => `<b>${esc(x.name)}</b>${esc(shortAddress(x))}`, onPick: (x) => { draft.hotel = x; draft.city = ''; cityOf(x).then((c) => { if (draft.hotel === x) draft.city = c; }); go(2); } });
  }
  if (draft.step) ($('.ask input, .ask textarea', app) || $('.ask h1', app)).focus?.({ preventScroll: true });
}
const photo = (k) => `<img src="${esc(src(PHOTOS[k], wide() ? 960 : 640))}" alt="" style="object-position:${PHOTOS[k].focus}">`;
const go = (n) => { draft.step = n; make(); scrollTo(0, 0); };
function calendar() {
  const now = new Date(); now.setHours(12, 0, 0, 0);
  month ||= new Date(now.getFullYear(), now.getMonth(), 1, 12);
  const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const end = draft.start && new Date(`${draft.start}T12:00:00`); end?.setDate(end.getDate() + Math.max(draft.days, 1) - 1);
  const cells = Array.from({ length: n }, (_, i) => { const d = new Date(month.getFullYear(), month.getMonth(), i + 1, 12), iso = localIso(d); return `<button data-date="${iso}" aria-label="${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}" aria-pressed="${Boolean(draft.start && iso >= draft.start && iso <= localIso(end))}" ${d < now && iso !== localIso(now) ? 'disabled' : ''}>${i + 1}</button>`; });
  return `<div><div class="month"><button class="link" data-month="-1" ${month <= now ? 'hidden' : ''}>Earlier</button><span>${month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span><button class="link" data-month="1">Later</button></div><div class="cal">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => `<span>${x}</span>`).join('')}${'<span></span>'.repeat(month.getDay())}${cells.join('')}</div></div>`;
}
function pickDate(iso) {
  const gap = draft.start ? Math.round((new Date(`${iso}T12:00:00`) - new Date(`${draft.start}T12:00:00`)) / 864e5) : -1;
  if (draft.days === 1 && gap > 0 && gap < 10) draft.days = gap + 1; else { draft.start = iso; draft.days = 1; }
}
function finish(places = []) {
  const city = draft.city || draft.hotel.name;
  day = 0; view = places.length ? 'days' : 'places';
  store.create({ name: `${city}, ${draft.days} ${draft.days === 1 ? 'day' : 'days'}`, hotel: draft.hotel, startDate: draft.start, days: draft.days, hasCar: draft.hasCar, style: draft.style,
    places: places.map((x, i) => ({ id: `n${Date.now().toString(36)}${i}`, name: x.name, address: x.address || '', lat: x.lat, lng: x.lng, link: x.link || '', priority: 'want', duration: 60, open: null, close: null, closedDays: [], fixedTime: null, day: null, parking: 'normal' })) });
}

// ---------- the day ----------
function render() {
  const back = refocus(app); watcher?.disconnect(); maps.forEach((m) => m.remove()); maps = []; stageMap = null;
  if (!state.trip) { make(); return; }
  if (day >= state.trip.days) day = 0;
  app.className = view === 'days' ? 'view-days' : 'view-other';
  const bar = `<nav class="bar" aria-label="Main">${[['days', 'Days'], ['places', 'Places'], ['trip', 'Trip']].map(([v, t]) => `<button data-view="${v}" ${v === view ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav>`;
  app.innerHTML = bar + (view === 'days' ? days() : view === 'places' ? places() : trip());
  if (view === 'days') watch(); else { band(view === 'places' ? 'morning' : 'midday'); const f = $('.first form', app); if (f) searchBox(f, $('.first .hits', app), { near: () => state.trip.hotel, row: (x) => `<b>${esc(x.name)}</b>${esc(shortAddress(x))}`, onPick: (x) => { store.addPlace(x); say2(`${x.name} added`); } }); }
  back();
}
const cover = (inner, extra = '') => `<section class="moment cover" data-m="${state.trip.dayStart}" data-pic="cover">${inner}${extra}</section>`;
function days() {
  const t = state.trip, v = store.dayView(day);
  const nav = `<nav class="days" aria-label="Days">${Array.from({ length: t.days }, (_, d) => `<button data-day="${d}" ${d === day ? 'aria-current="date"' : ''} aria-label="${esc(dateText(t, d))}">${esc(weekday(d, { weekday: 'short' }))}</button>`).join('')}${v?.stops.length ? '<button class="to-map" data-do="map">Map</button>' : ''}</nav>`;
  const head = `<h1 class="big">${esc(weekday(day))}</h1><p class="times">${esc(dateText(t, day, { month: 'long', day: 'numeric' }))}</p>`;
  let body;
  if (state.error) body = cover(`${head}<p class="sentence">The plan could not be made. Your places are safe.</p><button class="btn" data-do="retry">Try again</button>`);
  else if (!t.places.length) body = cover(`${head}<p class="sentence">No places yet</p><button class="btn" data-do="add">Add places</button>`);
  else if (!v) body = cover(`${head}<div class="wait-rows" role="status" aria-label="Arranging your days"><p>Arranging your days</p><i></i><i></i><i></i><i></i></div>`);
  else if (!v.stops.length) body = cover(`${head}<p class="sentence">Nothing planned. The whole day is yours.</p><button class="btn" data-do="addDay">Add a place to ${esc(weekday(day))}</button>`) + tail();
  else {
    const rows = v.stops.map((s) => `<li><button data-jump="s${s.index}"><span data-t="c${s.place.id}" data-clock>${clock(s.begin)}</span><span>${esc(s.place.name)}</span></button></li>`).join('');
    const out = cover(`${head}<p class="quiet">Leave the hotel at <span data-t="out">${time(v.depart)}</span>, back by <span data-t="home">${time(v.home.arrive)}</span>.</p>${coverShot(v)}<ol class="contents">${rows}</ol>`);
    const free = v.depart - t.dayStart > 120 ? `<section class="moment free" data-m="${t.dayStart}" data-pic="cover"><h2 class="big">Free until ${time(v.depart)}</h2><button class="btn" data-do="addDay">Add a place to ${esc(weekday(day))}</button></section>` : '';
    body = out + free + v.stops.map((s) => leg(s.legView, s.index, s) + place(s, v)).join('') + leg(v.home.legView, v.stops.length, null) + tail(v);
  }
  return `<div class="stage" aria-hidden="true"></div><div class="reel">${nav}${body}</div>`;
}
const coverStop = (v) => [...v.stops].filter((x) => photoFor(x.place)).sort((a, b) => Boolean(photoFor(a.place).plain) - Boolean(photoFor(b.place).plain) || (b.place.priority === 'must') - (a.place.priority === 'must') || (b.end - b.begin) - (a.end - a.begin))[0];
const coverShot = (v) => { const s = coverStop(v); return s ? `<figure class="cover-shot">${img(s.place, 420)}</figure>` : ''; };
function place(s, v) {
  const p = s.place, has = photoFor(p), next = s.index + 1 < v.stops.length ? v.stops[s.index + 1].legView : v.home.legView;
  const facts = [p.priority === 'must' && p.fixedTime == null ? 'Must visit.' : '', s.begin - s.arrive > 4 ? `Opens at ${time(s.begin)}, so there is a ${span(s.begin - s.arrive)} wait.` : '', carFact(s, next)].filter(Boolean).join(' ');
  const when = `<p class="times" data-t="r${p.id}" data-from="${s.begin}">${range(s.begin, s.end)}</p>`;
  const words = p.fixedTime != null
    ? `<p class="lead">${time(p.fixedTime)}</p><h2 class="sentence">${esc(p.name)}</h2><p>Booked, ends around ${time(s.end)}. ${esc(carFact(s, next))}</p>`
    : `<h2 class="big">${esc(p.name)}</h2>${when}<p class="quiet">${esc(facts)}</p>`;
  return `<section class="moment place place--${p.priority} ${has ? '' : 'place--bare'} ${p.fixedTime != null ? 'place--booked' : ''}" id="s${s.index}" data-m="${s.begin}" data-pic="${esc(p.id)}">${has ? `<figure class="shot">${img(p, wide() ? 960 : 420)}</figure>` : ''}<div class="words">${words}<div class="acts"><button class="link" data-edit="${esc(p.id)}">Change this stop</button></div></div></section>`;
}
function carFact(s, next) {
  if (!state.trip.hasCar || !s.legView.carAt) return '';
  const here = s.legView.carAt.label === s.place.name;
  if (here) return next.leavesCar ? 'The car stays parked here while you walk on.' : 'The car is parked here.';
  return `The car is still at ${s.legView.carAt.label}.`;
}
function leg(l, i, stop) {
  const many = l.options.length > 1;
  return `<section class="moment leg ${l.chosen.mode === 'walk' && l.chosen.minutes < 12 ? 'leg--short' : ''}" data-m="${l.depart}" data-leg="${i}"><div class="strip" data-strip="${i}"></div><div class="words"><h2 class="sentence">${say(l.chosen, !stop)}</h2><p class="quiet">Leave at <span data-t="d${i}" data-min="${l.depart}">${time(l.depart)}</span> for ${esc(stop ? into(stop.place.name) : 'the hotel')}. ${detail(l.chosen)}</p><div class="acts">${many ? `<button class="btn" data-ways="${i}">Other ways</button>` : ''}${links(l)}</div></div></section>`;
}
const links = (l) => { const s = l.chosen.steps.filter((x) => x.url); return s.map((x) => `<a class="link" href="${esc(x.url)}" target="_blank" rel="noopener">${s.length > 1 ? `Google Maps: ${{ drive: 'drive', walk: 'walk', transit: 'ride' }[x.kind]}` : 'Open in Google Maps'}</a>`).join(''); };
function tail(v) {
  const left = store.unplaced();
  return `<section class="tail" data-m="${v ? v.home.arrive : 540}" data-pic="cover">${left.length ? `<h2 class="sentence">${left.length} ${left.length === 1 ? 'place' : 'places'} did not fit</h2>${left.map((u) => `<p><b>${esc(u.place.name)}.</b> ${esc(u.reason)}</p><button class="link" data-room="${esc(u.place.id)}">Make room</button>`).join('')}` : ''}${v?.held ? '<button class="link" data-do="release">Use the planner’s choice for this day</button>' : ''}<p class="quiet">Travel times are estimates, not live traffic.${state.trip.example ? ' Opening hours in this example are samples.' : ''}</p>${day + 1 < state.trip.days ? `<div><button class="btn" data-day="${day + 1}">On to ${esc(weekday(day + 1))}</button></div>` : ''}</section>`;
}

// ---------- the page follows the hour ----------
function watch() {
  const all = $$('[data-m]', app);
  const pick = () => {
    const mid = innerHeight * 0.55;
    const cur = all.find((s) => { const b = s.getBoundingClientRect(); return b.top <= mid && b.bottom > mid; }) || all[0];
    if (cur && cur !== pick.last) { pick.last = cur; band(bandOf(Number(cur.dataset.m))); setStage(cur); }
  };
  watcher = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting && e.target.dataset.strip != null && !wide() && e.target.offsetParent) { watcher.unobserve(e.target); strip(e.target); } }); pick(); }, { threshold: [0, 0.25, 0.5, 0.75, 1], rootMargin: '30% 0px' });
  all.forEach((s) => watcher.observe(s)); $$('[data-strip]', app).forEach((s) => watcher.observe(s));
  onscroll = pick; pick();
}
let stageKey = '';
function setStage(sec) {
  const stage = $('.stage', app); if (!wide() || !stage) return;
  const key = sec.dataset.leg != null ? `leg${sec.dataset.leg}` : sec.dataset.pic;
  if (sec.dataset.leg != null) {
    if (!stageMap) { const el = document.createElement('div'); el.className = 'map'; stage.append(el); stageMap = drawMap(el, [], true); }
    $$('.shotlayer', stage).forEach((x) => fadeOut(x));
    stageMap?.show([legAt(Number(sec.dataset.leg))], sec.dataset.leg);
    return;
  }
  const t = state.trip, dv = store.dayView(day), p = key === 'cover' ? dv?.stops.length && (coverStop(dv) || dv.stops[0]).place : t.places.find((x) => x.id === key);
  const el = document.createElement('div');
  el.className = 'shotlayer'; el.innerHTML = p && photoFor(p) ? img(p, 960) : `<div class="name shotname">${esc(p?.name || weekday(day))}</div>`;
  el.style.background = 'var(--ground)';
  if (stageKey === key && $('.shotlayer', stage)) return; stageKey = key;
  const old = $$('.shotlayer', stage); stage.append(el);
  if (calm() || !window.gsap || !old.length) old.forEach((x) => x.remove()); else gsap.from(el, { opacity: 0, duration: 0.35, ease: 'power1.inOut', onComplete: () => old.forEach((x) => x.remove()) });
}
const fadeOut = (x) => { stageKey = ''; if (calm() || !window.gsap) x.remove(); else gsap.to(x, { opacity: 0, duration: 0.3, onComplete: () => x.remove() }); };
const legAt = (i) => { const v = store.dayView(day); return i < v.stops.length ? v.stops[i].legView : v.home.legView; };
const strip = (el) => { const m = drawMap(el, [legAt(Number(el.dataset.strip))]); };

// ---------- maps ----------
function drawMap(el, legs, big = false, onStop = null) {
  if (!canMap()) { el.innerHTML = '<p class="fail">The map did not load. Your plan still works.</p>'; return null; }
  const hotel = state.trip.hotel;
  let map, marks = [], ready = false, want = legs.length ? [legs] : null, tween = null;
  const api = {
    show(ls) { want = [ls]; if (ready) paint(ls); },
    remove() { tween?.kill?.(); map?.remove(); },
  };
  maps.push(api);
  mapStyle(MAP).then((style) => {
    if (!el.isConnected) return;
    map = new maplibregl.Map({ container: el, style, center: [hotel.lng, hotel.lat], zoom: 10, interactive: Boolean(onStop), attributionControl: { compact: true } });
    map.once('style.load', () => {
      el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
      map.addSource('w', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      const w = big ? 6 : 5;
      map.addLayer({ id: 'edge', type: 'line', source: 'w', filter: ['==', ['get', 'k'], 'transit'], layout: { 'line-cap': 'round' }, paint: { 'line-color': INK, 'line-width': w + 4 } });
      map.addLayer({ id: 'solid', type: 'line', source: 'w', filter: ['!=', ['get', 'k'], 'walk'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': w } });
      map.addLayer({ id: 'dots', type: 'line', source: 'w', filter: ['==', ['get', 'k'], 'walk'], layout: { 'line-cap': 'round' }, paint: { 'line-color': INK, 'line-width': w + 1, 'line-dasharray': [0, 1.9] } });
      ready = true; map.once('idle', () => el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')); if (want) paint(...want);
    });
  }).catch(() => { el.innerHTML = '<p class="fail">The map did not load. Your plan still works.</p>'; });
  function mark(cls, p, html = '', label = '', click) { const x = document.createElement(click ? 'button' : 'div'); x.className = `pt ${cls}`; x.innerHTML = html; if (label) x.setAttribute('aria-label', label); if (click) x.onclick = click; const m = new maplibregl.Marker({ element: x }).setLngLat(p).addTo(map); marks.push(m); return m; }
  function paint(ls) {
    marks.forEach((m) => m.remove()); marks = []; tween?.kill?.();
    const lines = ls.flatMap((l) => l.chosen.steps.filter((s) => s.kind !== 'park').map((s) => ({ k: s.kind, c: s.lines[0]?.color || INK, pts: bow([s.from.lng, s.from.lat], [s.to.lng, s.to.lat], null, 0.12) })));
    const b = new maplibregl.LngLatBounds(); lines.forEach((l) => l.pts.forEach((p) => b.extend(p)));
    map.resize(); map.fitBounds(b, { padding: big ? 110 : 44, maxZoom: 15, animate: false });
    const put = (t) => map.getSource('w')?.setData({ type: 'FeatureCollection', features: lines.map((l, i) => { const f = Math.min(Math.max(t * lines.length - i, 0), 1); return { type: 'Feature', properties: { k: l.k, c: l.c }, geometry: { type: 'LineString', coordinates: l.pts.slice(0, Math.max(2, Math.ceil(f * l.pts.length))) } }; }).filter((_, i) => t * lines.length > i) });
    if (onStop) {
      const all = [{ m: mark('', [hotel.lng, hotel.lat], '', 'Hotel'), s: 16, fixed: true }];
      store.dayView(day).stops.forEach((s) => all.push({ s: 36, m: mark('pt--num', [s.place.lng, s.place.lat], String(s.index + 1), `${s.index + 1}, ${s.place.name}`, () => onStop(s.index)) }));
      const fan = () => fanOut(map, all); map.on('move', fan); fan();
    } else {
      const l = ls[0], end = [l.to.lng, l.to.lat];
      mark('', [l.from.lng, l.from.lat]);
      const car = l.carAt && [l.carAt.lng, l.carAt.lat];
      if (!car || Math.hypot(car[0] - end[0], car[1] - end[1]) > 1e-4) mark('', end);
      if (car) mark('pt--car', car, CAR);
    }
    if (calm() || !window.gsap || onStop) put(1); else { const o = { t: 0 }; put(0.02); tween = gsap.to(o, { t: 1, duration: 0.7, ease: 'power2.out', onUpdate: () => put(o.t) }); }
  }
  return api;
}

// ---------- places and trip ----------
function places() {
  const t = state.trip, order = { must: 0, want: 1, maybe: 2 }, list = [...t.places].sort((a, b) => order[a.priority] - order[b.priority]);
  if (!t.places.length) return `<section class="first"><h1 class="big">What have you saved?</h1><form class="searching" role="search"><input class="field" type="search" aria-label="Name of a place" placeholder="Name of a place" autocomplete="off" enterkeyhint="search"><button class="btn">Find</button></form><div class="hits"></div><button class="link" data-do="add">Paste a whole list</button></section>`;
  return `<header class="saved-head"><h1 class="big">${t.places.length ? `${t.places.length} ${t.places.length === 1 ? 'place' : 'places'}` : 'No places yet'}</h1><div class="add"><button class="btn" data-do="add">Add places</button></div></header>
  <div class="wall">${list.map((p) => { const w = store.whereIs(p.id); return `<button class="${p.priority} ${photoFor(p) ? '' : 'bare'}" data-edit="${esc(p.id)}">${photoFor(p) ? `<figure>${img(p, 420)}</figure>` : ''}<span class="cap"><b>${esc(p.name)}</b><span>${PRIORITY[p.priority]}, ${span(p.duration)}.${w ? ` ${esc(weekday(w.day))} at ${time(w.begin)}.` : state.plan ? ' Did not fit.' : ''}</span></span></button>`; }).join('')}</div>`;
}
function trip() {
  const t = state.trip, u = (k, v) => `<button data-set="${k}">${esc(v)}</button>`;
  return `<section class="trip"><h1 class="says">Staying at ${u('hotel', t.hotel.name)}. ${u('dates', `${t.days} ${t.days === 1 ? 'day' : 'days'}`)} from ${u('dates', dateText(t, 0, { month: 'long', day: 'numeric' }))}. Out from ${u('hours', time(t.dayStart))} to ${u('hours', time(t.dayEnd))}. ${t.hasCar ? `${u('car', 'With a car')}, ${u('car', t.style === 'less' ? 'driving less' : 'the fastest way')}.` : `${u('car', 'Without a car')}.`}</h1>
  <div class="block">${t.hasCar ? '<button class="link" data-set="lots">Your own car parks</button>' : ''}<button class="link" data-set="credits">Photo credits</button><button class="link" data-set="remove">Delete this trip</button></div></section>`;
}

// ---------- full-screen questions ----------
let after = null;
function open(title, html, b) {
  sheet.className = view === 'days' ? '' : 'centre'; sheet.dataset.band = b || document.body.dataset.band;
  sheet.innerHTML = `<div class="sheet"><button class="link close" data-close>Close</button><h2 id="sheetTitle" tabindex="-1">${title}</h2>${html}</div>`;
  if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; $('#sheetTitle').focus({ preventScroll: true });
}
const close = () => sheet.close();
sheet.addEventListener('close', () => { if (sheet.open) return; after?.(); after = null; });
sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });

function ways(i) {
  const l = legAt(i), v = store.dayView(day), before = i ? v.stops[i - 1].legView.carAt?.label : 'the hotel';
  const to = l.to.id === 'home' ? 'the hotel' : into(l.to.name);
  let pick = l.chosen.mode;
  const max = Math.max(...l.options.map((o) => o.minutes)), scale = Math.min(3, (wide() ? 170 : 116) / max);
  const target = v.stops[i]?.place.fixedTime;
  const draw = () => {
    open(`To ${esc(to)}`, `<div class="ways" style="--scale:${scale}px">${l.options.map((o) => `<button class="way" data-way="${o.mode}" aria-pressed="${o.mode === pick}"><span class="mins ${o.minutes * scale < 56 ? 'short' : ''}" style="--m:${Math.round(o.minutes)}"><span>${Math.round(o.minutes)}<small> min</small></span></span><span><b>${say(o, l.to.id === 'home').replace(/,? (about )?\d+ min$/, '')}</b>${target != null ? `Leave at ${time(target - o.minutes)}. ` : ''}${state.trip.hasCar ? `Car ${o.mode === 'drive' || o.mode === 'fetch' ? 'comes with you' : `${o.mode === 'parkride' ? 'waits' : 'stays'} at ${esc(carAfter(o, l, state.trip, before))}`}.` : ''}${o.lot ? ` ${esc(o.lot.price)}.` : ''} <span data-after="${o.mode}"></span></span></button>`).join('')}</div><div class="acts acts--stay"><button class="btn" data-go ${pick === l.chosen.mode ? 'disabled' : ''}>${pick === l.chosen.mode ? 'This is the plan now' : `Go by ${nameOf(l.options.find((o) => o.mode === pick)).replace(/^(Drive|Walk|Park and ride|Transit|Go back for the car)$/, (x) => ({ Drive: 'car', Walk: 'foot', 'Park and ride': 'car, then train', Transit: 'transit', 'Go back for the car': 'car' }[x]))}`}</button>${v.held ? '<button class="link" data-back>Use the planner’s choice</button>' : ''}</div>`);
    $$('[data-way]', sheet).forEach((b) => { b.onclick = () => { pick = b.dataset.way; const y = sheet.scrollTop; draw(); sheet.scrollTop = y; $(`[data-way="${pick}"]`, sheet).focus(); }; });
    $('[data-go]', sheet).onclick = () => { remember(); store.chooseMode(day, l.key, pick); close(); };
    const undo = $('[data-back]', sheet); if (undo) undo.onclick = () => { remember(); store.releaseDay(day); close(); };
    sayAfter(sheet, store, day, l);
  };
  draw();
}
const remember = () => { const v = store.dayView(day); oldTimes = { y: scrollY, t: Object.fromEntries([...v.stops.map((s) => [`c${s.place.id}`, s.begin]), ['out', v.depart], ['home', v.home.arrive], ...[...v.stops.map((s) => s.legView), v.home.legView].map((l, i) => [`d${i}`, l.depart])]) }; };
function showChanges() {
  const o = oldTimes; oldTimes = null; if (!o) return; scrollTo(0, o.y);
  const v = store.dayView(day); if (!v?.home) return;
  const now = { ...Object.fromEntries(v.stops.map((s) => [`c${s.place.id}`, s.begin])), out: v.depart, home: v.home.arrive, ...Object.fromEntries([...v.stops.map((s) => s.legView), v.home.legView].map((l, i) => [`d${i}`, l.depart])) };
  for (const el of $$('[data-t]', app)) { const k = el.dataset.t; if (o.t[k] != null && now[k] != null && Math.round(o.t[k]) !== Math.round(now[k])) { rollTime(el, o.t[k], now[k], el.dataset.clock != null ? clock : time); el.classList.add('changed'); setTimeout(() => el.classList.remove('changed'), 3000); } }
}

function edit(id) {
  const p = state.trip.places.find((x) => x.id === id); if (!p) return;
  let mins = p.duration;
  open(esc(p.name), `<form class="sheet-form block" style="gap:32px"><fieldset class="block"><legend><h3>How much do you want to go?</h3></legend><div class="opts">${Object.entries(PRIORITY).map(([k, t]) => `<label><input type="radio" name="priority" value="${k}" ${p.priority === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
  <div class="block"><h3 id="len">How long?</h3><div class="stepper" role="group" aria-labelledby="len"><button type="button" data-min="-15" aria-label="15 minutes less">−</button><output aria-live="polite">${span(mins)}</output><button type="button" data-min="15" aria-label="15 minutes more">+</button></div></div>
  <div class="booked"><label><input type="checkbox" name="booked" ${p.fixedTime != null ? 'checked' : ''}>Booked for a time</label><input type="time" name="fixed" aria-label="Booked time" value="${toInput(p.fixedTime)}" ${p.fixedTime == null ? 'hidden' : ''}></div>
  <button type="button" class="link" data-more aria-expanded="false">Hours, parking and day</button><div class="more" hidden><label>Name<input class="field" name="name" value="${esc(p.name)}"></label>${moreFields(p, state.trip, (d) => dateText(state.trip, d))}</div>
  <p class="err" role="alert" hidden></p><div class="acts"><button class="btn">Save</button><button type="button" class="link" data-remove>Remove from trip</button></div><p class="quiet">${creditFor(p)}</p></form>`, 'morning');
  const f = $('form', sheet);
  f.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.min) { mins = Math.min(720, Math.max(15, mins + Number(b.dataset.min))); $('output', f).textContent = span(mins); }
    if (b.dataset.more != null) { const m = $('.more', f); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); }
    if (b.dataset.remove != null) { const undo = store.removePlace(id); close(); say2(`${p.name} removed`, 'Undo', undo); }
  };
  f.booked.onchange = () => { f.fixed.hidden = !f.booked.checked; if (f.booked.checked) f.fixed.focus(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const next = { ...p, name: f.elements.name.value.trim(), priority: f.priority.value, duration: mins, fixedTime: f.booked.checked ? fromInput(f.fixed.value) : null, ...readMore(f) };
    const bad = placeProblem(next) || (f.booked.checked && next.fixedTime == null ? 'Add the booked time.' : '');
    const er = $('.err', f); er.hidden = !bad; er.textContent = bad; if (bad) { er.scrollIntoView({ block: 'center' }); return; }
    store.updatePlace(id, next); close();
  };
}

function add(title = 'Add places') {
  open(title, `<form class="searching" role="search"><input class="field" type="search" aria-label="Place name" placeholder="Name of a place" autocomplete="off" enterkeyhint="search"><button class="btn">Find</button></form><div class="hits"></div><div class="block"><h3>Or paste a list</h3><textarea class="field" aria-label="Places, one per line" placeholder="One place per line, or full Google Maps links"></textarea><div><button class="btn" data-find>Find these places</button></div></div>`, 'morning');
  const extra = presetDay != null ? { day: presetDay } : {};
  searchBox($('form', sheet), $('.hits', sheet), { near: () => state.trip.hotel, row: (x) => `<b>${esc(x.name)}</b>${esc(shortAddress(x))}`, onPick: (x) => { store.addPlace(x, extra); say2(`${x.name} added`); $('.hits', sheet).innerHTML = ''; const i = $('input', sheet); i.value = ''; i.focus(); } });
  $('[data-find]', sheet).onclick = () => { const t = $('textarea', sheet).value; if (t.trim()) check(t, state.trip.hotel, (list) => { list.forEach((x) => store.addPlace(x, extra)); close(); say2(`${list.length} ${list.length === 1 ? 'place' : 'places'} added`); }); };
  after = () => { presetDay = null; };
}
function check(text, near, done) {
  const off = new Set(); let stop;
  open('Checking your list', '<div class="checks"></div><button class="btn" data-ok disabled>Add places</button>', 'morning');
  stop = importLines(text, near, (items) => {
    const box = $('.checks', sheet); if (!box) return;
    const good = items.filter((x) => x.match), bad = items.filter((x) => x.problem), wait = items.filter((x) => x.pending).length;
    box.innerHTML = `${wait ? `<p role="status">Looking up ${wait} more</p>` : ''}${good.map((x) => { const i = items.indexOf(x); return `<label><input type="checkbox" data-i="${i}" ${off.has(i) ? '' : 'checked'}><span><b>${esc(x.match.name)}</b>${esc(shortAddress(x.match))}</span></label>`; }).join('')}${bad.length ? `<h3 style="margin-top:24px">Not found</h3>${bad.map((x) => `<p><b>${esc(x.text)}</b><br>${esc(x.problem)}</p>`).join('')}` : ''}`;
    const ok = $('[data-ok]', sheet), count = () => { const n = good.filter((x) => !off.has(items.indexOf(x))).length; ok.disabled = !n || wait > 0; ok.textContent = wait ? 'Checking…' : `Add ${n} ${n === 1 ? 'place' : 'places'}`; }; count();
    box.onchange = (e) => { const i = Number(e.target.dataset.i); if (e.target.checked) off.delete(i); else off.add(i); count(); };
    ok.onclick = () => done(good.filter((x) => !off.has(items.indexOf(x))).map((x) => x.match));
  });
  after = () => stop?.();
}

function setting(k) {
  const t = state.trip;
  if (k === 'hotel') { open('Where are you staying?', '<form class="searching" role="search"><input class="field" type="search" aria-label="Hotel or address" placeholder="Hotel or address" autocomplete="off"><button class="btn">Find</button></form><div class="hits"></div>'); searchBox($('form', sheet), $('.hits', sheet), { row: (x) => `<b>${esc(x.name)}</b>${esc(shortAddress(x))}`, onPick: (x) => { store.updateTrip({ hotel: x }); close(); } }); }
  if (k === 'dates') { open('Which days?', `<form class="block"><label>First day<input type="date" name="s" required value="${t.startDate}"></label><h3 id="nd">How many days?</h3><div class="stepper" role="group" aria-labelledby="nd"><button type="button" data-n="-1" aria-label="One day fewer">−</button><output>${t.days}</output><button type="button" data-n="1" aria-label="One day more">+</button></div><div><button class="btn">Save</button></div></form>`); let n = t.days; const f = $('form', sheet); f.onclick = (e) => { const b = e.target.closest('[data-n]'); if (b) { n = Math.min(10, Math.max(1, n + Number(b.dataset.n))); $('output', f).textContent = n; } }; f.onsubmit = (e) => { e.preventDefault(); store.updateTrip({ startDate: f.s.value, days: n }); close(); }; }
  if (k === 'hours') { open('When are you out?', `<form class="block"><label>Start the day<input type="time" name="a" required value="${toInput(t.dayStart)}"></label><label>Be back by<input type="time" name="b" required value="${toInput(t.dayEnd)}"></label><p class="err" role="alert" hidden></p><div><button class="btn">Save</button></div></form>`); const f = $('form', sheet); f.onsubmit = (e) => { e.preventDefault(); const a = fromInput(f.a.value), b = fromInput(f.b.value); if (!(b - a >= 120)) { const x = $('.err', f); x.hidden = false; x.textContent = 'Leave at least two hours between the two.'; return; } store.updateTrip({ dayStart: a, dayEnd: b }); close(); }; }
  if (k === 'car') { open('Will you have a car?', '<div class="halves"><button data-c="fastest">Yes, fastest way</button><button data-c="less">Yes, but drive less<small>Park once and ride where it makes sense</small></button><button data-c="no">No car</button></div>'); $$('[data-c]', sheet).forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.c === (t.hasCar ? t.style : 'no'))); b.onclick = () => { store.updateTrip(b.dataset.c === 'no' ? { hasCar: false, legModes: {}, hold: {} } : { hasCar: true, style: b.dataset.c, legModes: {}, hold: {} }); close(); }; }); }
  if (k === 'lots') { open('Your own car parks', `<p>Add one you trust and the planner can use it for park and ride.</p>${(t.lots || []).map((l) => `<div class="acts"><b>${esc(l.name)}</b><button class="link" data-x="${esc(l.id)}">Remove</button></div>`).join('')}<form class="searching" role="search"><input class="field" type="search" aria-label="Car park" placeholder="Car park or address"><button class="btn">Find</button></form><div class="hits"></div>`); searchBox($('form', sheet), $('.hits', sheet), { near: () => t.hotel, row: (x) => `<b>${esc(x.name)}</b>${esc(shortAddress(x))}`, onPick: (x) => { store.addLot(x); setting('lots'); } }); $$('[data-x]', sheet).forEach((b) => { b.onclick = () => { store.removeLot(b.dataset.x); setting('lots'); }; }); }
  if (k === 'credits') open('Photo credits', creditList(t));
  if (k === 'remove') { open('Delete this trip?', '<p>All its places and days go with it. This cannot be undone.</p><div class="acts"><button class="btn" data-yes>Delete trip</button><button class="link" data-close>Keep it</button></div>'); $('[data-yes]', sheet).onclick = () => { close(); draft.step = 0; Object.assign(draft, { hotel: null, start: null, days: 0, hasCar: null }); store.reset(); }; }
}
function room(id) {
  const u = store.unplaced().find((x) => x.place.id === id), t = state.trip; if (!u) return;
  open(`Make room for ${esc(u.place.name)}`, `<p>${esc(u.reason)}</p><div class="halves">${u.place.duration > 30 ? `<button data-r="short">Stay ${span(Math.max(30, u.place.duration - 30))}<small>instead of ${span(u.place.duration)}</small></button>` : ''}${t.days < 10 ? '<button data-r="day">Add a day</button>' : ''}<button data-r="edit">Change the stop</button></div>`);
  $$('[data-r]', sheet).forEach((b) => { b.onclick = () => { if (b.dataset.r === 'edit') { edit(id); return; } if (b.dataset.r === 'short') store.updatePlace(id, { duration: Math.max(30, u.place.duration - 30) }); else store.updateTrip({ days: t.days + 1 }); close(); }; });
}
function dayMap() {
  open(esc(weekday(day)), '<div class="strip" style="display:block;height:62vh"></div>', 'morning');
  const v = store.dayView(day), m = drawMap($('.strip', sheet), [...v.stops.map((s) => s.legView), v.home.legView], true, (i) => { close(); jump(`s${i}`); });
  after = () => { m?.remove(); maps = maps.filter((x) => x !== m); };
}
let toastTimer;
function say2(text, label, act) { toast.innerHTML = `<span>${esc(text)}</span>${label ? `<button>${label}</button>` : ''}`; toast.className = 'on'; if (act) $('button', toast).onclick = () => { act(); toast.className = ''; }; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.className = ''; }, label ? 9000 : 4000); }
const jump = (id) => { const el = document.getElementById(id); el?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); };
const setDay = (d) => { if (d < 0 || d >= state.trip.days) return; day = d; render(); scrollTo(0, 0); $('.days [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); };

app.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.view) { view = d.view; render(); scrollTo(0, 0); }
  else if (d.day) setDay(Number(d.day));
  else if (d.jump) jump(d.jump);
  else if (d.edit) edit(d.edit);
  else if (d.ways) ways(Number(d.ways));
  else if (d.set) setting(d.set);
  else if (d.room) room(d.room);
  else if (d.month) { month = new Date(month.getFullYear(), month.getMonth() + Number(d.month), 1, 12); make(); }
  else if (d.date) { pickDate(d.date); make(); $(`[data-date="${d.date}"]`)?.focus(); }
  else if (d.car) { if (d.car === 'yes') { draft.hasCar = true; make(); } else { draft.hasCar = d.car !== 'no'; draft.style = d.car === 'less' ? 'less' : 'fastest'; go(4); } }
  else if (d.do === 'begin') go(1);
  else if (d.do === 'back') go(draft.step - 1);
  else if (d.do === 'dates') go(3);
  else if (d.do === 'example') { view = 'days'; day = 0; store.loadExample(); }
  else if (d.do === 'skip') finish();
  else if (d.do === 'find') { const t = $('textarea', app).value; if (t.trim()) check(t, draft.hotel, (l) => { close(); finish(l); }); else $('textarea', app).focus(); }
  else if (d.do === 'add') add();
  else if (d.do === 'addDay') { presetDay = day; add(`Add to ${weekday(day)}`); }
  else if (d.do === 'map') dayMap();
  else if (d.do === 'retry') store.retry();
  else if (d.do === 'release') { remember(); store.releaseDay(day); }
});
addEventListener('keydown', (e) => { if (view === 'days' && state.trip && !sheet.open && !e.target.matches('input,textarea,select')) { if (e.key === 'ArrowRight') setDay(day + 1); if (e.key === 'ArrowLeft') setDay(day - 1); } });
let t0 = null;
app.addEventListener('touchstart', (e) => { t0 = e.touches.length === 1 && !e.target.closest('.days') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
app.addEventListener('touchend', (e) => { if (!t0 || view !== 'days' || !state.trip) return; const dx = e.changedTouches[0].clientX - t0[0], dy = e.changedTouches[0].clientY - t0[1]; if (Math.abs(dx) > 70 && Math.abs(dx) > 2.2 * Math.abs(dy)) setDay(day + (dx < 0 ? 1 : -1)); }, { passive: true });
let wasWide = wide(); addEventListener('resize', () => { if (wide() !== wasWide) { wasWide = wide(); render(); } });

store.subscribe((s, what) => {
  if (what === 'trip' && s.planning && s.plan) return; // keep the old day on screen until the new one is ready
  if (what === 'photos' && sheet.open) return;
  const y = scrollY; render(); if (what === 'photos') scrollTo(0, y); showChanges(); if (s.notice) say2(s.notice);
});
if (state.trip) store.start(); else make();
