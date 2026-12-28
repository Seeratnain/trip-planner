import { search, parseLine, directionsUrl, placeUrl } from './places.js';
import { packFor } from './travel.js';
import { weekdayOf, releaseDays } from './planner.js';
import { drawMap } from './map.js';
import la from '../data/la.js';
import example from '../data/example.js';

const KEY = 'day-planner-v1';
const PACKS = [la];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PRIORITY = { must: 'Must visit', want: 'Would like to', maybe: 'If there is time' };
const MODE = {
  walk: 'Walk', drive: 'Drive', transit: 'Take transit',
  parkride: 'Park, then ride', fetch: 'Go back to the car, then drive',
};

const $ = (s, root = document) => root.querySelector(s);
const view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uid = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

let trip = load();
let plan = null;
let planError = false;
let review = []; // imported lines waiting to be confirmed
let found = null; // latest place search
let hotelFound = null;
let lotFound = null;
let draftHotel = null;
let importing = false;
let editing = null;

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(trip)); } catch { toast('This browser could not save your trip.'); }
}

// ---------- planning, off the main thread ----------
const worker = new Worker(new URL('./planner.worker.js', import.meta.url), { type: 'module' });
let job = 0;
worker.onmessage = ({ data }) => {
  if (data.id !== job) return;
  plan = data.plan || null;
  planError = Boolean(data.error);
  if (data.error) console.error(data.error);
  if (plan?.failedHolds) {
    trip = releaseDays(trip, plan.failedHolds);
    save();
    toast('That choice makes the day too long, so the planner picked again.');
  }
  if (route().tab === 'plan') render();
};
worker.onerror = () => { planError = true; if (route().tab === 'plan') render(); };

function replan() {
  save();
  plan = null;
  planError = false;
  job += 1;
  if (trip?.places.length) worker.postMessage({ id: job, trip });
}

// ---------- formatting ----------
const clock = (m) => {
  const t = Math.round(m) % 1440;
  const h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
const span = (m) => {
  const t = Math.round(m);
  if (t < 60) return `${t} min`;
  return t % 60 ? `${Math.floor(t / 60)} h ${t % 60} min` : `${t / 60} h`;
};
const short = (m) => span(m).replace(' h', 'h').replace(' min', 'm');
const toInput = (m) => (m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const fromInput = (v) => { if (!v) return null; const [h, m] = v.split(':').map(Number); return h * 60 + m; };
const dateOf = (day) => { const d = new Date(`${trip.startDate}T12:00:00`); d.setDate(d.getDate() + day); return d; };
const dayLabel = (day) => dateOf(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const localIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const soon = () => { const d = new Date(); d.setDate(d.getDate() + 14); return localIso(d); };
const pack = () => (trip ? packFor(trip.hotel, PACKS) : null);

// ---------- routing between screens ----------
function route() {
  const [tab, day] = location.hash.slice(1).split('/');
  return { tab: ['plan', 'places', 'trip'].includes(tab) ? tab : 'plan', day: Math.max(0, (Number(day) || 1) - 1) };
}

function render() {
  const r = route();
  const screen = trip ? r.tab : 'start';
  $('#shell').dataset.view = screen;
  $('#tripName').textContent = trip?.name || 'Day planner';
  $('.tabs').hidden = !trip;
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.tab === screen) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (screen === 'start') view.innerHTML = startScreen();
  if (screen === 'places') view.innerHTML = placesScreen();
  if (screen === 'trip') view.innerHTML = tripScreen();
  if (screen === 'plan') {
    const day = Math.min(r.day, trip.days - 1);
    view.innerHTML = planScreen(day);
    drawMap(trip, plan?.days[day] || null);
  }
}

// ---------- start and trip settings ----------
function startScreen() {
  return `<div class="stack stack--l">
    <div class="stack">
      <h1>Plan days that work</h1>
      <p class="lead">Add the places you saved. Get an order, a way to travel each leg, and a car you can find again.</p>
      <div><button type="button" class="btn" data-do="example">Try the Los Angeles example</button></div>
    </div>
    ${tripForm(null)}
  </div>`;
}

function tripForm(t) {
  const hotel = draftHotel || t?.hotel;
  return `<form class="stack" data-form="trip" novalidate>
    <h2>${t ? 'Trip details' : 'Start your own trip'}</h2>
    <div class="field"><label for="tName">Trip name</label>
      <input id="tName" name="name" autocomplete="off" value="${esc(t?.name || '')}" placeholder="Spring break in LA"></div>
    <div class="field"><label for="tHotel">Where are you staying?</label>
      <div class="list__top"><input id="tHotel" name="hotelQuery" autocomplete="off" value="${esc(hotel?.name || '')}" placeholder="Hotel name or address, and city">
      <button type="button" class="btn" data-do="findHotel">Find</button></div>
      <div id="hotelResults">${resultList(hotelFound, 'pickHotel')}</div>
      ${hotel ? `<p class="note">Using ${esc(hotel.name)}${hotel.address ? `, ${esc(shortAddress(hotel))}` : ''}</p>` : ''}
      <p class="err" id="hotelErr"></p></div>
    <div class="grid2">
      <div class="field"><label for="tStart">First day</label><input id="tStart" name="startDate" type="date" value="${t?.startDate || soon()}"></div>
      <div class="field"><label for="tDays">Number of days</label><input id="tDays" name="days" type="number" inputmode="numeric" min="1" max="10" value="${t?.days || 3}"></div>
      <div class="field"><label for="tFrom">Leave from</label><input id="tFrom" name="dayStart" type="time" value="${toInput(t?.dayStart ?? 540)}"></div>
      <div class="field"><label for="tTo">Back by</label><input id="tTo" name="dayEnd" type="time" value="${toInput(t?.dayEnd ?? 1320)}"></div>
    </div>
    <p class="err" id="timeErr"></p>
    <label class="check"><input type="checkbox" name="hasCar" ${t?.hasCar ?? true ? 'checked' : ''}> We have a car on this trip</label>
    <fieldset><legend>What matters more?</legend>
      <label class="check"><input type="radio" name="style" value="fastest" ${t?.style !== 'less' ? 'checked' : ''}> Fastest travel</label>
      <label class="check"><input type="radio" name="style" value="less" ${t?.style === 'less' ? 'checked' : ''}> Less driving and parking</label>
    </fieldset>
    <div><button class="btn btn--primary">${t ? 'Save and replan' : 'Create trip'}</button></div>
  </form>`;
}

function tripScreen() {
  const p = pack();
  return `<div class="stack stack--l">
    <h1>Trip</h1>
    ${tripForm(trip)}
    <section class="stack"><h2>Park and ride</h2>
      <p>${p
        ? `${p.lots.length} ${p.system} station lots are built in for ${p.name}. Rates were read from <a href="${p.lotSource}" target="_blank" rel="noopener">Metro's parking page</a> on ${p.checked}. The app cannot see whether a lot is full.`
        : 'There is no built-in station parking for this city yet. Add a car park you trust and the planner will use it.'}</p>
      <form class="field" data-form="lot"><label for="lotQ">Add your own car park</label>
        <div class="list__top"><input id="lotQ" name="q" autocomplete="off" placeholder="Name or address"><button class="btn">Find</button></div></form>
      ${resultList(lotFound, 'pickLot')}
      ${(trip.lots || []).length ? `<ul class="list">${trip.lots.map((l) => `<li><div class="list__top"><span>${esc(l.name)}</span><button type="button" class="link" data-do="dropLot" data-id="${l.id}">Remove</button></div></li>`).join('')}</ul>` : ''}
    </section>
    <section class="stack"><h2>Start over</h2>
      <p>Your trip is saved only in this browser.</p>
      <div><button type="button" class="btn" data-do="reset">Delete this trip</button></div></section>
  </div>`;
}

const shortAddress = (r) => r.address.split(', ').filter((x) => x !== r.name).slice(0, 4).join(', ');

function resultList(state, action) {
  if (!state) return '';
  if (state.busy) return '<p class="note" role="status">Searching</p>';
  if (state.error) return `<p class="err" role="alert">${esc(state.error)}</p>`;
  if (!state.items.length) return '<p class="note" role="status">Nothing found. Try adding the city, or paste a full Google Maps link.</p>';
  return `<div class="opts">${state.items.map((r, i) => `<button type="button" class="opt" data-do="${action}" data-i="${i}"><b>${esc(r.name)}</b><span>Use</span><small>${esc(shortAddress(r))}</small></button>`).join('')}</div>
    <p class="note">Search by <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></p>`;
}

// ---------- places ----------
function placesScreen() {
  const order = { must: 0, want: 1, maybe: 2 };
  const list = [...trip.places].sort((a, b) => order[a.priority] - order[b.priority]);
  return `<div class="stack stack--l">
    <h1>Places</h1>
    <section class="stack">
      <form class="field" data-form="search"><label for="q">Search for a place</label>
        <div class="list__top"><input id="q" name="q" type="search" autocomplete="off" value="${esc(found?.query || '')}" placeholder="The Broad"><button class="btn">Search</button></div></form>
      ${resultList(found, 'pickPlace')}
      <details ${review.length || importing ? 'open' : ''} class="alts"><summary>Paste a list instead</summary>
        <form class="stack" data-form="import"><div class="field"><label for="paste">One place per line: a name or a full Google Maps link</label>
          <textarea id="paste" name="text" placeholder="Griffith Observatory&#10;Grand Central Market"></textarea></div>
          <div><button class="btn" ${importing ? 'disabled' : ''}>${importing ? 'Looking up places' : 'Look these up'}</button></div></form>
      </details>
      ${reviewPanel()}
    </section>
    <section class="stack">
      <div class="row"><h2>${list.length ? `${list.length} saved` : 'Nothing saved yet'}</h2></div>
      ${list.length ? `<ul class="list">${list.map(placeRow).join('')}</ul>
        <div><a class="btn btn--primary" href="#plan">See the plan</a></div>`
        : '<p>Search above, or paste the list from your notes. Each place you add joins the plan.</p>'}
    </section>
  </div>`;
}

function reviewPanel() {
  if (!review.length) return '';
  const ready = review.filter((r) => r.match).length;
  return `<form class="box" data-form="review"><h2>Check the matches</h2>
    <ul class="list">${review.map((r, i) => `<li>${r.match
      ? `<label class="check"><input type="checkbox" name="ok" value="${i}" checked> <span><b>${esc(r.match.name)}</b><br>${esc(r.match.address ? shortAddress(r.match) : 'Location taken from your link')}</span></label>`
      : `<span>${esc(r.text)}</span><span class="${r.pending ? 'note' : 'err'}">${esc(r.pending ? 'Searching' : r.problem)}</span>`}</li>`).join('')}</ul>
    <div class="row"><button class="btn" ${ready && !importing ? '' : 'disabled'}>Add ticked places</button>
      <button type="button" class="link" data-do="clearReview">Discard</button></div></form>`;
}

function placeRow(p) {
  const facts = [span(p.duration)];
  if (p.fixedTime != null) facts.push(`booked for ${clock(p.fixedTime)}`);
  else if (p.open != null || p.close != null) facts.push(`open ${clock(p.open ?? 0)} to ${p.close == null ? 'late' : clock(p.close)}`);
  if (p.day != null) facts.push(`on ${dayLabel(p.day)}`);
  return `<li><div class="list__top"><div><h3>${esc(p.name)}</h3><p class="note">${PRIORITY[p.priority]}, ${facts.join(', ')}</p></div>
    <button type="button" class="btn" data-do="edit" data-id="${p.id}" aria-expanded="${editing === p.id}">${editing === p.id ? 'Close' : 'Edit'}</button></div>
    ${editing === p.id ? placeForm(p) : ''}</li>`;
}

function placeForm(p) {
  const opt = (v, label, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;
  return `<form class="box" data-form="place" data-id="${p.id}" novalidate>
    <div class="field"><label for="pName">Name</label><input id="pName" name="name" autocomplete="off" value="${esc(p.name)}"></div>
    <div class="grid2">
      <div class="field"><label for="pPri">Priority</label><select id="pPri" name="priority">${Object.entries(PRIORITY).map(([v, l]) => opt(v, l, p.priority)).join('')}</select></div>
      <div class="field"><label for="pDur">Minutes there</label><input id="pDur" name="duration" type="number" inputmode="numeric" min="10" max="720" step="5" value="${p.duration}"></div>
      <div class="field"><label for="pOpen">Opens</label><input id="pOpen" name="open" type="time" value="${toInput(p.open)}"></div>
      <div class="field"><label for="pClose">Closes</label><input id="pClose" name="close" type="time" value="${toInput(p.close)}"></div>
      <div class="field"><label for="pFix">Booked time</label><input id="pFix" name="fixedTime" type="time" value="${toInput(p.fixedTime)}"></div>
      <div class="field"><label for="pDay">Day</label><select id="pDay" name="day">${opt('', 'Any day', p.day ?? '')}${Array.from({ length: trip.days }, (_, d) => opt(d, dayLabel(d), p.day ?? '')).join('')}</select></div>
      <div class="field"><label for="pPark">Parking there</label><select id="pPark" name="parking">${opt('easy', 'Easy', p.parking)}${opt('normal', 'Normal', p.parking)}${opt('hard', 'Hard', p.parking)}</select></div>
      <div class="field"><label for="pLink">Saved from</label><input id="pLink" name="link" type="url" inputmode="url" autocomplete="off" value="${esc(p.link)}" placeholder="Reel or web link"></div>
    </div>
    <fieldset><legend>Closed on</legend>${WEEKDAYS.map((w, i) => `<label class="check"><input type="checkbox" name="closed" value="${i}" ${p.closedDays.includes(i) ? 'checked' : ''}> ${w}</label>`).join('')}</fieldset>
    <p class="err" id="placeErr" role="alert"></p>
    <div class="row"><button class="btn">Save place</button><button type="button" class="link" data-do="remove" data-id="${p.id}">Remove from trip</button></div>
  </form>`;
}

const newPlace = (r, extra = {}) => ({
  id: uid(), name: r.name, address: r.address || '', lat: r.lat, lng: r.lng, link: r.link || '',
  priority: 'want', duration: 60, open: null, close: null, closedDays: [], fixedTime: null, day: null, parking: 'normal', ...extra,
});

// ---------- the plan ----------
function planScreen(day) {
  if (!trip.places.length) {
    return `<div class="stack"><h1>No places yet</h1><p>Add the places you want to visit and the days fill in here.</p>
      <div><a class="btn btn--primary" href="#places">Add places</a></div></div>`;
  }
  const picker = `<nav class="days" aria-label="Days">${Array.from({ length: trip.days }, (_, d) => `<a href="#plan/${d + 1}" ${d === day ? 'aria-current="page"' : ''}><b>Day ${d + 1}</b>${dayLabel(d)}</a>`).join('')}</nav>`;
  if (planError) return `<div class="stack">${picker}<h1>The plan could not be made</h1><p>Your places are safe. Try again, or remove the last place you changed.</p><div><button type="button" class="btn btn--primary" data-do="retry">Try again</button></div></div>`;
  if (!plan) return `<div class="stack">${picker}<p class="note" role="status">Working out the best order</p></div>`;

  const d = plan.days[day];
  const legs = d.home ? [...d.stops, d.home] : [];
  const driving = legs.flatMap((l) => l.option.steps).filter((s) => s.kind === 'drive').reduce((s, x) => s + x.minutes, 0);
  return `<div class="stack">
    ${picker}
    ${trip.example ? '<p class="note">Example trip. Visit lengths and opening hours are samples, so check them before you go.</p>' : ''}
    ${trip.hold?.[day] ? `<p class="note">You chose transport on this day, so its order stays put. <button type="button" class="link" data-do="release" data-day="${day}">Let the planner choose again</button></p>` : ''}
    ${d.stops.length ? `
      <h1 class="visually-hidden">Day ${day + 1}, ${dayLabel(day)}</h1>
      <dl class="totals"><div><dt>Stops</dt><dd>${d.stops.length}</dd></div><div><dt>Travel</dt><dd>${short(d.travelMinutes)}</dd></div>
        <div><dt>${trip.hasCar ? 'Driving' : 'Free time'}</dt><dd>${short(trip.hasCar ? driving : d.freeMinutes)}</dd></div></dl>
      <p class="note">Travel times are estimates, not live traffic. Open a leg in Google Maps before you set off.</p>
      <ol class="line">${d.stops.map((s, i) => legView(s, s.place) + stopView(s, i)).join('')}
        ${legView(d.home, { id: 'home', name: trip.hotel.name })}
        <li class="stop"><div class="stop__time">${clock(d.home.arrive)}</div><div><h3>Back at ${esc(trip.hotel.name)}</h3></div></li></ol>`
      : '<h1>A free day</h1><p>Nothing needed this day. Pin a place to it from Places if you want to use it.</p>'}
    ${leftOut()}
  </div>`;
}

function leftOut() {
  if (!plan.unplaced.length) return '';
  return `<section class="box"><h2>Did not fit</h2><ul class="list">${plan.unplaced.map(({ place, reason }) => `<li><h3>${esc(place.name)}</h3><p>${esc(reason)}</p></li>`).join('')}</ul>
    <p class="note">Shorten a visit, lower another place's priority, or add a day.</p></section>`;
}

function stopView(s, i) {
  const p = s.place;
  return `<li class="stop"><div class="stop__time">${clock(s.begin)}<span>${span(p.duration)}</span></div><div>
    <h3><a href="${esc(placeUrl(p))}" target="_blank" rel="noopener">${i + 1}. ${esc(p.name)}</a></h3>
    <p class="note">${PRIORITY[p.priority]}${p.fixedTime != null ? ', booked time' : ''}${s.wait >= 10 ? `, ${span(s.wait)} free before it` : ''}</p>
    ${/^https?:\/\//i.test(p.link) ? `<a class="link" href="${esc(p.link)}" target="_blank" rel="noopener">Why I saved it</a>` : ''}</div></li>`;
}

function legView(leg, to) {
  const o = leg.option;
  const fastest = leg.all.reduce((a, b) => (b.minutes < a.minutes ? b : a));
  const gap = Math.round(o.minutes - fastest.minutes);
  const why = leg.forced ? 'Your choice.'
    : gap >= 5 ? `${MODE[fastest.mode]} is ${gap} min quicker here, but ${trip.style === 'less' && ['drive', 'fetch'].includes(fastest.mode) ? 'you asked for less driving.' : 'works out worse over the whole day.'}` : '';
  const others = [...leg.all].sort((a, b) => a.minutes - b.minutes);
  return `<li class="leg"><p><span class="leg__head">${MODE[o.mode]}, ${span(o.minutes)}</span><br><span class="note">Leave ${clock(leg.depart)}. ${why}</span></p>
    <ul class="steps">${o.steps.map((s) => stepView(s)).join('')}</ul>
    ${carPlate(leg)}
    ${others.length > 1 || leg.forced ? `<details class="alts"><summary>Compare ${others.length} ways</summary>
      <div class="opts">${others.map((x) => `<button type="button" class="opt" data-do="mode" data-key="${esc(`${leg.from.id}>${to.id}`)}" data-mode="${x.mode}" aria-pressed="${x.mode === o.mode}"><b>${MODE[x.mode]}</b><span>${span(x.minutes)}</span><small>${optionNote(x)}</small></button>`).join('')}</div></details>` : ''}</li>`;
}

function optionNote(o) {
  const drive = o.steps.filter((s) => s.kind === 'drive').reduce((a, s) => a + s.minutes, 0);
  if (o.mode === 'parkride') return `Park at ${esc(o.lot.name)}, ${span(drive)} of driving`;
  if (o.mode === 'drive') return `${span(drive)} of driving, the rest is parking`;
  if (o.mode === 'fetch') return `Collect the car from ${esc(o.steps[0].to.id === 'home' ? 'the hotel' : o.steps[0].to.name)}`;
  if (o.guess) return 'Rough guess, check Google Maps for the route';
  if (o.mode === 'transit') return transitText(o.steps[0].transit);
  return 'On foot';
}

function transitText(t) {
  if (t.kind !== 'rail') return 'Bus or train, rough guess';
  const swatch = (id) => { const l = la.lines.find((x) => x.id === id); return `<span class="sw" style="--line:${l.color}"></span>${id} Line`; };
  return `${t.lines.map(swatch).join(' then ')}, ${esc(t.board)} to ${esc(t.alight)}`;
}

function stepView(s) {
  const go = (kind) => `<a class="link" href="${esc(directionsUrl(s.from, s.to, kind))}" target="_blank" rel="noopener">Google Maps</a>`;
  if (s.kind === 'park') return `<li><span>${s.at.id === 'home' ? 'Park at the hotel' : s.at.id.startsWith('lot:') ? 'Park and walk to the platform' : 'Find parking'}, ${span(s.minutes)}</span></li>`;
  if (s.kind === 'transit') return `<li><span>${transitText(s.transit)}, ${span(s.minutes)}</span>${go('transit')}</li>`;
  return `<li><span>${s.kind === 'walk' ? 'Walk' : 'Drive'} to ${esc(s.to.id === 'home' ? 'the hotel' : s.to.name)}, ${span(s.minutes)}</span>${go(s.kind)}</li>`;
}

// The sign that says where the car is, shown whenever you leave it or go back for it.
function carPlate(leg) {
  const o = leg.option;
  if (o.mode === 'parkride') {
    const l = o.lot;
    const weekend = [0, 6].includes(weekdayOf(trip.startDate, plan.days.find((d) => d.stops.includes(leg) || d.home === leg).day));
    const price = !l.checked ? 'Your own car park, so check its price and hours.'
      : l.rate === 0 ? `Free, ${l.spaces} spaces when it is not full.`
        : weekend && l.weekendFree ? `Listed as free on weekends, otherwise $${l.rate} a day.`
          : `$${l.rate} a day, ${l.spaces} spaces when it is not full.`;
    return `<div class="plate"><strong>Car stays at ${esc(l.name)}</strong>${price}${l.event ? ' Event prices can apply.' : ''}</div>`;
  }
  if (o.mode === 'fetch') {
    const c = o.steps[0].to;
    return `<div class="plate"><strong>Collect the car</strong>It is at ${esc(c.id === 'home' ? 'the hotel' : c.name)}.</div>`;
  }
  if (leg.carBefore && leg.carBefore.id === leg.from.id && leg.from.id !== 'home' && ['walk', 'transit'].includes(o.mode)) {
    return `<div class="plate"><strong>Leave the car here</strong>It stays at ${esc(leg.from.name)}.</div>`;
  }
  if (leg.carBefore?.id === 'home' && leg.from.id === 'home') {
    return o.mode === 'walk' || o.mode === 'transit' ? '<div class="plate"><strong>Leave the car at the hotel</strong>You will not need it for this leg.</div>' : '';
  }
  return '';
}

// ---------- messages ----------
let toastTimer;
function toast(text, undo) {
  const el = $('#toast');
  el.textContent = text;
  if (undo) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: 'Undo' });
    b.onclick = () => { undo(); el.hidden = true; };
    el.append(b);
  }
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 7000);
}

// ---------- actions ----------
async function runSearch(set, query, near) {
  if (!query.trim()) return;
  set({ busy: true, query, items: [] });
  try {
    let items = await search(query, near);
    if (!items.length && near) items = await search(query, null);
    set({ query, items });
  } catch (e) {
    set({ query, items: [], error: `${e.message} Check your connection and try again.` });
  }
}
// Repaint search results without wiping what is typed in the rest of the form.
const hotelSet = (s) => { hotelFound = s; const box = $('#hotelResults'); if (box) box.innerHTML = resultList(s, 'pickHotel'); };
const setAndRender = (assign, tab) => (s) => { assign(s); if (route().tab === tab) render(); };

function pointFrom(text) {
  const r = parseLine(text);
  return r?.kind === 'point' ? r : null;
}

async function importList(text) {
  const lines = text.split(/\r?\n/).map((t) => ({ text: t.trim(), line: parseLine(t) })).filter((x) => x.line).slice(0, 40);
  if (!lines.length) { toast('Paste at least one place first.'); return; }
  review = lines.map(({ text: t, line }) => {
    if (line.kind === 'point') return { text: t, match: line };
    if (line.kind === 'short') return { text: t, problem: 'Short links hide the place. Open it, then copy the full address-bar link, or type the name.' };
    if (line.kind === 'link') return { text: t, problem: 'The app cannot read this page. Type the place name instead.' };
    return { text: t, name: line.name, link: line.link, pending: true };
  });
  importing = true;
  const mine = review;
  const paint = () => { if (review === mine && route().tab === 'places') render(); };
  paint();
  for (const r of mine) {
    if (!r.pending) continue;
    if (review !== mine) return;
    try {
      const [hit] = await search(r.name, trip.hotel, 1);
      if (hit) r.match = { ...hit, link: r.link };
      else r.problem = 'Not found near your hotel. Search for it above.';
    } catch { r.problem = 'Search failed. Try again in a moment.'; }
    r.pending = false;
    paint();
  }
  if (review === mine) { importing = false; paint(); }
}

const actions = {
  example() { trip = { ...example(soon()), style: 'fastest' }; draftHotel = null; replan(); location.hash = '#plan'; render(); },
  findHotel() {
    const q = $('#tHotel').value;
    const direct = pointFrom(q);
    if (direct) { draftHotel = { name: direct.name, lat: direct.lat, lng: direct.lng, address: '' }; hotelSet({ items: [draftHotel] }); return; }
    runSearch(hotelSet, q, null);
  },
  pickHotel(b) {
    const r = hotelFound.items[b.dataset.i];
    draftHotel = { name: r.name, lat: r.lat, lng: r.lng, address: r.address };
    $('#tHotel').value = r.name;
    $('#hotelErr').textContent = '';
    $('#hotelResults').innerHTML = `<p class="note" role="status">Using ${esc(r.name)}, ${esc(shortAddress(r))}</p>`;
    hotelFound = null;
  },
  pickPlace(b) {
    const p = newPlace(found.items[b.dataset.i]);
    trip.places.push(p); found = null; editing = p.id; replan(); render();
    toast(`${p.name} added. Set how long you need there.`);
  },
  pickLot(b) {
    const r = lotFound.items[b.dataset.i];
    trip.lots = [...(trip.lots || []), { id: `own:${uid()}`, name: r.name, lat: r.lat, lng: r.lng }];
    lotFound = null; replan(); render();
  },
  dropLot(b) { trip.lots = trip.lots.filter((l) => l.id !== b.dataset.id); replan(); render(); },
  clearReview() { review = []; importing = false; render(); },
  edit(b) { editing = editing === b.dataset.id ? null : b.dataset.id; render(); $(`[data-do="edit"][data-id="${b.dataset.id}"]`)?.focus(); },
  remove(b) {
    const before = [...trip.places];
    const p = before.find((x) => x.id === b.dataset.id);
    trip.places = before.filter((x) => x !== p); replan(); render();
    toast(`${p.name} removed.`, () => { trip.places = before; replan(); render(); });
  },
  mode(b) {
    if (!plan) return;
    const day = Math.min(route().day, trip.days - 1);
    trip.hold = { ...trip.hold, [day]: plan.days[day].stops.map((s) => s.place.id) };
    trip.legModes = { ...trip.legModes, [b.dataset.key]: b.dataset.mode };
    replan(); render();
  },
  release(b) { trip = releaseDays(trip, [Number(b.dataset.day)]); replan(); render(); },
  retry() { replan(); render(); },
  reset() {
    const before = trip;
    trip = null; plan = null; draftHotel = null; review = []; job += 1;
    localStorage.removeItem(KEY); location.hash = ''; render();
    toast('Trip deleted.', () => { trip = before; replan(); render(); });
  },
};

const forms = {
  trip(f) {
    const v = Object.fromEntries(new FormData(f));
    const typed = v.hotelQuery.trim();
    const hotel = draftHotel || trip?.hotel;
    if (!hotel || typed !== hotel.name) {
      $('#hotelErr').textContent = typed ? 'Press Find, then choose the right match.' : 'Add where you are staying, so days start and end there.';
      $('#tHotel').focus(); return;
    }
    const dayStart = fromInput(v.dayStart), dayEnd = fromInput(v.dayEnd);
    if (dayStart == null || dayEnd == null || dayEnd - dayStart < 120 || !v.startDate) {
      $('#timeErr').textContent = 'Pick a first day, and leave at least two hours between setting off and getting back.'; $('#tFrom').focus(); return;
    }
    const days = Math.min(10, Math.max(1, Math.round(Number(v.days)) || 1));
    const base = trip || { places: [], lots: [], legModes: {}, hold: {} };
    const isNew = !trip;
    trip = { ...base, name: v.name.trim() || 'My trip', hotel, startDate: v.startDate, days, dayStart, dayEnd, hasCar: 'hasCar' in v, style: v.style };
    trip.places.forEach((p) => { if (p.day != null && p.day >= days) p.day = null; });
    draftHotel = null; hotelFound = null; replan();
    location.hash = isNew ? '#places' : '#plan'; render();
  },
  search(f) { runSearch(setAndRender((s) => { found = s; }, 'places'), f.q.value, trip.hotel); },
  lot(f) { runSearch(setAndRender((s) => { lotFound = s; }, 'trip'), f.q.value, trip.hotel); },
  import(f) { importList(f.text.value); },
  review(f) {
    const picked = new FormData(f).getAll('ok').map((i) => review[i].match);
    trip.places.push(...picked.map((m) => newPlace(m)));
    review = []; replan(); render();
    toast(`${picked.length} ${picked.length === 1 ? 'place' : 'places'} added.`);
  },
  place(f) {
    const p = trip.places.find((x) => x.id === f.dataset.id);
    const v = Object.fromEntries(new FormData(f));
    const duration = Math.round(Number(v.duration));
    const open = fromInput(v.open), close = fromInput(v.close), fixedTime = fromInput(v.fixedTime);
    const problem = !v.name.trim() ? 'Give the place a name.'
      : !(duration >= 10 && duration <= 720) ? 'Time there must be between 10 and 720 minutes.'
        : open != null && close != null && close <= open ? 'Closing time must be after opening time. For places open past midnight, leave it blank.'
          : fixedTime != null && ((open != null && fixedTime < open) || (close != null && fixedTime + duration > close)) ? 'The booked visit falls outside its opening hours.' : '';
    if (problem) { $('#placeErr').textContent = problem; return; }
    Object.assign(p, { name: v.name.trim(), priority: v.priority, duration, open, close, fixedTime, parking: v.parking, link: v.link.trim(),
      day: v.day === '' ? null : Number(v.day), closedDays: new FormData(f).getAll('closed').map(Number) });
    editing = null; replan(); render(); toast(`${p.name} saved.`);
  },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]');
  if (b) actions[b.dataset.do](b);
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-form]');
  if (f) { e.preventDefault(); forms[f.dataset.form](f); }
});
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

if (trip) replan();
render();
