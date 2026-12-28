// Everything that opens over the trip: a place, a move, the ways between two stops, adding, a day's load, and the trip's settings.
import { store } from './store.js';
import { base, $, $$, esc, time, span, state, ICON, dayName, dayLong, plural, thumb, picture, hasPhoto, bar, openSheet, closeSheet, change, toast, whyNot, list, PACE } from './ui.js';
import { toInput, fromInput, localIso, dateOf, placeProblem, placeUrl, shortAddress, safeLink } from '../shared/core.js';
import { carAfter, searchBox, readMore, creditFor, creditList, into } from '../shared/kit.js';
import { mins, badge, wayName, wayPlain, journey, legFare, sourceText, strokes, dayFare, shortLot } from './ways.js';
import { shotOf } from './ui.js';
import { shotUrl } from './collect/shots.js';
import { TYPES, kindOf } from './discover/types.js';
import { collectPanel } from './collect.js';
import { PACES, loadOf } from './balance.js';

const sheet = () => $('#sheet');
const near = () => state.trip.hotel;
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WANT = { must: 'Must visit', want: 'Would like to', maybe: 'If there is time' };
export const choices = (name, rows, value) => `<div class="choices">${rows.map(([v, t, note]) => `<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}><span><strong>${esc(t)}</strong>${note ? `<small>${esc(note)}</small>` : ''}</span></label>`).join('')}</div>`;
const hit = (x) => `<strong>${esc(x.name)}</strong><span>${esc(shortAddress(x))}</span>`;
const search = (label) => `<form class="search" role="search"><input type="search" aria-label="${label}" placeholder="${label}" autocomplete="off" enterkeyhint="search"><button class="btn btn--line">Find</button></form><div class="hits"></div>`;
const days = () => Array.from({ length: state.trip.days }, (_, d) => d);

// ---------- one place ----------
const SAID = { screenshot: 'Your screenshot', caption: 'A caption you pasted', map: 'Google Maps', list: 'Your list', nearby: 'Discovered nearby', post: 'A post' };
/** Where a place came from stays with it: the screenshot, the words, the link. */
function sources(p) {
  const list = (p.sources || []).filter((x) => x.kind !== 'search'), old = !list.length && safeLink(p.link) ? [{ kind: 'post', link: p.link }] : [], all = [...list, ...old]; if (!all.length) return '';
  return `<section class="sources"><h3>Where you saved it</h3>${all.map((x) => { const u = shotUrl(x.shot || ''); return `<div class="source">${u ? `<a href="${u}" target="_blank" aria-label="Open the screenshot"><img src="${u}" alt=""></a>` : ''}<div><strong>${SAID[x.kind] || 'Added by you'}</strong>${x.words ? `<p>${x.kind === 'nearby' ? '' : 'Read as '}${x.kind === 'nearby' ? esc(x.words) : `“${esc(x.words.slice(0, 140))}”`}</p>` : ''}${safeLink(x.link) ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">Open the original</a>` : ''}</div></div>`; }).join('')}</section>`;
}
export function openPlace(id) {
  const p = store.wants(id); if (!p) return; const at = store.whereIs(id); let mins = p.duration;
  const when = at ? `${dayName(at.day)}, ${time(at.begin)} to ${time(at.end)}` : store.unplaced().find((u) => u.place.id === id)?.reason || 'Not in a day yet';
  const el = openSheet(p.name, `${hasPhoto(p) ? `<figure class="big-photo">${picture(p, 440)}</figure>` : ''}<p class="when">${esc(when)}</p>${p.open == null && p.close == null && p.fixedTime == null ? '<p class="quiet">Opening hours not known. Add them in More details.</p>' : ''}
    <div class="acts">${p.fixedTime == null && state.plan ? '<button class="btn btn--line" data-go="move">Move</button>' : ''}<a class="btn btn--line" href="${esc(placeUrl(p))}" target="_blank" rel="noopener">Open in Google Maps</a></div>
    ${sources(p)}<form class="form"><fieldset><legend>How much do you want to go?</legend><div class="three">${Object.entries(WANT).map(([v, t]) => `<label><input type="radio" name="priority" value="${v}" ${p.priority === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
    <div class="line"><span id="len">How long?</span><div class="step" role="group" aria-labelledby="len"><button type="button" data-min="-15" aria-label="15 minutes less">−</button><output>${span(mins)}</output><button type="button" data-min="15" aria-label="15 minutes more">+</button></div></div>
    <div class="line"><label class="check"><input type="checkbox" name="booked" ${p.fixedTime != null ? 'checked' : ''}><span>Booked time</span></label><input type="time" name="fixed" aria-label="Booked for" value="${toInput(p.fixedTime ?? (at ? Math.round(at.begin / 15) * 15 : 720))}" ${p.fixedTime == null ? 'hidden' : ''}></div>
    <label class="line"><span>Type</span><select name="type">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}" ${kindOf(p) === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select></label>
    <label class="line"><span>Day</span><select name="day"><option value="">Any day</option>${days().map((d) => `<option value="${d}" ${p.day === d ? 'selected' : ''}>${esc(dayLong(d))}</option>`).join('')}</select></label>
    <details><summary>More details</summary><div class="line"><label>Opens<input type="time" name="open" value="${toInput(p.open)}"></label><label>Closes<input type="time" name="close" value="${toInput(p.close)}"></label></div>
      <fieldset><legend>Closed on</legend><div class="week">${WEEK.map((w, i) => `<label><input type="checkbox" name="closed" value="${i}" ${p.closedDays.includes(i) ? 'checked' : ''}><span>${w}</span></label>`).join('')}</div></fieldset>
      <label class="line"><span>Parking there</span><select name="parking">${[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([v, t]) => `<option value="${v}" ${p.parking === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="stack">Saved post or link<input type="url" name="link" value="${esc(p.link)}" placeholder="https://"></label>${safeLink(p.link) ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">Open the saved post</a>` : ''}${p.address ? `<p class="quiet">${esc(p.address)}</p>` : ''}</details>
    <p class="err" role="alert" hidden></p><div class="acts acts--stay"><button class="btn">Save</button><button type="button" class="text" data-go="remove">Remove</button></div><p class="credit">${creditFor(p)}</p></form>`);
  const f = $('form', el);
  f.booked.onchange = () => { f.fixed.hidden = !f.booked.checked; };
  $$('[data-min]', f).forEach((b) => { b.onclick = () => { mins = Math.min(720, Math.max(15, Math.round((mins + Number(b.dataset.min)) / 15) * 15)); $('output', f).textContent = span(mins); }; });
  $('[data-go=move]', el)?.addEventListener('click', () => openMove(id));
  $('[data-go=remove]', el).onclick = () => { closeSheet(); change(() => store.removePlace(id), `${p.name} removed.`); };
  f.onsubmit = async (e) => {
    e.preventDefault(); const fields = { ...readMore(f), priority: new FormData(f).get('priority'), ...(f.type.value !== kindOf(p) ? { type: f.type.value } : {}), duration: mins, fixedTime: f.booked.checked ? fromInput(f.fixed.value) : null };
    const err = placeProblem({ ...p, ...fields }) || (f.booked.checked && fields.fixedTime == null ? 'Choose the booked time.' : ''), box = $('.err', f); box.hidden = !err; box.textContent = err; if (err) return;
    if (Object.keys(fields).every((k) => JSON.stringify(fields[k]) === JSON.stringify(p[k]))) { closeSheet(); return; } closeSheet();
    await change(() => store.updatePlace(id, fields), () => { const now = store.whereIs(id), u = store.unplaced().find((x) => x.place.id === id); return u ? `${p.name} no longer fits. ${u.reason}` : now && (!at || now.day !== at.day || Math.abs(now.begin - at.begin) > 1) ? `${p.name} is now ${dayName(now.day)}, ${time(now.begin)}.` : `${p.name} saved.`; });
  };
}

// ---------- moving without dragging: the same path as a drop ----------
export async function makeMove(id, to, index) {
  const name = store.wants(id).name, from = store.whereIs(id)?.day, homes = Object.fromEntries([from, to].filter((x) => x != null).map((x) => [x, store.dayView(x)?.home?.arrive])); let got = null;
  const then = () => [...new Set([to, from])].filter((x) => x != null).map((x) => { const n = store.dayView(x)?.home?.arrive, w = homes[x]; return n == null || w == null || Math.abs(n - w) < 1 ? '' : ` ${dayName(x)}: home ${time(n)}, was ${time(w)}.`; }).join('');
  await change(async () => (got = await store.move(id, to, index)), () => { const at = store.whereIs(id); return `${name} moved to ${dayName(to)}, ${time(at.begin)}.${then()}`; });
  if (got && !got.ok && !got.stale) refused(got, id, to);
  if (got?.ok) { const el = $(`#view [data-run] [data-stop="${id}"]`), r = el?.getBoundingClientRect(); if (r && (r.top < 80 || r.bottom > innerHeight - 160)) el.scrollIntoView({ block: 'center'}); } return got;
}
export function refused(got, id, to) {
  const orders = got.better && { ...store.ordersFor(id, to, 0), [to]: got.better };
  toast(whyNot(got, id, to), orders ? { stay: true, action: 'Use an order that works', run: () => change(() => store.setOrders(orders, { placed: { ...state.trip.placed, [id]: true } }, 'move'), () => `${store.wants(id).name} moved to ${dayName(to)}, ${time(store.whereIs(id).begin)}.`) } : { stay: true });
}
export const booked = (p) => toast(`${p.name} is booked for ${time(p.fixedTime)}. Change the booking to move it.`, { stay: true, action: 'Change booking', run: () => openPlace(p.id) });
export function openMove(id) {
  const p = store.wants(id); if (p.fixedTime != null) return booked(p); const at = store.whereIs(id); let day = p.day ?? at?.day ?? 0, spot = null, ask = 0;
  const el = openSheet(`Move ${into(p.name)}`, '<div id="mv"></div>'), box = $('#mv', el);
  const draw = () => {
    const rest = (state.plan.days[day]?.stops || []).map((s) => s.place).filter((x) => x.id !== id); if (spot == null || spot > rest.length) spot = at?.day === day ? at.index : rest.length;
    box.innerHTML = `<fieldset><legend>Day</legend><div class="chips">${days().map((d) => `<label><input type="radio" name="d" value="${d}" ${d === day ? 'checked' : ''}><span>${esc(dayLong(d))}</span></label>`).join('')}</div></fieldset><fieldset><legend>Place in the day</legend>${choices('s', [...(rest.length ? [['0', 'First', `Before ${into(rest[0].name)}`], ...rest.map((x, i) => [`${i + 1}`, `After ${into(x.name)}`, ''])] : [['0', 'Only stop', '']])], `${spot}`)}</fieldset><p class="err" role="status"></p><div class="acts acts--stay"><button class="btn" data-ok>Move to ${esc(dayName(day))}</button></div>`;
    box.onchange = (e) => { const name = e.target.name; if (name === 'd') { day = Number(e.target.value); spot = null; draw(); $('[name=d]:checked', box)?.focus(); } else { spot = Number(e.target.value); check(); } };
    $('[data-ok]', box).onclick = () => { closeSheet(); if (at?.day === day && at.index === spot) return; makeMove(id, day, spot); }; check();
  };
  const check = async () => { const mine = ++ask, got = at?.day === day && at.index === spot ? { ok: true } : await store.preview(id, day, spot); if (mine !== ask || !$('.err', box)) return; $('.err', box).textContent = got.ok ? '' : whyNot(got, id, day); $('[data-ok]', box).disabled = !got.ok; };
  draw();
}

// ---------- the ways between two stops ----------
export function openLeg(d, i) {
  const v = store.dayView(d), l = i < v.stops.length ? v.stops[i].legView : v.home.legView, was = i ? v.stops[i - 1].legView.carAt?.label : base(), nm = (p) => (p.id === 'home' ? base() : into(p.name)), t = store.tripFor(d); let pick = l.chosen.mode;
  const el = openSheet(`${nm(l.from).replace(/^./, (c) => c.toUpperCase())} to ${nm(l.to)}`, '<div id="ways"></div>', { cls: 'sheet--low' }), box = $('#ways', el);
  const detail = (o) => { const ride = o.steps.find((s) => s.kind === 'transit'); return { drive: `About ${Math.round(o.parkMinutes)} min of it to park`, walk: '', fetch: esc(wayPlain(o, l)), parkride: `Park at ${esc(o.lot ? shortLot(o.lot) : '')}. ${esc(o.lot?.price || '')}`, transit: ride?.trip ? `${ride.trip.changes ? plural(ride.trip.changes, 'change') : 'No changes'}, ${ride.trip.walk} min walking. ${legFare(o, state.info)}` : `Departures not known here. ${legFare(o, state.info)}` }[o.mode]; };
  const draw = () => {
    const o = l.options.find((x) => x.mode === pick) || l.chosen, same = pick === l.chosen.mode, lines = (x) => x.steps.flatMap((s) => s.lines || []).map(badge).join('');
    box.innerHTML = `<div class="ways">${l.options.map((x) => { const exact = x.mode === 'transit' && x.steps.some((s) => s.trip) || false; return `<button class="way" data-way="${x.mode}" aria-pressed="${x.mode === pick}">${strokes(x)}<b class="way-min">${exact ? '' : '<small>about </small>'}${mins(x) < 100 ? `${mins(x)}<small> min</small>` : span(mins(x))}</b><span><strong>${esc(wayName(x))} ${lines(x)}</strong>${x.mode === l.chosen.mode ? '<em>In your plan</em>' : ''}<span>${detail(x)}</span><span><i data-after="${x.mode}">Working out the day</i>${t.hasCar ? ` Car at ${esc(carAfter(x, l, t, was))}.` : ''}</span></span></button>`; }).join('')}</div>
      ${o.steps.some((s) => s.trip) ? journey(o, l) : ''}<p class="note">${esc(sourceText(o, state.info, dayName(d)))}</p>
      <div class="go-links">${o.steps.filter((s) => s.url).map((s) => `<a class="text" href="${esc(s.url)}" target="_blank" rel="noopener">${{ drive: 'Drive', walk: 'Walk', transit: 'Ride' }[s.kind]} in Google Maps</a>`).join('')}</div>
      ${same ? '' : `<div class="acts acts--stay"><button class="btn" data-take>${{ walk: 'Walk instead', drive: 'Drive instead', fetch: 'Go back for the car', parkride: 'Park and ride', transit: 'Use public transport' }[pick]}</button></div>`}`;
    $$('[data-way]', box).forEach((b) => { b.onclick = () => { pick = b.dataset.way; draw(); fill(); $(`[data-way="${pick}"]`, box).focus(); }; });
    $('[data-take]', box)?.addEventListener('click', () => { const before = v.home.arrive; closeSheet(); change(() => store.chooseMode(d, l.key, pick), () => homeWas(d, before)).then((g) => { if (g?.refused) toast(`That makes ${dayName(d)} too long.`, { stay: true }); }); });
  };
  let after = null; const fill = () => after && $$('[data-after]', box).forEach((x) => { const w = after[x.dataset.after]; if (w) x.textContent = w.fits ? `Home ${time(w.back)}.` : 'Makes the day too long.'; });
  draw(); store.whatIf(d, l.key, l.options.map((o) => o.mode)).then((r) => { after = r; fill(); });
}
/** The one line that says what a change did to the day. */
export const homeWas = (d, before) => { const now = store.dayView(d)?.home?.arrive; return now == null ? `${dayName(d)} changed.` : Math.abs(now - before) < 1 ? `${dayName(d)} changed. Still home ${time(now)}.` : `Home ${time(now)}, was ${time(before)}.`; };

// ---------- time to fill, and a day under another rule ----------
export const ideaLine = (x) => `${x.way.mode === 'walk' ? `Walk about ${Math.round(x.way.minutes)} min` : `${{ drive: 'Drive about', transit: x.way.timetable ? 'Ride' : 'Public transport, estimated at', parkride: 'Park and ride, about', fetch: 'Drive about' }[x.way.mode]} ${Math.round(x.way.minutes)} min`}. Stay ${span(x.stay)}. Done by ${time(x.end)}.`;
export const ideaHours = (x) => (x.hours ? (x.close ? `Open until ${time(x.close)}` : 'Open all day') : 'Opening hours not known');
export function openIdea(gap, x) {
  const d = gap.day, was = store.dayView(d), change_ = Math.abs(x.home - x.was) < 1 ? `Home ${time(x.home)}, no change.` : `Home ${time(x.home)}, was ${time(x.was)}.`;
  const el = openSheet(x.place.name, `<div class="tip-day"><div><span>Now</span>${bar(d, { cls: 'bar--mid' })}<span></span></div><div><span>With it</span>${bar(d, { cls: 'bar--mid', view: { stops: x.day.stops } })}<span></span></div></div><p class="when">${esc(dayName(d))}, ${time(x.begin)} to ${time(x.end)}</p><p>${esc(ideaLine(x))} ${change_}${gap.before?.fixedTime != null ? ` ${esc(gap.before.name)} stays at ${time(gap.before.fixedTime)}.` : ''}</p><p class="note">${esc(x.why)}. ${ideaHours(x)}.${x.place.address ? ` ${esc(x.place.address)}.` : ''}</p>
    <div class="acts acts--stay"><button class="btn" data-yes>Add to ${esc(dayName(d))}</button><button class="btn btn--line" data-no>Not for me</button><a class="text" href="${esc(placeUrl(x.place))}" target="_blank" rel="noopener">Check in Google Maps</a></div>`, { cls: 'sheet--low' });
  $('[data-yes]', el).onclick = () => { closeSheet(); change(() => store.acceptIdea(gap, x), () => `${x.place.name} added, ${time(store.whereIs(x.place.id)?.begin ?? x.begin)}. ${homeWas(d, was.home.arrive)}`).then((g) => { if (g?.refused) toast(`${x.place.name} no longer fits.`, { stay: true }); }); };
  $('[data-no]', el).onclick = () => { const undo = store.undoPoint(); closeSheet(); store.refuseIdea(x.place.id); toast(`${x.place.name} will not be suggested again.`, { action: 'Undo', run: undo }); };
}
export function openIdeas(gap, list_, title) { const el = openSheet(title, `<p>${plural(list_.length, 'idea')} that ${list_.length === 1 ? 'fits' : 'fit'}${gap.before ? ` before ${esc(into(gap.before.name))}` : ''}</p><div class="ideas">${list_.map((x, i) => ideaRow(x, i, 's')).join('')}</div><p class="note">Chosen by distance, time and what you saved.</p>`); $$('[data-idea]', el).forEach((b, i) => { b.onclick = () => openIdea(gap, list_[i]); }); }
export const ideaRow = (x, i, key) => `<button class="idea" data-idea="${key}:${i}">${thumb(x.place)}<span><strong>${esc(x.place.name)}</strong><span>${esc(ideaLine(x))}</span><span>${esc(x.why)}. ${ideaHours(x)}</span></span></button>`;
export function openChange(d) {
  const v = store.dayView(d), t = state.trip, off = t.noCar?.[d], usesCar = [...v.stops.map((s) => s.legView), v.home.legView].some((l) => l.chosen.steps.some((s) => s.kind === 'drive')), gaps = store.gaps(d), rows = [...(gaps.length ? [['meal', 'Add a meal', 'Somewhere to eat that fits']] : []), ['later', 'Leave an hour later', 'Working it out'], ...(t.hasCar && (off || usesCar) ? [['ride', off ? 'Use the car again' : 'Use public transport', 'Working it out']] : [])];
  const el = openSheet(`Change ${dayName(d)}`, `<div class="sets">${rows.map(([k, a, b]) => `<button class="set" data-try="${k}" ${k === 'meal' ? '' : 'disabled'}><span>${a}</span><small data-out="${k}">${b}</small></button>`).join('')}</div><div id="meals"></div>`, { cls: 'sheet--low' });
  const rule = { later: { later: 60 }, ride: { noCar: !off } }, say = (got) => { if (!got.ok) return 'Does not fit: something would be closed or missed'; const more = Math.round(got.day.travelMinutes - v.travelMinutes); return `${Math.abs(got.day.home.arrive - v.home.arrive) < 1 ? `Still home ${time(v.home.arrive)}` : `Home ${time(got.day.home.arrive)}, was ${time(v.home.arrive)}`}. ${Math.abs(more) < 2 ? 'Same travel time' : `${span(Math.abs(more))} ${more > 0 ? 'more' : 'less'} travel`}`; };
  for (const k of Object.keys(rule)) { const b = $(`[data-try=${k}]`, el); if (!b) continue; store.tryDay(d, rule[k]).then((got) => { if (!b.isConnected) return; $(`[data-out=${k}]`, el).textContent = say(got); b.disabled = !got.ok; }); b.onclick = () => { closeSheet(); change(() => store.setDay(d, rule[k]), () => homeWas(d, v.home.arrive)).then((g) => { if (g?.refused) toast('That no longer fits.', { stay: true }); }); }; }
  $('[data-try=meal]', el)?.addEventListener('click', async () => { const box = $('#meals', el); box.innerHTML = '<p class="quiet" role="status">Looking for places to eat</p>'; let got = null, gap = null; for (gap of gaps) { got = await store.ideas(gap, ['food']); if (got?.list.length) break; } if (!box.isConnected) return; box.innerHTML = got?.list.length ? got.list.map((x, i) => ideaRow(x, i, 'm')).join('') : `<p class="quiet">${got?.reached === false ? 'The nearby search did not answer. Try again in a moment.' : 'Nothing to eat fits the free time.'}</p>`; $$('[data-idea]', box).forEach((b, i) => { b.onclick = () => openIdea(gap, got.list[i]); }); });
}

// ---------- adding ----------
export function openAdd(d = null) { const el = openSheet(d == null ? 'Add places' : `Add to ${dayName(d)}`, `${d != null && store.unplaced().length ? `<h3>Not in a day yet</h3><div class="hits hits--own">${store.unplaced().map((u) => `<button class="hit" data-own="${u.place.id}"><strong>${esc(u.place.name)}</strong></button>`).join('')}</div>` : ''}<div id="add-box"></div>`); $$('[data-own]', el).forEach((b) => { b.onclick = () => { closeSheet(); makeMove(b.dataset.own, d, 99); }; }); collectPanel($('#add-box', el), { day: d, done: closeSheet }); }

// ---------- what a day asks ----------
export function openLoad(d) {
  const l = store.load(d), v = store.dayView(d), held = state.trip.byHand?.[d]; if (!v?.home) return openAdd(d); const f = dayFare(v, state.info), fare = !f ? 'None' : f.total == null ? 'Not known' : `$${f.total.toFixed(2)} each${f.all ? '' : ', plus rides not known'}`;
  const el = openSheet(dayLong(d), `${bar(d, { cls: 'bar--big', numbers: true })}<dl class="facts"><div><dt>Visits</dt><dd>${span(l.visits)}</dd></div><div><dt>Travel</dt><dd>${span(l.travel)}</dd></div><div><dt>Free between stops</dt><dd>${span(l.free)}</dd></div><div><dt>Fares</dt><dd>${fare}</dd></div><div><dt>Leave and return</dt><dd>${time(v.depart)} to ${time(v.home.arrive)}</dd></div></dl><div class="acts"><a class="btn" href="#day/${d + 1}/map">Play the day</a>${held ? `<button class="btn btn--line" data-again>Let the planner arrange ${esc(dayName(d))}</button>` : ''}</div>`, { cls: 'sheet--low' });
  $('[data-again]', el)?.addEventListener('click', () => { closeSheet(); change(() => store.arrangeAgain(d), `${dayName(d)} arranged by the planner.`); });
}

// ---------- the trip ----------
export const paceNote = (k) => `${PACES[k].stops >= 7 ? 'As much as fits, up to' : 'Aims for'} ${PACES[k].stops} stops and about ${String(PACES[k].hours).replace('.5', '½')} hours of visits and travel a day`;
export const paceRows = Object.entries(PACE).map(([k, t]) => [k, t, paceNote(k)]);
export function openTrip() {
  const t = state.trip, row = (k, name, val) => `<button class="set" data-set="${k}"><span>${name}</span><b>${esc(val)}</b></button>`;
  const el = openSheet('Trip', `<div class="sets">${row('name', 'Name', t.name || 'Your trip')}${row('dates', 'Dates', `${dayLong(0)}, ${plural(t.days, 'day')}`)}${row('hotel', 'Hotel', t.hotel.name)}${row('car', 'Car', !t.hasCar ? 'No car' : t.style === 'less' ? 'Yes, drive less' : 'Yes, fastest way')}${row('pace', 'Pace', PACE[t.pace] || 'Steady')}${row('hours', 'Day', `${time(t.dayStart)} to ${time(t.dayEnd)}`)}${t.hasCar ? row('lots', 'Your car parks', t.lots?.length ? plural(t.lots.length, 'car park') : 'None') : ''}</div><button class="btn btn--line" data-set="again">Arrange every day again</button><details><summary>Photo credits</summary>${creditList(t)}</details><p class="note">Places and maps: OpenStreetMap contributors. ${state.info ? `Timetables: ${esc([...new Set(state.info.feeds.map((x) => x.agency.split(' - ')[0]))].join(', '))}. Not included: ${esc(state.info.missing.join(', '))}.` : 'No timetable for this area yet, so public transport times are estimates.'} Walking and driving times are estimates.</p><button class="text" data-set="erase">Delete this trip</button>`);
  $$('[data-set]', el).forEach((b) => { b.onclick = () => edit(b.dataset.set); });
}
const save = (fields, said) => { closeSheet(); change(() => store.updateTrip(fields), said); };
function edit(k) {
  const t = state.trip, ok = (label = 'Save') => `<div class="acts acts--stay"><button class="btn">${label}</button></div>`, form = (title, html, run) => { const el = openSheet(title, `<form class="form">${html}</form>`); $('form', el).onsubmit = (e) => { e.preventDefault(); run(e.target, el); }; return el; };
  if (k === 'name') return form('Trip name', `<input name="n" aria-label="Trip name" value="${esc(t.name)}" maxlength="60">${ok()}`, (f) => save({ name: f.n.value.trim() }, 'Name saved.'));
  if (k === 'dates') return form('Dates', `<label class="line"><span>First day</span><input type="date" name="d" value="${t.startDate}" required></label><label class="line"><span>How many days</span><select name="n">${Array.from({ length: 10 }, (_, i) => `<option ${i + 1 === t.days ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>${ok()}`, (f) => save({ startDate: f.d.value, days: Number(f.n.value) }, 'Dates changed.'));
  if (k === 'hours') return form('When days start and end', `<div class="line"><label>Start<input type="time" name="a" value="${toInput(t.dayStart)}" required></label><label>Home by<input type="time" name="b" value="${toInput(Math.min(t.dayEnd, 1439))}" required></label></div><p class="err" role="alert"></p>${ok()}`, (f, el) => { const a = fromInput(f.a.value), b = fromInput(f.b.value); if (b - a < 180) { $('.err', el).textContent = 'Leave at least three hours between them.'; return; } save({ dayStart: a, dayEnd: b }, 'Day length changed.'); });
  if (k === 'car') return form('Will you have a car?', `${choices('c', [['fastest', 'Yes, fastest way', 'Drives when driving is quickest'], ['less', 'Yes, drive less', 'Parks once and rides where that makes sense'], ['no', 'No car', 'Walks and public transport only']], t.hasCar ? t.style : 'no')}${ok()}`, (f) => save(f.c.value === 'no' ? { hasCar: false } : { hasCar: true, style: f.c.value }, 'Travel changed.'));
  if (k === 'hotel') { const el = openSheet('Where are you staying?', search('Hotel or address')); return searchBox($('.search', el), $('.hits', el), { near, row: hit, onPick: (x) => save({ hotel: { name: x.name, lat: x.lat, lng: x.lng, address: x.address } }, `Staying at ${x.name}.`) }); }
  if (k === 'lots') { const el = openSheet('Your car parks', `<p>Add one you trust, and the planner can use it for park and ride.</p>${(t.lots || []).map((l) => `<div class="line"><b>${esc(l.name)}</b><button class="text" data-off="${esc(l.id)}">Remove</button></div>`).join('')}${search('Car park or address')}`); $$('[data-off]', el).forEach((b) => { b.onclick = () => { closeSheet(); change(() => store.removeLot(b.dataset.off), 'Car park removed.'); }; }); return searchBox($('.search', el), $('.hits', el), { near, row: hit, onPick: (x) => { closeSheet(); change(() => store.addLot(x), `${x.name} added.`); } }); }
  if (k === 'again') { closeSheet(); return change(() => store.arrangeAgain(), 'Every day arranged again.'); }
  if (k === 'erase') { const el = openSheet('Delete this trip?', '<p>Its places and days go with it. This cannot be undone.</p><div class="acts"><button class="btn" data-yes>Delete trip</button><button class="btn btn--line" data-shut>Keep it</button></div>', { cls: 'sheet--low' }); $('[data-yes]', el).onclick = () => { closeSheet(); store.erase(); history.replaceState(null, '', location.pathname); }; return; }
  if (k === 'pace') {
    const el = openSheet('How full should the days be?', `<form class="form">${choices('p', paceRows, t.pace)}<div id="peek" aria-live="polite"></div><div class="acts acts--stay"><button class="btn" disabled>Rearrange days</button><button type="button" class="btn btn--line" data-keep disabled>Keep days as they are</button></div></form>`), f = $('form', el), peek = $('#peek', el); let ask = 0;
    const over = (plan, pace) => plan.days.filter((x) => { const l = loadOf(x); return l.effort > PACES[pace].hours + 0.25 || l.stops > PACES[pace].stops; }).length, an = (pace) => `${pace === 'easy' ? 'an' : 'a'} ${pace} pace`;
    f.onchange = async () => { const mine = ++ask, pace = f.p.value; $$('.acts button', f).forEach((b) => { b.disabled = pace === t.pace; }); if (pace === t.pace) { peek.innerHTML = ''; return; } peek.innerHTML = '<p class="quiet">Working out the days</p>';
      const plan = await store.previewTrip({ pace }); if (mine !== ask || !plan) return; peek.innerHTML = `<div class="peek"><span></span><b>Now</b><b>${PACE[pace]}</b>${days().map((d) => `<span>${esc(dayName(d))}</span>${bar(d, { cls: 'bar--mid' })}${bar(d, { cls: 'bar--mid', view: plan.days[d] })}`).join('')}</div>`;
      const full = over(plan, pace); if (!full) return; const note = document.createElement('p'); note.innerHTML = `<strong>${full === t.days ? 'Every day is' : `${plural(full, 'day')} ${full === 1 ? 'is' : 'are'}`} still too full for ${an(pace)}.</strong> <span>Remove a few places or make visits shorter.</span>`; peek.append(note);
      if (t.days >= 10) return; const longer = await store.previewTrip({ pace, days: t.days + 1 }); if (mine !== ask || !longer || over(longer, pace) || longer.unplaced?.length) return;
      $('span', note).textContent = `With ${t.days + 1} days, it all fits.`; const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn--line'; b.textContent = `Make it ${t.days + 1} days`; peek.append(b);
      b.onclick = () => { closeSheet(); change(async () => { state.trip = { ...state.trip, pace, days: t.days + 1 }; return store.arrangeAgain(); }, `The trip is now ${t.days + 1} days, at ${an(pace)}.`); }; };
    f.onsubmit = (e) => { e.preventDefault(); const pace = f.p.value; closeSheet(); change(async () => { state.trip = { ...state.trip, pace }; return store.arrangeAgain(); }, () => { const n = over(state.plan, pace); return n ? `Days rearranged. ${n === t.days ? 'All' : n} ${n === 1 ? 'is' : 'are'} still fuller than ${pace}.` : `Days rearranged for ${an(pace)}.`; }); };
    $('[data-keep]', f).onclick = () => { const pace = f.p.value; closeSheet(); change(() => store.keepWithPace(pace), `${PACE[pace]} pace saved. Your days stay as they are.`); };
  }
}
