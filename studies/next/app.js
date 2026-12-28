// Collect, Plan, then each day. The same pictures all the way through: kept whole, cut to the time they take, then played.
import { store } from './store.js';
import { base, $, $$, esc, time, state, calm, phone, ICON, dayName, dayDate, dayShort, dayLong, plural, offerTip, thumb, bar, paint, wireSheet, closeSheet, route, go, readRoute, change, toast, hush, list, PACE } from './ui.js';
import { clock, ampm, dateOf, localIso, directionsUrl } from '../shared/core.js';
import { timeline, partAt, into } from '../shared/kit.js';
import { span, findPhoto } from '../shared/core.js';
import { PACES } from './balance.js';
import { createMap, pieces, along } from './map.js';
import { laneLabel, wayHtml, wayPlain, thenText, strokes, WAY_ICON } from './ways.js';
import { openPlace, openMove, openLeg, openAdd, openTrip, openLoad, openIdea, openIdeas, openChange, ideaRow } from './sheets.js';
import { collectScreen, wireImports, wireDrop } from './collect.js';
import { imports } from './collect/imports.js';
import { startScreen } from './start.js';
import { wireDrag, carrying } from './drag.js';

const view = $('#view'), top = $('#top'), nav = $('#nav');
const HOUR = 60, y = (m) => ((m - state.trip.dayStart) / 60) * HOUR;
let built = '', late = null;

// ================= top bar and the five places to be =================
function chrome() {
  const t = state.trip; nav.hidden = top.hidden = false;
  paint(top, `<p class="trip-name">${esc(t.name || 'Your trip')}</p><button class="text" data-do="trip">Trip</button>`);
  const cur = (yes) => (yes ? 'aria-current="page"' : '');
  if (nav.dataset.days !== `${t.days}`) { nav.dataset.days = t.days; nav.style.setProperty('--days', t.days); nav.innerHTML = `<span class="nav-tab" aria-hidden="true"></span><div class="nav-a"></div><div class="nav-b"></div><div class="nav-days"><div class="nav-in">${Array.from({ length: t.days }, (_, d) => `<div data-cell="${d}"></div>`).join('')}</div></div>`; $('.nav-days', nav).onscroll = (e) => { sync(e.target); tab(false); }; }
  paint($('.nav-a', nav), `<a href="#places" ${cur(route.name === 'places')}>Collect</a>`);
  paint($('.nav-b', nav), `<a href="#days" ${cur(route.name === 'days')}>Plan</a>`);
  for (let d = 0; d < t.days; d++) paint($(`[data-cell="${d}"]`, nav), `<a href="#day/${d + 1}" data-to="${d}" ${cur(route.name === 'day' && route.day === d)} aria-label="${esc(dayLong(d))}"><span class="short">${esc(dayShort(d))}</span><span class="long">${esc(dayLong(d))}</span>${bar(d)}</a>`);
  nav.classList.toggle('is-planning', !state.plan && state.planning); tab(true);
}
/** The paper tab slides to wherever you are, so the page below belongs to it. */
let tabAt = '';
function tab(slide) {
  const a = $('[aria-current]', nav), t = $('.nav-tab', nav); if (!a || !t) return; const n = nav.getBoundingClientRect(), r = a.getBoundingClientRect(), days = $('.nav-days', nav);
  if (slide && days.contains(a) && days.scrollWidth > days.clientWidth && tabAt !== a.hash) { days.scrollLeft = a.parentElement.offsetLeft - (days.clientWidth - r.width) / 2; } const x = a.getBoundingClientRect().left - n.left, moved = tabAt && tabAt !== a.hash, to = { x, scaleX: r.width / 100 }; tabAt = a.hash;
  if (slide && moved && window.gsap && !calm()) gsap.to(t, { ...to, duration: 0.24, ease: 'power2.out', overwrite: true }); else if (window.gsap) { if (!gsap.isTweening(t)) gsap.set(t, to); } else t.style.transform = `translateX(${x}px) scaleX(${r.width / 100})`;
}
const sync = (from) => { for (const el of [$('.nav-days', nav), $('.cols', view)]) if (el && el !== from && Math.abs(el.scrollLeft - from.scrollLeft) > 1) el.scrollLeft = from.scrollLeft; };

// ================= time to fill: ideas the planner has already fitted =================
const ideas = new Map(), wanting = new Set(), gapKey = (g) => `${g.day}:${g.index}`; let ideasFor_ = null, refused_ = '';
const stale = () => ideasFor_ !== state.plan || refused_ !== (state.trip?.refused || []).join();
const between = (g) => g.before != null;
async function wantIdeas(g) {
  if (stale()) { ideasFor_ = state.plan; refused_ = (state.trip.refused || []).join(); ideas.clear(); } const k = gapKey(g), plan = state.plan; if (ideas.has(k) || wanting.has(k)) return; wanting.add(k);
  let got = null; try { got = await store.ideas(g); } catch { got = { list: [], reached: false }; } wanting.delete(k); if (plan !== state.plan || stale()) { render(); return; } if (got) { ideas.set(k, got); render('ideas'); got.list.forEach((x) => findPhoto(x.place).then((p) => { if (p) { x.place.photo = p; if (!stale()) render('ideas'); } }).catch(() => {})); }
}
const ideasOf = (g) => (!stale() ? ideas.get(gapKey(g)) : null);
const gapAt = (d, i) => store.gaps(d).find((g) => g.index === i);
const until = (a, b) => `Free ${clock(a)}${ampm(a) === ampm(b) ? '' : ` ${ampm(a)}`} to ${time(b)}`;
function gapBlock(d, i, a, b, full) {
  const g = gapAt(d, i); if (!full || !g) { const top_ = g && between(g) && isBig(g), got_ = top_ && ideasOf(g); if (top_) queueMicrotask(() => wantIdeas(g)); return `<div class="free"><h3>${until(a, b)}</h3>${got_?.list.length ? `<button class="btn btn--mark" data-ideas="${gapKey(g)}">${plural(got_.list.length, 'idea')} ${got_.list.length === 1 ? 'fits' : 'fit'}</button>` : `<button class="text" data-add="${d}">Add a place</button>`}</div>`; }
  if (between(g)) queueMicrotask(() => wantIdeas(g)); const got = ideasOf(g), k = gapKey(g);
  return `<section class="free free--full"><h3>${until(a, b)}</h3>${got?.list.length ? `<p>${plural(got.list.length, 'idea')} that ${got.list.length === 1 ? 'fits' : 'fit'}${g.before ? ` before ${esc(into(g.before.name))}` : ''}</p><div class="ideas">${got.list.map((x, n) => ideaRow(x, n, k)).join('')}</div><p class="note">Chosen by distance, time and what you saved.</p>` : got ? `<p>${got.reached ? 'Nothing nearby fits this time.' : 'The nearby search did not answer.'}</p>` : between(g) ? '<p role="status">Finding places that fit</p>' : ''}<div class="acts">${(!got && !between(g)) || got?.reached === false ? `<button class="text" data-find="${k}">Discover nearby</button>` : ''}<button class="text" data-add="${d}">Add a place</button></div></section>`;
}

// ================= a day as rows: phone, and the list beside the map =================
const home = (v) => (v?.home ? `${plural(v.stops.length, 'stop')}, home ${time(v.home.arrive)}` : 'Nothing planned');
const over = (d) => { const l = store.load(d), p = PACES[state.trip.pace] || PACES.steady; return l.effort > p.hours + 0.25 || l.stops > p.stops ? `Fuller than ${(PACE[state.trip.pace] || 'Steady').toLowerCase()}` : ''; };
function rows(d, big = false) {
  const v = store.dayView(d); if (!v?.home) return `<div class="nothing"><p>${state.planning && !state.plan ? `Planning ${plural(state.trip.days, 'day')}` : 'Nothing planned'}</p>${state.plan ? `<button class="btn btn--line" data-add="${d}">Add a place</button>` : ''}</div>`;
  const parts = timeline(v, store.tripFor(d)), out = [], hop = (l, i) => `<button class="hop" data-leg="${d}:${i}">${strokes(l.chosen)}<span class="way-line">${wayHtml(l.chosen, l)}</span></button>`, free = (a, b, i) => (b - a >= 45 ? gapBlock(d, i, a, b, big) : '');
  if (big) out.push(`<p class="edge"><time data-time="out${d}">${time(v.depart)}</time><span>Leave ${base()}</span></p>`);
  v.stops.forEach((s, i) => {
    const p = s.place, gap = parts.find((x) => x.kind === 'free' && x.next === s && i > 0), wait = parts.find((x) => x.kind === 'wait' && x.stop === s);
    if (gap) out.push(free(gap.a, gap.b, i)); out.push(hop(s.legView, i)); if (wait) out.push(free(wait.a, wait.b, i));
    out.push(`<div class="stop ${p.fixedTime != null ? 'stop--booked' : ''}" data-stop="${p.id}" data-carry="${p.id}"><button class="stop-open" data-place="${p.id}"><time data-time="${p.id}">${clock(s.begin)}<small> ${ampm(s.begin)}</small></time>${thumb(p, i + 1)}<span class="stop-words"><strong>${esc(p.name)}</strong><span>${p.fixedTime != null ? 'Booked, until ' : 'Until '}${time(s.end)}</span></span></button><button class="icon grip" data-move="${p.id}" aria-label="Move ${esc(p.name)}">${ICON.grip}</button></div>`);
  });
  out.push(hop(v.home.legView, v.stops.length)); if (big) out.push(`<p class="edge"><time data-time="in${d}">${time(v.home.arrive)}</time><span>Back at ${base()}</span></p>`); if (big && state.trip.dayEnd - v.home.arrive >= 120) out.push(free(v.home.arrive, state.trip.dayEnd, v.stops.length));
  return out.join('');
}
function daySection(d) {
  const v = store.dayView(d), more = v?.home && over(d);
  return `<div class="day-head"><h2><a href="#day/${d + 1}">${esc(dayLong(d))}</a></h2><button class="text text--plain" data-load="${d}">${esc(home(v))}</button></div>${bar(d, { cls: 'bar--mid' })}${v?.home ? farGone(d, v) : ''}${more ? `<p class="fuller">${more}</p>` : ''}<div class="rows-day" data-run="${d}">${rows(d)}</div>`;
}

// ================= a day to scale: tablet and desk =================
function column(d) {
  const t = state.trip, v = store.dayView(d), tall = y(tallest()), top_ = (m) => y(m).toFixed(1);
  const head = `<div class="col-head"><h2><a href="#day/${d + 1}">${esc(dayName(d))}</a></h2><button class="text text--plain" data-load="${d}">${esc(home(v))}</button>${v?.home && over(d) ? `<span class="fuller">${over(d)}</span>` : ''}</div>`;
  if (!v?.home) return `${head}<div class="run" data-run="${d}" style="height:${tall}px"><div class="gap" style="top:0;height:${tall}px"><h3>${state.plan ? 'Nothing planned' : 'Planning'}</h3>${state.plan ? `<button class="text" data-add="${d}">Add a place</button>` : ''}</div></div>`;
  const parts = timeline(v, store.tripFor(d)), out = [], gap = (a, b, i) => { const g = i == null ? null : gapAt(d, i), got = g && ideasOf(g); if (g && between(g) && isBig(g)) queueMicrotask(() => wantIdeas(g)); out.push(`<div class="gap" style="top:${top_(a)}px;height:${(y(b) - y(a)).toFixed(1)}px"><h3>${until(a, b)}</h3>${got?.list.length ? `<button class="btn btn--mark" data-ideas="${gapKey(g)}">${plural(got.list.length, 'idea')} ${got.list.length === 1 ? 'fits' : 'fit'}</button>` : g && !got && !isBig(g) ? `<button class="text" data-find="${gapKey(g)}">Discover nearby</button>` : ''}${b - a >= 75 ? `<button class="text" data-add="${d}">Add a place</button>` : ''}</div>`); };
  for (const p of parts) if ((p.kind === 'free' || p.kind === 'wait') && p.b - p.a >= 45 && p !== parts[0]) gap(p.a, p.b, (p.next || p.stop)?.index);
  v.stops.forEach((s) => {
    const p = s.place, h = Math.max(4, y(s.end) - y(s.begin) - 1), size = h >= 52 ? 'l' : h >= 36 ? 'm' : h >= 22 ? 's' : 'x', car = ['drive', 'fetch'].includes(s.legView.chosen.mode), words = `${p.name}${p.fixedTime != null ? ', booked' : ''}, ${time(s.begin)} to ${time(s.end)}${car ? ', car parked here' : ''}`;
    out.push(`<div class="block block--${size} ${p.fixedTime != null ? 'block--booked' : ''}" data-stop="${p.id}" data-carry="${p.id}" style="top:${top_(s.begin)}px;height:${h.toFixed(1)}px"><button class="block-open" data-place="${p.id}" aria-label="${esc(words)}">${thumb(p, s.index + 1)}<span class="block-words"><strong>${esc(p.name)}</strong>${size === 'l' ? `<span>${p.fixedTime != null ? 'Booked ' : 'Until '}<time data-time="${p.id}">${time(p.fixedTime != null ? s.begin : s.end)}</time></span>` : ''}</span></button>${car ? `<span class="parked" title="Car parked here">${ICON.car}</span>` : ''}${p.fixedTime == null ? `<span class="pull" data-pull="${p.id}" aria-hidden="true"></span>` : ''}</div>`);
  });
  let low = -99; [...v.stops.map((s) => s.legView), v.home.legView].forEach((l, i) => { const a = y(l.depart), b = y(l.arrive), h = Math.max(12, b - a), mid = (a + b) / 2, at = Math.max(mid - 10, low + 2); low = at + 20; out.push(`<button class="lane" data-leg="${d}:${i}" aria-label="${esc(wayPlain(l.chosen, l))}" style="top:${Math.min(mid - h / 2, at).toFixed(1)}px;height:${(Math.max(mid + h / 2, at + 20) - Math.min(mid - h / 2, at)).toFixed(1)}px"><span class="lane-line" style="top:${(mid - h / 2 - Math.min(mid - h / 2, at)).toFixed(1)}px;height:${h.toFixed(1)}px">${strokes(l.chosen)}</span><span class="lane-word" style="top:${(at - Math.min(mid - h / 2, at)).toFixed(1)}px">${laneLabel(l.chosen)}</span></button>`); });
  out.push(`<p class="home" style="top:${top_(v.home.arrive)}px">Home <time data-time="in${d}">${time(v.home.arrive)}</time></p>`);
  return `${head}<div class="run" data-run="${d}" style="height:${tall}px">${out.join('')}</div>`;
}
/** The calendar ends when the last day does. */
const tallest = () => { const t = state.trip; let m = Math.max(t.dayStart + 480, 0); for (let d = 0; d < t.days; d++) { const v = store.dayView(d); if (v?.home) m = Math.max(m, v.home.arrive); } return Math.ceil((m + 35) / 30) * 30; };
const biggest = () => { let best = null; for (let d = 0; d < state.trip.days; d++) for (const g of store.gaps(d)) if (between(g) && g.to - g.from > (best ? best.to - best.from : 0)) best = g; if (!best) return null; return best; };
const isBig = (g) => { const b = biggest(); return Boolean(b) && gapKey(b) === gapKey(g); };
const hours = () => { const t = state.trip; let out = ''; for (let m = Math.ceil(t.dayStart / 60) * 60; m <= tallest(); m += 60) out += `<span style="top:${y(m)}px">${(m / 60) % 12 || 12} ${m % 1440 < 720 ? 'am' : 'pm'}</span>`; return out; };

const trayRows = () => { const out = store.unplaced().map((u) => u.place), rest = state.trip.places.filter((p) => !out.includes(p)), row = (p) => { const at = store.whereIs(p.id); return `<button class="saved" data-place="${p.id}" data-carry="${p.id}">${thumb(p)}<span><strong>${esc(p.name)}</strong><span>${at ? `${dayName(at.day)}` : 'Not in a day'}</span></span></button>`; }; return `${out.length ? `<h3>Not in a day</h3>${out.map(row).join('')}` : ''}<h3>Saved</h3>${rest.map(row).join('')}`; };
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
  $$('.block[data-stop]', el).forEach((x) => { const w = was[x.dataset.stop]; if (w == null || Math.abs(w - x.getBoundingClientRect().top - scrollY) > 2) { const n = $('strong', x); n?.classList.add('is-new'); setTimeout(() => n?.classList.remove('is-new'), 2000); } });
  if (quiet) return; const moved = $$('[data-stop]', el).map((x) => [x, was[x.dataset.stop] == null ? 0 : was[x.dataset.stop] - x.getBoundingClientRect().top - scrollY]).filter(([, dy]) => Math.abs(dy) > 1);
  if (moved.length > 6) el.animate([{ opacity: 0.3 }, { opacity: 1 }], 160); else moved.forEach(([x, dy]) => gsap.fromTo(x, { y: dy }, { y: 0, duration: 0.36, ease: 'power2.inOut', clearProps: 'transform' }));
}
const unsure = (d) => { const n = (state.plan?.days[d]?.stops || []).map((s) => s.place).filter((p) => p.open == null && p.close == null && p.fixedTime == null).map((p) => into(p.name)); return n.length ? ` Opening hours not known: ${esc(list(n))}.` : ''; };
const certain = (d = null) => {
  const days_ = d == null ? Array.from({ length: state.trip.days }, (_, i) => i) : [d], rides = days_.flatMap((i) => { const v = store.dayView(i); return v?.home ? [...v.stops.map((s) => s.legView), v.home.legView].flatMap((l) => l.chosen.steps.filter((s) => s.trip)) : []; });
  if (!rides.length) return 'Travel times are estimates, not live traffic.'; const usual = rides.some((s) => s.trip.assumed);
  return `Train and bus times are from the ${usual ? `usual ${d == null ? 'weekly' : dayName(d)} timetable, because this date is not published yet` : 'timetable'}. Walking and driving times are estimates.`;
};
/** Travel that dwarfs the visit is said out loud, with a way out. */
const farGone = (d, v) => {
  const legs = [...v.stops.map((s) => s.legView), v.home.legView].map((l) => l.chosen.minutes), far = v.stops.filter((s, i) => s.place.fixedTime == null && legs[i] >= 90 && legs[i + 1] >= 90 && legs[i] + legs[i + 1] > s.place.duration * 3); if (!far.length) return '';
  const used = new Set(far.flatMap((s) => [s.index, s.index + 1])), way = [...used].reduce((n, i) => n + legs[i], 0), stay = far.reduce((n, s) => n + s.place.duration, 0), worst = [...far].sort((x, y) => legs[y.index] + legs[y.index + 1] - legs[x.index] - legs[x.index + 1])[0].place;
  return `<div class="far"><p><strong>About ${span(Math.round(way / 15) * 15)} of travel for ${far.length > 1 ? `${span(stay)} at ${esc(list(far.map((s) => into(s.place.name))))}` : `a ${span(stay)} visit to ${esc(into(worst.name))}`}.</strong></p><div class="acts">${state.trip.days > 1 ? `<button class="btn btn--line" data-move="${worst.id}">Move${far.length > 1 ? ` ${esc(worst.name)}` : ''}</button>` : ''}<button class="btn btn--line" data-drop-place="${worst.id}">Remove${far.length > 1 ? ` ${esc(worst.name)}` : ''}</button></div></div>`;
};
function daysScreen(fresh) {
  const t = state.trip, n = Array.from({ length: t.days }, (_, d) => d);
  if (fresh) {
    view.innerHTML = phone() ? `<div class="page page--days"><h1 class="sr">Plan</h1><div id="tip"></div><div id="left"></div>${n.map((d) => `<section class="day" data-day="${d}"></section>`).join('')}<p class="foot">${certain()}</p></div>`
      : `<h1 class="sr">Plan</h1><div class="board" style="--days:${t.days}"><aside id="tray"></aside><div class="hours"><div class="hours-in"></div></div><div class="board-main"><div id="tip"></div><div id="left"></div><div class="cols"><div class="cols-in">${n.map((d) => `<section class="col" data-day="${d}"></section>`).join('')}</div></div><p class="foot">${certain()}</p></div></div>`;
    const c = $('.cols', view); if (c) { c.onscroll = () => sync(c); sync($('.nav-days', nav)); }
  }
  const held = scrollY > 40 ? $$('[data-stop]', view).find((x) => x.getBoundingClientRect().bottom > 80) : null, was = held?.getBoundingClientRect().top;
  paint($('#tip', view), tip()); paint($('#left', view), failed() + leftOver()); if (held) { const by = held.getBoundingClientRect().top - was; if (by) scrollBy({ top: by, behavior: 'instant' }); }
  n.forEach((d) => { const el = $(`[data-day="${d}"]`, view); repaintDay(el, phone() ? daySection(d) : column(d)); });
  if (!phone()) { paint($('.hours-in', view), hours()); const c = $('.cols', view), top0 = c.offsetTop; $('.hours', view).style.paddingTop = `${top0 + 56}px`; paint($('#tray', view), `<div class="tray-head"><button class="btn btn--line" data-do="add">Add places</button></div>${trayRows()}`); }
}

// ================= one day: the list, the map, and the day played through =================
let followed = false, map = null, now = 0, tween = null, live = false, cur = null, dv = null, parts = [];
const today = () => { const t = state.trip, iso = localIso(new Date()); for (let d = 0; d < t.days; d++) if (localIso(dateOf(t, d)) === iso) return d; return -1; };
const minuteNow = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
const follow = () => { if (!followed) { followed = true; cur = null; } };
const stopPlay = () => { tween?.kill(); tween = null; };
function dayScreen(fresh) {
  const d = route.day, t = store.tripFor(route.day), other = dayScreen.day !== d; dayScreen.day = d;
  if (fresh) {
    map?.remove(); map = null; 
    view.innerHTML = '<div class="one"><div class="one-list"><div id="one-head"></div><div id="list"></div><div class="play-day only-phone"><a class="btn" id="to-play">Play the day</a></div></div><div class="one-go"><div class="map-wrap"><div id="map" class="map"></div><a class="map-open only-phone" id="to-map" aria-label="Open the map"></a></div><section id="go" aria-label="The day, minute by minute"><div id="go-now"></div><div id="scrub"></div><div id="go-more"></div></section></div></div>';
  }
  $('.one', view).classList.toggle('is-map', route.map); document.body.classList.toggle('on-map', route.map && phone()); const turned = dayScreen.map !== route.map; dayScreen.map = route.map; for (const a of ['#to-map', '#to-play']) $(a).href = `#day/${d + 1}/map`;
  dv = store.dayView(d); parts = timeline(dv, t);
  paint($('#one-head'), `<div class="page-head"><div><h1>${esc(dayName(d))}</h1><p class="quiet">${esc(dayDate(d))}. ${esc(home(dv))}.</p></div>${dv?.home ? `<button class="btn btn--line" data-change="${d}">Change day</button>` : ''}</div>`);
  const l = $('#list'); if (other) l.painted = null; repaintDay(l, `${dv?.home ? farGone(d, dv) : ''}<div data-run="${d}" data-day="${d}">${rows(d, true)}</div><p class="foot">${certain(d)}${unsure(d)}</p>`);
  $('.one-go', view).hidden = !dv?.home; if (!dv?.home) return;
  const first = dayScreen.began !== d || fresh; dayScreen.began = d;
  if (first) { stopPlay(); followed = false; live = today() === d; now = live ? minuteNow() : dv.depart; }
  now = Math.min(Math.max(now, t.dayStart), Math.max(t.dayEnd, dv.home.arrive));
  const shown = store.gaps(d).filter(between).map((g) => [g, ideasOf(g)]).find(([, x]) => x?.list.length);
  if (!map) map = createMap($('#map'), { onStop: (i) => { stopPlay(); live = false; seek(dv.stops[i].begin); }, onIdea: (i) => shown && openIdea(shown[0], shown[1].list[i]), pad: () => (phone() ? (route.map ? { top: 72, left: 48, right: 48, bottom: 48 } : 40) : { top: 116, left: 80, right: 136, bottom: 64 }) });
  map.resize(); map.show({ hotel: { ...t.hotel, id: 'home' }, stops: dv.stops, legs: [...dv.stops.map((s) => s.legView), dv.home.legView], ideas: phone() ? [] : shown?.[1].list || [] }, first); if (turned && !fresh && phone()) requestAnimationFrame(() => { map?.resize(); map?.whole(); });
  const a = t.dayStart, b = t.dayEnd; paint($('#scrub'), `<div class="scrub" role="slider" tabindex="0" aria-label="Time of day" aria-valuemin="${a}" aria-valuemax="${b}">${bar(d, { cls: 'bar--big', numbers: true })}<span class="head"></span></div><div class="scrub-ends"><span>${time(a)}</span><span>${time(b)}</span></div>`);
  cur = null; seek(now);
}
const VERB = { drive: 'Driving', walk: 'Walking', park: 'Parking' };
/** A ride begins and ends on foot: 'to' the first stop, then 'on', then 'from' the last. */
const ridePart = (p) => { const g = p.step?.trip?.legs.filter((x) => x.kind === 'ride'); return !g?.length ? '' : now < g[0].depart ? 'to' : now >= g.at(-1).arrive ? 'from' : 'on'; };
function nowText(p) {
  const l = p.leg, to = l && (l.to.id === 'home' ? base() : into(l.to.name)), next = (i) => (i < dv.stops.length ? dv.stops[i].legView : dv.home.legView), dir = (s) => ({ url: s.url || directionsUrl(l.from, l.to, 'drive'), text: `${{ drive: 'Drive', walk: 'Walk', transit: 'Ride' }[s.kind]} in Google Maps` });
  const first = (g) => g.chosen.steps.find((s) => s.kind !== 'park');
  if (now >= dv.home.arrive) return { title: `Back at ${base()}`, text: `Since ${time(dv.home.arrive)}.`, leg: dv.stops.length };
  if (p.kind === 'visit') { const g = next(p.stop.index + 1); return { title: `At ${into(p.stop.place.name)}`, text: `Until ${time(p.b)}. ${thenText(g.chosen, g.to.id === 'home' ? base() : into(g.to.name))}`, leg: p.stop.index + 1, link: first(g) }; }
  if (p.kind === 'free' || p.kind === 'wait') { const s = p.next || p.stop, g = s ? s.legView : dv.home.legView, before = p === parts[0]; return { title: before ? `At ${base()}` : 'Free time', text: p.kind === 'wait' ? `${s.place.name} starts at ${time(s.begin)}.` : `Leave for ${g.to.id === 'home' ? base() : into(g.to.name)} at ${time(p.b)}.`, leg: s ? s.index : dv.stops.length, link: p.kind === 'wait' ? null : first(g) }; }
  const s = p.step, part = ridePart(p), rides = s.trip?.legs.filter((g) => g.kind === 'ride') || [], k = l.chosen.steps.indexOf(s), rest = l.chosen.steps[k + 1];
  const title = p.kind === 'transit' ? (s.lines.length ? `On ${list(s.lines.map((x) => (x.bus ? `bus ${x.id}` : `the ${x.id} Line`)))} to ${s.toName === 'the hotel' ? base() : esc(s.toName)}` : `Riding to ${to}`) : p.kind === 'park' ? `Parking at ${s.atName}` : `${VERB[p.kind]} to ${s.to?.id === 'home' ? base() : s.to?.id === l.to.id ? to : s.toName}`;
  if (part === 'to') return { title: `Walking to ${esc(s.board)}`, text: `Board ${rides[0].type === 3 ? `bus ${s.lines[0].id}` : `the ${s.lines[0].id} Line`} at ${time(rides[0].depart)}. Arrive ${time(l.arrive)}.`, leg: p.legIndex, link: s, moving: true };
  if (part === 'from') return { title: `Walking to ${to}`, text: `Arrive ${time(l.arrive)}.`, leg: p.legIndex, link: s, moving: true };
  return { title, text: `${s.board ? `${s.board} to ${s.alight}. ` : ''}Arrive ${time(l.arrive)}.${rest?.kind === 'park' ? ` Allow ${Math.round(rest.minutes)} min to park.` : ''}`, leg: p.legIndex, link: p.kind === 'park' ? l.chosen.steps[k + 1] || null : s, moving: true };
}
/** Where the traveller is at this minute. */
function whereAt(p) {
  if (!p.leg || p.kind === 'visit' || p.kind === 'free' || p.kind === 'wait') return p.to || p.from; const own = pieces(p.leg).filter((x) => x.step === p.step), f = (now - p.a) / Math.max(p.b - p.a, 0.1); if (!own.length || p.kind === 'park') return p.to; if (own.length === 1 && own[0].a == null) return along(own[0].path, f);
  let t = p.a; for (const x of own) { if (x.a != null) { if (now < x.a) return x.path[0]; if (now <= x.b) return along(x.path, (now - x.a) / Math.max(x.b - x.a, 0.1)); t = x.b; } else { if (now <= t + x.minutes) return along(x.path, (now - t) / Math.max(x.minutes, 0.1)); t += x.minutes; } } return own.at(-1).path.at(-1);
}
function seek(m) {
  now = m; if (!dv?.home) return; const t = store.tripFor(route.day), p = partAt(parts, now), head = $('.head', view), bars = $('.scrub', view); if (!p || !head) return;
  head.style.transform = `translateX(${(((now - t.dayStart) / (t.dayEnd - t.dayStart)) * bars.clientWidth).toFixed(1)}px)`; bars.setAttribute('aria-valuenow', Math.round(now)); bars.setAttribute('aria-valuetext', time(now));
  const key = `${p.a}|${ridePart(p)}|${now >= dv.home.arrive}|${Boolean(tween)}|${live}|${route.day}`;
  if (cur !== key) {
    cur = key; const w = nowText(p), car = !t.hasCar ? '' : p.car ? `Car at ${p.carLabel}` : 'You have the car'; w.link &&= { url: w.link.url, text: { drive: 'Drive', walk: 'Walk', transit: 'Ride' }[w.link.kind] };
    paint($('#go-now'), `<p class="clock"><span id="clock"></span><span class="tag">${live ? 'Now' : ''}</span></p><h2>${w.title}</h2><p>${esc(w.text)}</p>${w.link ? `<a class="btn" href="${esc(w.link.url)}" target="_blank" rel="noopener">${w.link.text} in Google Maps</a>` : ''}`);
    paint($('#go-more'), `<div class="acts">${calm() ? '' : `<button class="btn btn--line" data-do="play">${tween ? ICON.pause : ICON.play}<span>${tween ? 'Pause' : 'Play the day'}</span></button>`}${calm() ? '<button class="btn btn--line" data-do="prev">Previous</button><button class="btn btn--line" data-do="next">Next</button>' : ''}<button class="text" data-leg="${route.day}:${w.leg}">Other ways</button>${today() === route.day && !live ? '<button class="text" data-do="live">Back to now</button>' : ''}</div>${car ? `<p class="car-line">${ICON.car}<span>${esc(car)}</span></p>` : ''}`);
    const done = dv.stops.filter((s) => s.end <= now).length - 1; const held = p.car ? { id: carId(p), lng: p.car[0], lat: p.car[1] } : lastCar(p);
    map?.now({ at: p.kind === 'visit' ? p.stop.index : -1, leg: w.moving ? w.leg : -1, done, follow: followed, end: now >= dv.home.arrive, carAt: t.hasCar ? held : null, carText: car });
  }
  map?.at(whereAt(p)); const c = $('#clock'); if (c) c.textContent = time(now);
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
/** Once per trip: the pictures leave the pile and are cut to the time each place takes. */
let flying = null; addEventListener('fly', (e) => { flying = e.detail; });
function land() {
  const list_ = flying; flying = null; if (calm() || !window.gsap) return;
  list_.forEach(([id, r, html], i) => { const to = $(`#view [data-stop="${id}"] .thumb`)?.getBoundingClientRect(); if (!to?.width || to.top > innerHeight) return; const g = document.createElement('span'); g.className = 'flying'; g.innerHTML = html; g.style.cssText = `left:${to.left}px;top:${to.top}px;width:${to.width}px;height:${to.height}px`; document.body.append(g); gsap.fromTo(g, { x: r.left - to.left, y: r.top - to.top, scaleX: r.width / to.width, scaleY: r.height / to.height }, { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 0.52, delay: Math.min(i * 0.04, 0.58), ease: 'power3.inOut', onComplete: () => g.remove() }); setTimeout(() => g.remove(), 1600); });
}
function render(why = '') {
  if (carrying()) { late = why || 'late'; return; }
  document.title = state.trip?.name ? `${state.trip.name}, trip planner` : 'Trip planner';
  if (!state.trip) { nav.hidden = top.hidden = true; document.body.classList.remove('on-map'); map?.remove(); map = null; if (built !== 'start') { built = 'start'; view.painted = null; startScreen(view); } return; }
  if (built === 'start') { built = ''; wireImports(); if (!location.hash) history.replaceState(null, '', '#days'); readRoute(); }
  chrome(); const key = route.name === 'places' ? 'places' : `${route.name}|${phone()}|${state.trip.days}`, fresh = built !== key;
  if (fresh) { if (built.startsWith('day|')) { stopPlay(); map?.remove(); map = null; dayScreen.day = null; document.body.classList.remove('on-map'); } view.painted = null; view.innerHTML = ''; built = key; }
  ({ places: (f) => collectScreen(view, f), days: daysScreen, day: dayScreen })[route.name](fresh);
  if (fresh && why === 'route') { scrollTo(0, 0); if (!calm()) view.animate([{ opacity: 0 }, { opacity: 1 }], 160); } if (flying && state.plan) land();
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
  if (x.change) return openChange(Number(x.change)); if (x.find) { const [d, i] = x.find.split(':').map(Number), g = gapAt(d, i); ideas.delete(x.find); b.textContent = 'Finding places that fit'; b.disabled = true; return g && wantIdeas(g); }
  if (x.idea || x.ideas) { const [d, i, n] = (x.idea || x.ideas).split(':').map(Number), g = gapAt(d, i), got = g && ideasOf(g); if (!got) return; stopPlay(); return x.idea ? openIdea(g, got.list[n]) : openIdeas(g, got.list, until(g.from, g.to)); }
  if (x.dropPlace) { const p = store.wants(x.dropPlace); return change(() => store.removePlace(p.id), `${p.name} removed.`); }
  if (x.leg) { const [d, i] = x.leg.split(':').map(Number); stopPlay(); return openLeg(d, i); }
  if (x.tip) { const s = state.tips[0]; if (!s) return; if (x.tip === 'no') return store.dismiss(s); return change(() => store.accept(s), `${list(s.ids.map((id) => store.wants(id).name))} moved to ${dayName(s.to)}.`); }
  ({ add: () => openAdd(null), trip: openTrip, retry: () => store.retry(), play, prev: () => jump(-1), next: () => jump(1), live: () => { live = true; stopPlay(); cur = null; seek(minuteNow()); },
  })[x.do]?.();
});
const scrub = (e) => { const el = $('.scrub', view), r = el.getBoundingClientRect(), t = state.trip; stopPlay(); live = false; follow(); seek(t.dayStart + Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * (t.dayEnd - t.dayStart)); };
view.addEventListener('pointerdown', (e) => { const el = e.target.closest('.scrub'); if (!el) return; el.setPointerCapture(e.pointerId); scrub(e); el.onpointermove = scrub; el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; }; });
view.addEventListener('keydown', (e) => { if (!e.target.closest('.scrub')) return; const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 60, PageDown: -60 }[e.key]; if (!by) return; e.preventDefault(); stopPlay(); live = false; follow(); seek(Math.min(Math.max(now + by, state.trip.dayStart), state.trip.dayEnd)); });
setInterval(() => { if (live && route.name === 'day' && !document.hidden) seek(minuteNow()); }, 20000);
let wasPhone = phone(); addEventListener('resize', () => { if (phone() !== wasPhone) { wasPhone = phone(); render(); } else { if (state.trip) tab(false); map?.resize(); if (route.name === 'days' && !phone() && state.trip) render(); if (route.name === 'day') { cur = null; seek(now); } if (route.name === 'places' && state.trip) render(); } });

view.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-idea]'); if (b || e.target.closest('.one-list')) map?.hint(b ? Number(b.dataset.idea.split(':')[2]) : -1); });
view.addEventListener('focusin', (e) => { const b = e.target.closest('[data-idea]'); map?.hint(b ? Number(b.dataset.idea.split(':')[2]) : -1); });
wireSheet(); wireDrop(); wireDrag({ view, flush }); if (state.trip) wireImports(); imports.subscribe(() => { if (state.trip && route.name === 'places') render('imports'); });
if (state.trip) { if (!readRoute()) { const d = today(); history.replaceState(null, '', d >= 0 ? `#day/${d + 1}/map` : state.trip.places.length ? '#days' : '#places'); readRoute(); } store.start(); } render();
