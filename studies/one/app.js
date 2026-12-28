// One trip, one set of five places to be, one bar per day. Collecting, planning and going are the same bars opened to different depths.
import { store } from './store.js';
import { $, $$, esc, time, span, state, calm, phone, ICON, dayName, dayDate, dayShort, dayLong, plural, wayText, thenText, offerTip, thumb, picture, hasPhoto, bar, paint, wireSheet, closeSheet, route, go, readRoute, change, toast, hush, list, PACE } from './ui.js';
import { clock, ampm, dateOf, localIso, directionsUrl } from '../shared/core.js';
import { timeline, partAt, into, lineBadge } from '../shared/kit.js';
import { PACES } from './balance.js';
import { createMap } from './map.js';
import { openPlace, openMove, openLeg, openAdd, openTrip, openLoad } from './sheets.js';
import { startScreen } from './start.js';
import { wireDrag, carrying } from './drag.js';

const view = $('#view'), top = $('#top'), nav = $('#nav');
/** The whole day fits the window when it can, and never gets too small to read. */
const scaleFor = () => Math.min(innerWidth < 941 ? 76 : 66, Math.max(innerWidth < 941 ? 76 : innerWidth < 1101 ? 56 : 50, (innerHeight - 200) / ((state.trip.dayEnd - state.trip.dayStart) / 60)));
let HOUR = 60; const y = (m) => ((m - state.trip.dayStart) / 60) * HOUR;
let built = '', late = null;

// ================= top bar and the five places to be =================
function chrome() {
  const t = state.trip; nav.hidden = top.hidden = false;
  paint(top, `<p class="trip-name">${esc(t.name || 'Your trip')}</p><button class="text" data-do="trip">Trip</button>`);
  const cur = (yes) => (yes ? 'aria-current="page"' : '');
  if (nav.dataset.days !== `${t.days}`) { nav.dataset.days = t.days; nav.style.setProperty('--days', t.days); nav.innerHTML = `<div class="nav-a"></div><div class="nav-b"></div><div class="nav-days"><div class="nav-in">${Array.from({ length: t.days }, (_, d) => `<div data-cell="${d}"></div>`).join('')}</div></div>`; $('.nav-days', nav).onscroll = (e) => sync(e.target); }
  paint($('.nav-a', nav), `<a href="#places" ${cur(route.name === 'places')}><span>Places</span><small>${t.places.length}</small></a>`);
  paint($('.nav-b', nav), `<a href="#days" ${cur(route.name === 'days')}><span>All days</span></a>`);
  for (let d = 0; d < t.days; d++) paint($(`[data-cell="${d}"]`, nav), `<a href="#day/${d + 1}" data-to="${d}" ${cur(route.name === 'day' && route.day === d)} aria-label="${esc(dayLong(d))}"><span class="short">${esc(dayShort(d))}</span><span class="long">${esc(dayLong(d))}</span>${bar(d)}</a>`);
  nav.classList.toggle('is-planning', !state.plan && state.planning);
}
const sync = (from) => { for (const el of [$('.nav-days', nav), $('.cols', view)]) if (el && el !== from && Math.abs(el.scrollLeft - from.scrollLeft) > 1) el.scrollLeft = from.scrollLeft; };

// ================= places =================
const status = (p) => { const at = store.whereIs(p.id); return `${span(p.duration)}, ${at ? `${dayName(at.day)} ${time(at.begin)}` : state.planning && !state.plan ? 'being planned' : 'not in a day yet'}`; };
const tile = (p, cls, w) => `<button class="tile ${cls}" data-place="${p.id}"><span class="pic ${hasPhoto(p) ? '' : 'pic--name'}">${picture(p, w) || `<b>${esc(p.name)}</b>`}</span><span class="tile-words"><strong ${hasPhoto(p) ? '' : 'class="sr"'}>${esc(p.name)}</strong><span>${esc(status(p))}</span></span></button>`;
const row = (p) => `<button class="saved" data-place="${p.id}">${thumb(p)}<span><strong>${esc(p.name)}</strong><span>${esc(status(p))}</span></span></button>`;
function placesScreen() {
  const all = state.trip.places, of = (k) => all.filter((p) => p.priority === k), must = of('must'), want = of('want'), maybe = of('maybe');
  if (!all.length) { paint(view, '<div class="page empty"><h1>No places yet</h1><button class="btn" data-do="add">Add places</button></div>'); return; }
  const lead = must.map((p, i) => { const k = i % 3, left = must.length - (i - k); return tile(p, k === 0 ? (left === 1 ? 'lead lead--alone' : left === 2 ? 'lead lead--half' : 'lead') : left === 2 ? 'pair pair--half' : 'pair', k ? 440 : 900); }).join('');
  paint(view, `<div class="page"><div class="page-head"><h1>${plural(all.length, 'place')}</h1><button class="btn" data-do="add">Add places</button></div>
    ${must.length ? `<h2>Must visit</h2><div class="gallery">${lead}</div>` : ''}${want.length ? `<h2>Would like to</h2><div class="gallery gallery--even">${want.map((p) => tile(p, 'pair', 440)).join('')}</div>` : ''}${maybe.length ? `<h2>If there is time</h2><div class="rows">${maybe.map(row).join('')}</div>` : ''}</div>`);
}

// ================= a day as rows: phone, and the list beside the map =================
const home = (v) => (v?.home ? `${plural(v.stops.length, 'stop')}, home ${time(v.home.arrive)}` : 'Nothing planned');
const over = (d) => { const l = store.load(d), p = PACES[state.trip.pace] || PACES.steady; return l.effort > p.hours + 0.25 || l.stops > p.stops ? `Fuller than ${(PACE[state.trip.pace] || 'Steady').toLowerCase()}` : ''; };
function rows(d, big = false) {
  const v = store.dayView(d); if (!v?.home) return `<div class="nothing"><p>${state.planning && !state.plan ? `Planning ${plural(state.trip.days, 'day')}` : 'Nothing planned'}</p>${state.plan ? `<button class="btn btn--line" data-add="${d}">Add a place</button>` : ''}</div>`;
  const parts = timeline(v, state.trip), out = [];
  const hop = (l, i) => `<button class="hop" data-leg="${d}:${i}"><span>${esc(wayText(l.chosen))}</span></button>`;
  const free = (a, b) => (b - a >= 45 ? `<div class="free"><span>Free, ${span(b - a)}</span><button class="text" data-add="${d}">Add a place</button></div>` : '');
  if (big) out.push(`<p class="edge">Leave the hotel <time data-time="out${d}">${time(v.depart)}</time></p>`);
  v.stops.forEach((s, i) => {
    const p = s.place, gap = parts.find((x) => x.kind === 'free' && x.next === s && i > 0), wait = parts.find((x) => x.kind === 'wait' && x.stop === s);
    if (gap) out.push(free(gap.a, gap.b)); out.push(hop(s.legView, i)); if (wait) out.push(free(wait.a, wait.b));
    out.push(`<div class="stop ${p.fixedTime != null ? 'stop--booked' : ''}" data-stop="${p.id}" data-carry="${p.id}"><button class="stop-open" data-place="${p.id}"><time data-time="${p.id}">${clock(s.begin)}<small> ${ampm(s.begin)}</small></time>${thumb(p, i + 1)}<span class="stop-words"><strong>${esc(p.name)}</strong>${big || p.fixedTime != null ? `<span>${p.fixedTime != null ? 'Booked. ' : ''}Until ${time(s.end)}</span>` : ''}</span></button><button class="icon grip" data-move="${p.id}" aria-label="Move ${esc(p.name)}">${ICON.grip}</button></div>`);
  });
  out.push(hop(v.home.legView, v.stops.length)); if (big) out.push(`<p class="edge">Back at the hotel <time data-time="in${d}">${time(v.home.arrive)}</time></p>`); if (state.trip.dayEnd - v.home.arrive >= 120) out.push(free(v.home.arrive, state.trip.dayEnd));
  return out.join('');
}
function daySection(d) {
  const v = store.dayView(d), more = v?.home && over(d);
  return `<div class="day-head"><h2><a href="#day/${d + 1}">${esc(dayLong(d))}</a></h2><button class="text text--plain" data-load="${d}">${esc(home(v))}</button></div>${bar(d, { cls: 'bar--mid' })}${more ? `<p class="fuller">${more}</p>` : ''}<div class="rows-day" data-run="${d}">${rows(d)}</div>`;
}

// ================= a day to scale: tablet and desk =================
function column(d) {
  const t = state.trip, v = store.dayView(d), tall = y(t.dayEnd);
  const head = `<div class="col-head"><button class="text text--plain" data-load="${d}">${esc(home(v))}</button>${v?.home && over(d) ? `<span class="fuller">${over(d)}</span>` : ''}</div>`;
  if (!v?.home) return `${head}<div class="run" data-run="${d}" style="height:${tall}px"><div class="gap" style="top:0;height:${tall}px"><span>${state.plan ? 'Nothing planned' : 'Planning'}</span>${state.plan ? `<button class="text" data-add="${d}">Add a place</button>` : ''}</div></div>`;
  const parts = timeline(v, t), out = [], gap = (a, b, words, add = true) => out.push(`<div class="gap" style="top:${y(a)}px;height:${y(b) - y(a)}px"><span>${words}</span>${add ? `<button class="text" data-add="${d}">Add a place</button>` : ''}</div>`);
  for (const p of parts) if ((p.kind === 'free' || p.kind === 'wait') && p.b - p.a >= 45) { if (p === parts[0]) gap(p.a, p.b, `Free until ${time(p.b)}`, p.b - p.a >= 90); else gap(p.a, p.b, `Free, ${span(p.b - p.a)}`); }
  let floor = -9;
  v.stops.forEach((s) => {
    const p = s.place, at = Math.max(y(s.begin), floor), h = Math.max(34, (p.duration / 60) * HOUR - 2); floor = at + h + 2;
    out.push(`<div class="block ${p.fixedTime != null ? 'block--booked' : ''} ${h < (innerWidth < 941 ? 80 : 52) ? 'block--short' : ''} ${innerWidth < 941 && h < 80 && p.name.length > 15 ? 'block--name' : ''} ${h < 39.5 ? 'block--line' : ''}" data-stop="${p.id}" data-carry="${p.id}" style="top:${at.toFixed(1)}px;height:${h.toFixed(1)}px"><button class="block-open" data-place="${p.id}">${h >= 52 ? thumb(p, s.index + 1) : ''}<span class="block-words"><strong>${esc(p.name)}</strong><span>${p.fixedTime != null ? 'Booked, ' : ''}<time data-time="${p.id}">${time(s.begin)}</time>${h >= 52 ? `<span class="until"> to ${time(s.end)}</span>` : ''}</span></span></button><button class="icon grip" data-move="${p.id}" aria-label="Move ${esc(p.name)}">${ICON.grip}</button><span class="pull" data-pull="${p.id}" aria-hidden="true"></span></div>`);
  });
  [...v.stops.map((s) => s.legView), v.home.legView].forEach((l, i) => out.push(`<button class="hop" data-leg="${d}:${i}" style="top:${((y(l.depart) + y(l.arrive)) / 2).toFixed(1)}px">${esc(wayText(l.chosen, true))}</button>`));
  out.push(`<p class="home" style="top:${y(v.home.arrive).toFixed(1)}px">Home <time data-time="in${d}">${time(v.home.arrive)}</time></p>`);
  if (t.dayEnd - v.home.arrive >= 120) out.push(`<div class="gap" style="top:${(y(v.home.arrive) + 22).toFixed(1)}px;height:${(tall - y(v.home.arrive) - 22).toFixed(1)}px"><span>Free, ${span(t.dayEnd - v.home.arrive)}</span><button class="text" data-add="${d}">Add a place</button></div>`);
  const cars = []; for (const p of parts) { if (!p.car || p.kind === 'park') continue; const c = cars.at(-1); if (c && c.label === p.carLabel && p.a - c.b < 1) c.b = p.b; else cars.push({ a: p.a, b: p.b, label: p.carLabel }); }
  for (const c of cars) if (c.b - c.a > 12) out.push(`<span class="car-lane" title="Car at ${esc(c.label)}" style="top:${y(c.a).toFixed(1)}px;height:${(y(c.b) - y(c.a)).toFixed(1)}px">${ICON.car}<span class="sr">Car at ${esc(c.label)}, ${time(c.a)} to ${time(c.b)}</span></span>`);
  return `${head}<div class="run" data-run="${d}" style="height:${tall}px">${out.join('')}</div>`;
}
const hours = () => { const t = state.trip; let out = ''; for (let m = Math.ceil(t.dayStart / 60) * 60; m <= t.dayEnd; m += 60) out += `<span style="top:${y(m)}px">${(m / 60) % 12 || 12} ${m % 1440 < 720 ? 'am' : 'pm'}</span>`; return out; };

function tip() {
  const s = state.tips[0]; if (!s) return '';
  const A = dayName(s.from), B = dayName(s.to), names = s.ids.map((id) => into(store.wants(id).name)), fixed = state.plan.days[s.to].stops.find((x) => x.place.fixedTime != null)?.place;
  const h = (l) => span(Math.round((l.visits + l.travel) / 15) * 15);
  const small = (d, load, then) => `<div><span>${then ? 'After' : 'Now'}</span>${bar(d, { view: then || null, cls: 'bar--mid' })}<span>${plural(load.stops, 'stop')}, ${h(load)}</span></div>`;
  return `<section class="tip"><div class="tip-words"><h2>${A} is full. ${B} has room.</h2><p>Move ${esc(list(names))} to ${B}. ${s.travelChange < -1 ? `Travel: ${-s.travelChange} min less.` : s.travelChange > 1 ? `Travel: ${s.travelChange} min more.` : 'Travel stays the same.'}${fixed ? ` ${esc(fixed.name)} stays at ${time(fixed.fixedTime)}.` : ''}</p></div>
    <div class="tip-bars">${[[s.from, A, 'from'], [s.to, B, 'to']].map(([d, n, k]) => `<div class="tip-day"><h3>${n}</h3>${small(d, s.before[k])}${small(d, s.after[k], s.views[d])}</div>`).join('')}</div>
    <div class="acts"><button class="btn" data-tip="yes">${s.ids.length === 1 ? 'Move it' : s.ids.length === 2 ? 'Move both' : `Move all ${s.ids.length}`}</button><button class="btn btn--line" data-tip="no">Not now</button></div></section>`;
}
const leftOver = () => { const u = store.unplaced(); return u.length ? `<section class="left"><h2>Did not fit</h2>${u.map((x) => `<div class="left-row" data-carry="${x.place.id}">${thumb(x.place)}<div><strong>${esc(x.place.name)}</strong><p>${esc(x.reason)}</p></div><button class="btn btn--line" data-place="${x.place.id}">Change</button></div>`).join('')}</section>` : ''; };
const failed = () => (state.error ? '<section class="left"><h2>The plan could not be made</h2><p>Your places are saved.</p><button class="btn" data-do="retry">Try again</button></section>' : '');

/** Blocks that changed place slide there together; everything else holds still. */
function repaintDay(el, html) {
  if (el.painted === html) return; const quiet = calm() || !window.gsap || !el.painted;
  const was = Object.fromEntries($$('[data-stop]', el).map((x) => [x.dataset.stop, x.getBoundingClientRect().top + scrollY])), times = Object.fromEntries($$('[data-time]', el).map((x) => [x.dataset.time, x.textContent]));
  const had = el.painted; paint(el, html); if (!had) return;
  $$('[data-time]', el).forEach((x) => { if (times[x.dataset.time] && times[x.dataset.time] !== x.textContent) { x.classList.add('is-new'); setTimeout(() => x.classList.remove('is-new'), 2000); } });
  if (quiet) return; const moved = $$('[data-stop]', el).map((x) => [x, was[x.dataset.stop] == null ? 0 : was[x.dataset.stop] - x.getBoundingClientRect().top - scrollY]).filter(([, dy]) => Math.abs(dy) > 1);
  if (moved.length > 6) el.animate([{ opacity: 0.3 }, { opacity: 1 }], 160); else moved.forEach(([x, dy]) => gsap.fromTo(x, { y: dy }, { y: 0, duration: 0.2, ease: 'power2.out', clearProps: 'transform' }));
}
const unsure = (d) => { const n = (state.plan?.days[d]?.stops || []).map((s) => s.place).filter((p) => p.open == null && p.close == null && p.fixedTime == null).map((p) => into(p.name)); return n.length ? ` Opening hours not known: ${esc(list(n))}.` : ''; };
function daysScreen(fresh) {
  HOUR = scaleFor();
  const t = state.trip, n = Array.from({ length: t.days }, (_, d) => d);
  if (fresh) {
    view.innerHTML = phone() ? `<div class="page page--days"><h1>All days</h1><div id="tip"></div><div id="left"></div>${n.map((d) => `<section class="day" data-day="${d}"></section>`).join('')}<p class="foot">Travel times are estimates.</p></div>`
      : `<h1 class="sr">All days</h1><div class="board" style="--days:${t.days}"><aside id="tray"></aside><div class="hours"><div class="hours-in"></div></div><div class="board-main"><div id="tip"></div><div id="left"></div><div class="cols"><div class="cols-in">${n.map((d) => `<section class="col" data-day="${d}"></section>`).join('')}</div></div><p class="foot">Travel times are estimates. The violet line shows where the car stays parked.</p></div></div>`;
    const c = $('.cols', view); if (c) { c.onscroll = () => sync(c); sync($('.nav-days', nav)); }
  }
  const held = scrollY > 40 ? $$('[data-stop]', view).find((x) => x.getBoundingClientRect().bottom > 80) : null, was = held?.getBoundingClientRect().top;
  paint($('#tip', view), tip()); paint($('#left', view), failed() + leftOver()); if (held) { const by = held.getBoundingClientRect().top - was; if (by) scrollBy({ top: by, behavior: 'instant' }); }
  n.forEach((d) => { const el = $(`[data-day="${d}"]`, view); repaintDay(el, phone() ? daySection(d) : column(d)); });
  if (!phone()) { paint($('.hours-in', view), hours()); const c = $('.cols', view), top0 = c.offsetTop; $('.hours', view).style.paddingTop = `${top0 + 44}px`; paint($('#tray', view), `<div class="tray-head"><button class="btn btn--line" data-do="add">Add places</button></div>${t.places.map((p) => `<div class="tray-row" data-carry="${p.id}">${row(p)}</div>`).join('')}`); }
}

// ================= one day: the list, the map, and the day played through =================
let followed = false, map = null, now = 0, tween = null, live = false, cur = null, dv = null, parts = [], tall = false;
const today = () => { const t = state.trip, iso = localIso(new Date()); for (let d = 0; d < t.days; d++) if (localIso(dateOf(t, d)) === iso) return d; return -1; };
const minuteNow = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
const follow = () => { if (!followed) { followed = true; cur = null; } };
const stopPlay = () => { tween?.kill(); tween = null; };
function dayScreen(fresh) {
  const d = route.day, t = state.trip, other = dayScreen.day !== d; dayScreen.day = d;
  if (fresh) {
    map?.remove(); map = null; tall = false;
    view.innerHTML = '<div class="one"><div class="one-list"><div id="one-head"></div><div id="list"></div></div><div class="one-go"><div id="map" class="map"></div><section id="go" aria-label="The day, minute by minute"><button class="handle" data-do="tall" aria-label="Show the whole day"></button><div id="go-now"></div><div id="scrub"></div><div id="go-more"></div><div id="go-list"></div></section></div></div>';
  }
  $('.one', view).classList.toggle('is-map', route.map); document.body.classList.toggle('on-map', route.map && phone());
  dv = store.dayView(d); parts = timeline(dv, t);
  paint($('#one-head'), `<div class="page-head"><div><h1>${esc(dayName(d))}</h1><p class="quiet">${esc(dayDate(d))}. ${esc(home(dv))}.</p></div><a class="btn btn--line only-phone" href="#day/${d + 1}/map">Map</a></div>${dv?.home ? `<a class="only-phone" href="#day/${d + 1}/map" aria-label="Play ${esc(dayName(d))} on the map">${bar(d, { cls: 'bar--big', numbers: true })}</a>` : ''}`);
  const l = $('#list'); if (other) l.painted = null; repaintDay(l, `<div data-run="${d}" data-day="${d}">${rows(d, true)}</div><p class="foot">Travel times are estimates.${unsure(d)}</p>`);
  $('.one-go', view).hidden = !dv?.home; if (!dv?.home) return;
  if (other || fresh) { stopPlay(); followed = false; live = today() === d; now = live ? minuteNow() : dv.depart; }
  now = Math.min(Math.max(now, t.dayStart), Math.max(t.dayEnd, dv.home.arrive));
  if (!phone() || route.map) {
    if (!map) map = createMap($('#map'), { onStop: (i) => { stopPlay(); live = false; seek(dv.stops[i].begin); }, pad: () => (phone() ? { top: 88, left: 56, right: 64, bottom: 64 } : 88) });
    map.resize(); map.show({ hotel: { ...t.hotel, id: 'home' }, stops: dv.stops, legs: [...dv.stops.map((s) => s.legView), dv.home.legView] }, other || fresh);
  }
  const a = t.dayStart, b = t.dayEnd; paint($('#scrub'), `<div class="scrub" role="slider" tabindex="0" aria-label="Time of day" aria-valuemin="${a}" aria-valuemax="${b}">${bar(d, { cls: 'bar--big', numbers: true })}<span class="head"></span></div><div class="scrub-ends"><span>${time(a)}</span><span>${time(b)}</span></div>`);
  cur = null; seek(now);
}
const VERB = { drive: 'Driving', walk: 'Walking', park: 'Parking' };
function nowText(p) {
  const l = p.leg, to = l && (l.to.id === 'home' ? 'the hotel' : into(l.to.name)), next = (i) => (i < dv.stops.length ? dv.stops[i].legView : dv.home.legView), dir = (s) => ({ url: s.url || directionsUrl(l.from, l.to, 'drive'), text: `${{ drive: 'Drive', walk: 'Walk', transit: 'Ride' }[s.kind]} in Google Maps` });
  const first = (g) => g.chosen.steps.find((s) => s.kind !== 'park');
  if (now >= dv.home.arrive) return { title: 'Back at the hotel', text: `Since ${time(dv.home.arrive)}.`, leg: dv.stops.length };
  if (p.kind === 'visit') { const g = next(p.stop.index + 1); return { title: `At ${into(p.stop.place.name)}`, text: `Until ${time(p.b)}. ${thenText(g.chosen, g.to.id === 'home' ? 'the hotel' : into(g.to.name))}`, leg: p.stop.index + 1, link: first(g) }; }
  if (p.kind === 'free' || p.kind === 'wait') { const s = p.next || p.stop, g = s ? s.legView : dv.home.legView, before = p === parts[0]; return { title: before ? 'At the hotel' : 'Free time', text: p.kind === 'wait' ? `${s.place.name} starts at ${time(s.begin)}.` : `Leave for ${g.to.id === 'home' ? 'the hotel' : into(g.to.name)} at ${time(p.b)}.`, leg: s ? s.index : dv.stops.length, link: p.kind === 'wait' ? null : first(g) }; }
  const s = p.step, k = l.chosen.steps.indexOf(s), rest = l.chosen.steps[k + 1];
  const title = p.kind === 'transit' ? (s.lines.length ? `On the ${list(s.lines.map((x) => x.id))} ${s.lines.length > 1 ? 'Lines' : 'Line'} to ${s.toName === 'the hotel' ? 'the hotel' : esc(s.toName)}` : `Riding to ${to}`) : p.kind === 'park' ? `Parking at ${s.atName}` : `${VERB[p.kind]} to ${s.to?.id === 'home' ? 'the hotel' : s.to?.id === l.to.id ? to : s.toName}`;
  return { title, text: `${s.board ? `${s.board} to ${s.alight}. ` : ''}Arrive ${time(l.arrive)}.${rest?.kind === 'park' ? ` Allow ${Math.round(rest.minutes)} min to park.` : ''}`, leg: p.legIndex, link: p.kind === 'park' ? l.chosen.steps[k + 1] || null : s, moving: true };
}
function seek(m) {
  now = m; if (!dv?.home) return; const t = state.trip, p = partAt(parts, now), head = $('.head', view), bars = $('.scrub', view); if (!p || !head) return;
  head.style.transform = `translateX(${(((now - t.dayStart) / (t.dayEnd - t.dayStart)) * bars.clientWidth).toFixed(1)}px)`; bars.setAttribute('aria-valuenow', Math.round(now)); bars.setAttribute('aria-valuetext', time(now));
  const key = `${p.a}|${now >= dv.home.arrive}|${Boolean(tween)}|${live}|${route.day}`;
  if (cur !== key) {
    cur = key; const w = nowText(p), car = !t.hasCar ? '' : p.car ? `Car at ${p.carLabel}` : 'You have the car'; w.link &&= { url: w.link.url, text: { drive: 'Drive', walk: 'Walk', transit: 'Ride' }[w.link.kind] };
    paint($('#go-now'), `<p class="clock"><span id="clock"></span><span class="tag">${live ? 'Now' : ''}</span></p><h2>${w.title}</h2><p>${esc(w.text)}</p>${w.link ? `<a class="btn" href="${esc(w.link.url)}" target="_blank" rel="noopener">${w.link.text} in Google Maps</a>` : ''}`);
    paint($('#go-more'), `<div class="acts">${calm() ? '' : `<button class="btn btn--line" data-do="play">${tween ? ICON.pause : ICON.play}<span>${tween ? 'Pause' : 'Play the day'}</span></button>`}${calm() ? '<button class="btn btn--line" data-do="prev">Previous</button><button class="btn btn--line" data-do="next">Next</button>' : ''}<button class="text" data-leg="${route.day}:${w.leg}">Other ways</button>${today() === route.day && !live ? '<button class="text" data-do="live">Back to now</button>' : ''}</div>${car ? `<p class="car-line">${ICON.car}<span>${esc(car)}</span></p>` : ''}`);
    const done = dv.stops.filter((s) => s.end <= now).length - 1; const held = p.car ? { id: carId(p), lng: p.car[0], lat: p.car[1] } : lastCar(p);
    map?.now({ at: p.kind === 'visit' ? p.stop.index : -1, leg: w.moving ? w.leg : -1, done, whole: followed && (now >= dv.home.arrive || p.a < dv.stops[0].begin || p.legIndex === dv.stops.length), carAt: t.hasCar ? held : null, carText: car });
  }
  const c = $('#clock'); if (c) c.textContent = time(now);
}
const near = (a, b) => Math.abs(a.lng - b[0]) < 1e-6 && Math.abs(a.lat - b[1]) < 1e-6;
const carId = (p) => { const spots = [{ ...state.trip.hotel, id: 'home' }, ...dv.stops.map((s) => s.place), ...dv.stops.map((s) => s.legView.chosen.lot).filter(Boolean)]; return spots.find((x) => near(x, p.car))?.id || 'home'; };
/** While driving, the car stays drawn where it was last parked: it is never placed along a line. */
const lastCar = (p) => { const i = parts.indexOf(p); for (let k = i; k >= 0; k--) if (parts[k].car) return { id: carId(parts[k]), lng: parts[k].car[0], lat: parts[k].car[1] }; return null; };
function play() {
  hush(); if (calm()) { jump(1); return; }
  if (tween) { stopPlay(); cur = null; seek(now); return; }
  live = false; followed = true; const end = dv.home.arrive, from = now >= end - 1 ? dv.depart : Math.max(now, dv.depart), o = { m: from };
  if (!window.gsap) return; tween = gsap.to(o, { m: end, duration: Math.max(3, 18 * ((end - from) / (end - dv.depart))), ease: 'none', onUpdate: () => seek(o.m), onComplete: () => { tween = null; cur = null; seek(end); } }); cur = null; seek(from);
}
const jump = (by) => { follow();  const marks = [dv.depart, ...dv.stops.map((s) => s.begin), dv.home.arrive]; seek(by > 0 ? marks.find((m) => m > now + 0.5) ?? marks.at(-1) : [...marks].reverse().find((m) => m < now - 0.5) ?? marks[0]); };

// ================= drawing =================
function render(why = '') {
  if (carrying()) { late = why || 'late'; return; }
  document.title = state.trip?.name ? `${state.trip.name}, trip planner` : 'Trip planner';
  if (!state.trip) { nav.hidden = top.hidden = true; document.body.classList.remove('on-map'); map?.remove(); map = null; if (built !== 'start') { built = 'start'; view.painted = null; startScreen(view); } return; }
  if (built === 'start') { built = ''; if (!location.hash) history.replaceState(null, '', '#days'); readRoute(); }
  chrome(); const key = route.name === 'places' ? 'places' : `${route.name}|${phone()}|${state.trip.days}`, fresh = built !== key;
  if (fresh) { if (built.startsWith('day|')) { stopPlay(); map?.remove(); map = null; dayScreen.day = null; document.body.classList.remove('on-map'); } view.painted = null; view.innerHTML = ''; built = key; }
  ({ places: placesScreen, days: daysScreen, day: dayScreen })[route.name](fresh);
  if (fresh && why === 'route') scrollTo(0, 0);
}
addEventListener('photos-missing', () => { if (state.trip) render(); });
store.subscribe((what, { why } = {}) => {
  if (what === 'tips' && state.tips.length) setTimeout(() => { const r = $('.tip', view)?.getBoundingClientRect(); if (!r || r.bottom < 80 || r.top > innerHeight - 120) offerTip(); }, 150);
  if (what === 'trip') { if (!state.plan) render(why); clearTimeout(late0); late0 = setTimeout(() => state.planning && document.body.classList.add('is-working'), 300); return; }
  clearTimeout(late0); document.body.classList.remove('is-working'); render(why);
});
let late0 = 0;
export const flush = () => { if (late != null) { late = null; render(); } };
flush.force = () => render();

// ================= every tap =================
addEventListener('hashchange', () => { if (!state.trip) return; const was = `${route.name}${route.day}${route.map}`; if (!readRoute()) return; closeSheet(); hush(); render('route'); if (`${route.name}${route.day}${route.map}` !== was && !carrying()) scrollTo(0, 0); });
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button, a'); if (!b || b.closest('#sheet') || !state.trip) return; const x = b.dataset;
  if (x.place) return openPlace(x.place); if (x.move) return openMove(x.move); if (x.add) return openAdd(Number(x.add)); if (x.load) return openLoad(Number(x.load));
  if (x.leg) { const [d, i] = x.leg.split(':').map(Number); stopPlay(); return openLeg(d, i); }
  if (x.tip) { const s = state.tips[0]; if (!s) return; if (x.tip === 'no') return store.dismiss(s); return change(() => store.accept(s), `${list(s.ids.map((id) => store.wants(id).name))} moved to ${dayName(s.to)}.`); }
  ({ add: () => openAdd(null), trip: openTrip, retry: () => store.retry(), play, prev: () => jump(-1), next: () => jump(1), live: () => { live = true; stopPlay(); cur = null; seek(minuteNow()); },
    tall: () => { tall = !tall; $('.one', view).classList.toggle('is-tall', tall); b.setAttribute('aria-label', tall ? 'Show the map' : 'Show the whole day'); paint($('#go-list'), tall ? `<div data-run="${route.day}" data-day="${route.day}">${rows(route.day, true)}</div>` : ''); } })[x.do]?.();
});
const scrub = (e) => { const el = $('.scrub', view), r = el.getBoundingClientRect(), t = state.trip; stopPlay(); live = false; follow(); seek(t.dayStart + Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * (t.dayEnd - t.dayStart)); };
view.addEventListener('pointerdown', (e) => { const el = e.target.closest('.scrub'); if (!el) return; el.setPointerCapture(e.pointerId); scrub(e); el.onpointermove = scrub; el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; }; });
view.addEventListener('keydown', (e) => { if (!e.target.closest('.scrub')) return; const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 60, PageDown: -60 }[e.key]; if (!by) return; e.preventDefault(); stopPlay(); live = false; follow(); seek(Math.min(Math.max(now + by, state.trip.dayStart), state.trip.dayEnd)); });
setInterval(() => { if (live && route.name === 'day' && !document.hidden) seek(minuteNow()); }, 20000);
let wasPhone = phone(); addEventListener('resize', () => { if (phone() !== wasPhone) { wasPhone = phone(); render(); } else { map?.resize(); if (route.name === 'days' && !phone() && state.trip) render(); if (route.name === 'day') { cur = null; seek(now); } } });

wireSheet(); wireDrag({ view, flush });
if (state.trip) { if (!readRoute()) { const d = today(); history.replaceState(null, '', d >= 0 ? `#day/${d + 1}/map` : state.trip.places.length ? '#days' : '#places'); readRoute(); } store.start(); } render();
