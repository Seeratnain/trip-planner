// Shared by all three design studies: the trip store and the untouched planning engine.
// A study only draws. Everything here calls the app's own modules in ../../app.
import { search, parseLine, directionsUrl, placeUrl } from '../../app/js/places.js';
import { packFor, km } from '../../app/js/travel.js';
import { weekdayOf, releaseDays } from '../../app/js/planner.js';
import la from '../../app/data/la.js';
import example from '../../app/data/example.js';
import { photoFor, findPhoto, remember, src, PHOTOS } from './photos.js';

export { search, parseLine, directionsUrl, placeUrl, km, photoFor, findPhoto, src, PHOTOS };
const PACKS = [la];
export const PRIORITY = { must: 'Must visit', want: 'Would like to', maybe: 'If there is time' };

export function createStore(name) {
  const KEY = `study-${name}`;
  const listeners = new Set();
  const state = { trip: null, plan: null, planning: false, error: false, notice: '' };
  try { state.trip = JSON.parse(localStorage.getItem(KEY)); } catch { /* start empty */ }
  state.trip?.places.forEach((p) => p.photo && remember(p.id, p.photo));

  const tell = (what) => listeners.forEach((f) => f(state, what));
  const save = () => { try { if (state.trip) localStorage.setItem(KEY, JSON.stringify(state.trip)); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

  const worker = new Worker(new URL('../../app/js/planner.worker.js', import.meta.url), { type: 'module' });
  let job = 0;
  worker.onmessage = ({ data }) => {
    if (data.id !== job) return;
    state.planning = false;
    state.error = Boolean(data.error);
    state.notice = '';
    if (data.plan) {
      state.plan = data.plan;
      if (data.plan.failedHolds) {
        state.trip = releaseDays(state.trip, data.plan.failedHolds);
        state.notice = 'That makes the day too long, so the plan went back to the best fit.';
        save();
      }
    }
    tell('plan');
    pictures();
  };
  worker.onerror = () => { state.planning = false; state.error = true; tell('plan'); };

  function replan() {
    save();
    job += 1;
    state.error = false;
    if (state.trip?.places.length) { state.planning = true; worker.postMessage({ id: job, trip: state.trip }); }
    else { state.plan = null; state.planning = false; }
    tell('trip');
  }

  // Pictures for places the traveller added. Each is looked up once and kept with the trip; the plan never waits for them.
  let looking = false;
  async function pictures() {
    if (looking || !state.trip) return;
    looking = true; let any = false; const tried = new Set();
    for (;;) {
      const next = state.trip?.places.filter((p) => p.photo === undefined && !photoFor(p) && !tried.has(p.id)).slice(0, 4) || [];
      if (!next.length) break;
      const got = await Promise.all(next.map(async (p) => { tried.add(p.id); return [p.id, await findPhoto(p)]; }));
      const by = Object.fromEntries(got);
      if (!state.trip) break;
      state.trip = { ...state.trip, places: state.trip.places.map((p) => (p.id in by ? { ...p, photo: by[p.id] } : p)) }; save();
      any ||= got.some(([, x]) => x);
    }
    looking = false; if (any && state.trip && !state.planning) tell('photos');
  }

  const what = { plan: null, seen: new Map(), wait: new Map(), n: 0, worker: null };
  const blank = { places: [], lots: [], legModes: {}, hold: {}, days: 3, hasCar: true, dayStart: 540, dayEnd: 1320, style: 'fastest' };
  const api = {
    state,
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
    start: () => { if (state.trip) replan(); },
    loadExample(changes = {}) { state.plan = null; state.trip = { hold: {}, style: 'fastest', ...example(soon()), ...changes }; replan(); },
    create(fields) { state.plan = null; state.trip = { ...blank, startDate: soon(), ...fields }; replan(); },
    updateTrip(fields) {
      const t = { ...state.trip, ...fields };
      t.places = t.places.map((p) => (p.day != null && p.day >= t.days ? { ...p, day: null } : p));
      state.trip = t; replan();
    },
    addPlace(r, extra = {}) {
      const p = { id: uid(), name: r.name, address: r.address || '', lat: r.lat, lng: r.lng, link: r.link || '', priority: 'want', duration: 60,
        open: null, close: null, closedDays: [], fixedTime: null, day: null, parking: 'normal', ...extra };
      state.trip = { ...state.trip, places: [...state.trip.places, p] }; replan(); return p;
    },
    updatePlace(id, fields) { state.trip = { ...state.trip, places: state.trip.places.map((p) => (p.id === id ? { ...p, ...fields } : p)) }; replan(); },
    /** Returns a function that puts the place back. */
    removePlace(id) {
      const before = state.trip.places;
      state.trip = { ...state.trip, places: before.filter((p) => p.id !== id) }; replan();
      return () => { state.trip = { ...state.trip, places: before }; replan(); };
    },
    chooseMode(day, key, mode) {
      state.trip = { ...state.trip, hold: { ...state.trip.hold, [day]: state.plan.days[day].stops.map((s) => s.place.id) }, legModes: { ...state.trip.legModes, [key]: mode } };
      replan();
    },
    /** What each way of travelling does to the rest of that day: {mode: {back, fits}}. Same engine, same rules as choosing it. */
    whatIf(day, key, modes) {
      const plan = state.plan, trip = state.trip, ids = plan.days[day].stops.map((s) => s.place.id);
      if (what.plan !== plan) { what.plan = plan; what.seen = new Map(); }
      return Promise.all(modes.map((mode) => {
        const k = `${day}|${key}|${mode}`;
        if (!what.seen.has(k)) what.seen.set(k, new Promise((done) => {
          what.worker ||= Object.assign(new Worker(new URL('../../app/js/planner.worker.js', import.meta.url), { type: 'module' }), { onmessage: ({ data }) => { what.wait.get(data.id)?.(data.plan); what.wait.delete(data.id); } });
          const id = (what.n += 1); what.wait.set(id, (p) => { const d = p?.days[day]; done({ back: d?.home?.arrive ?? null, fits: Boolean(p) && !p.failedHolds && d?.stops.length === ids.length }); });
          what.worker.postMessage({ id, trip: { ...trip, places: trip.places.filter((p) => ids.includes(p.id)), hold: { [day]: ids }, legModes: { ...trip.legModes, [key]: mode } } });
        }));
        return what.seen.get(k).then((r) => [mode, r]);
      })).then(Object.fromEntries);
    },
    releaseDay(day) { state.trip = releaseDays(state.trip, [day]); replan(); },
    addLot(r) { state.trip = { ...state.trip, lots: [...(state.trip.lots || []), { id: `own:${uid()}`, name: r.name, lat: r.lat, lng: r.lng }] }; replan(); },
    removeLot(id) { state.trip = { ...state.trip, lots: state.trip.lots.filter((l) => l.id !== id) }; replan(); },
    reset() { job += 1; Object.assign(state, { trip: null, plan: null, planning: false, error: false }); save(); tell('trip'); },
    retry: replan,
    pack: () => (state.trip ? packFor(state.trip.hotel, PACKS) : null),
    dayView: (d) => dayView(state, d),
    whereIs: (placeId) => {
      if (!state.plan) return null;
      for (const d of state.plan.days) { const i = d.stops.findIndex((s) => s.place.id === placeId); if (i >= 0) return { day: d.day, index: i, begin: d.stops[i].begin }; }
      return null;
    },
    unplaced: () => state.plan?.unplaced || [],
  };
  return api;
}

/** The town a hotel stands in, for naming the trip. Address text alone cannot tell a city from its county. */
export async function cityOf(place) {
  try {
    const r = await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=${place.lat}&lon=${place.lng}`)).json();
    return r.address?.city || r.address?.town || r.address?.village || r.name || '';
  } catch { return ''; }
}

const uid = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---------- a day, described in plain values a designer can lay out ----------
export function dayView(state, day) {
  const d = state.plan?.days[day];
  if (!d) return null;
  const { trip } = state;
  const weekend = [0, 6].includes(weekdayOf(trip.startDate, day));
  const legs = d.home ? [...d.stops, d.home] : [];
  return {
    day, held: Boolean(trip.hold?.[day]),
    stops: d.stops.map((s, i) => ({ ...s, index: i, legView: legView(s, s.place, trip, weekend) })),
    home: d.home ? { arrive: d.home.arrive, legView: legView(d.home, { ...trip.hotel, id: 'home' }, trip, weekend) } : null,
    travelMinutes: d.travelMinutes, freeMinutes: d.freeMinutes,
    driveMinutes: legs.reduce((n, l) => n + driving(l.option), 0),
    depart: d.stops[0]?.depart ?? null,
  };
}

const driving = (o) => o.steps.filter((s) => s.kind === 'drive').reduce((n, s) => n + s.minutes, 0);
const placeName = (p) => (p.id === 'home' ? 'the hotel' : p.name);

function legView(leg, to, trip, weekend) {
  const options = [...leg.all].sort((a, b) => a.minutes - b.minutes).map((o) => optionView(o, weekend));
  const chosen = optionView(leg.option, weekend);
  return {
    key: `${leg.from.id}>${to.id}`, from: leg.from, to, depart: leg.depart, arrive: leg.arrive,
    chosen, options, forced: leg.forced, saves: options[0].mode === chosen.mode ? 0 : Math.round(chosen.minutes - options[0].minutes),
    // carAt: where the car is once this leg is done. leavesCar: this leg walks away from it.
    carAt: leg.option.car ? { ...leg.option.car, label: leg.option.car.id === 'home' ? 'the hotel' : leg.option.car.name } : null,
    leavesCar: Boolean(leg.carBefore && leg.carBefore.id === leg.from.id && ['walk', 'transit'].includes(leg.option.mode)) || leg.option.mode === 'parkride',
    collectsCar: leg.option.mode === 'fetch',
    fast: trip.style !== 'less',
  };
}

function optionView(o, weekend) {
  return {
    mode: o.mode, minutes: o.minutes, driveMinutes: driving(o), parkMinutes: o.steps.filter((s) => s.kind === 'park').reduce((n, s) => n + s.minutes, 0),
    guess: Boolean(o.guess), lot: o.lot ? { ...o.lot, price: lotPrice(o.lot, weekend) } : null,
    steps: o.steps.map((s) => stepView(s)),
  };
}

function lotPrice(l, weekend) {
  if (!l.checked) return 'Check price and hours';
  if (l.rate === 0) return 'Free';
  return weekend && l.weekendFree ? 'Free at weekends' : `$${l.rate} a day`;
}

function stepView(s) {
  if (s.kind === 'park') return { kind: 'park', minutes: s.minutes, at: s.at, atLot: s.at.id.startsWith('lot:'), atName: placeName(s.at) };
  const rail = s.transit?.kind === 'rail' ? s.transit : null;
  return {
    kind: s.kind, minutes: s.minutes, from: s.from, to: s.to, toName: placeName(s.to), url: directionsUrl(s.from, s.to, s.kind),
    rough: s.kind === 'transit' && !rail,
    lines: rail ? rail.lines.map((id) => ({ id, color: la.lines.find((l) => l.id === id).color })) : [],
    board: rail?.board, alight: rail?.alight,
  };
}

/** Straight lines for the map, one per moving step. */
export function dayLines(view) {
  if (!view?.home) return [];
  return [...view.stops.map((s) => s.legView), view.home.legView].flatMap((l, leg) => l.chosen.steps.filter((s) => s.kind !== 'park')
    .map((s) => ({ leg, kind: s.kind, color: s.lines[0]?.color || null, from: [s.from.lng, s.from.lat], to: [s.to.lng, s.to.lat] })));
}
export const dayLots = (view) => (view?.home ? view.stops.map((s) => s.legView.chosen.lot).filter(Boolean) : []);

// ---------- words and numbers ----------
export const clock = (m) => { const t = Math.round(m) % 1440, h = Math.floor(t / 60); return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')}`; };
export const ampm = (m) => (Math.round(m) % 1440 < 720 ? 'am' : 'pm');
export const time = (m) => `${clock(m)} ${ampm(m)}`;
export const span = (m) => { const t = Math.round(m); return t < 60 ? `${t} min` : t % 60 ? `${Math.floor(t / 60)} h ${t % 60} min` : `${t / 60} h`; };
export const toInput = (m) => (m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
export const fromInput = (v) => { if (!v) return null; const [h, m] = v.split(':').map(Number); return h * 60 + m; };
export const localIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function soon(days = 14) { const d = new Date(); d.setDate(d.getDate() + days); return localIso(d); }
export function dateOf(trip, day) { const d = new Date(`${trip.startDate}T12:00:00`); d.setDate(d.getDate() + day); return d; }
export const dateText = (trip, day, opts = { weekday: 'long', month: 'long', day: 'numeric' }) => dateOf(trip, day).toLocaleDateString('en-US', opts);
export const shortAddress = (r) => (r.address || '').split(', ').filter((x) => x !== r.name).slice(0, 3).join(', ');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const safeLink = (u) => (/^https?:\/\//i.test(u || '') ? u : '');

/** Checks an edited place the same way the app does. Returns a message, or ''. */
export function placeProblem(p) {
  if (!p.name?.trim()) return 'Give the place a name.';
  if (!(p.duration >= 10 && p.duration <= 720)) return 'A visit can be 10 minutes to 12 hours.';
  if (p.open != null && p.close != null && p.close <= p.open) return 'Closing time must be after opening. If it closes after midnight, leave it blank.';
  if (p.fixedTime != null && ((p.open != null && p.fixedTime < p.open) || (p.close != null && p.fixedTime + p.duration > p.close))) return 'That booking falls outside opening hours.';
  return '';
}

/** Looks up pasted lines one by one. onUpdate gets the whole list after each answer; returns a stop function. */
export function importLines(text, near, onUpdate) {
  let live = true;
  const items = text.split(/\r?\n/).map((t) => ({ text: t.trim(), line: parseLine(t) })).filter((x) => x.line).slice(0, 40).map(({ text: t, line }) => {
    if (line.kind === 'point') return { text: t, match: line };
    if (line.kind === 'short') return { text: t, problem: 'Short links hide the place. Paste the full Google Maps link, or type the name.' };
    if (line.kind === 'link') return { text: t, problem: 'This link cannot be read. Type the name of the place.' };
    return { text: t, name: line.name, link: line.link, pending: true };
  });
  (async () => {
    onUpdate(items);
    for (const r of items) {
      if (!r.pending) continue;
      if (!live) return;
      try { const [hit] = await search(r.name, near, 1); if (hit) r.match = { ...hit, link: r.link }; else r.problem = 'Not found near your hotel.'; } catch { r.problem = 'Search did not answer. Try again.'; }
      r.pending = false;
      if (live) onUpdate(items);
    }
  })();
  return () => { live = false; };
}
export async function findPlaces(query, near) {
  const local = await search(query, near);
  return local.length || !near ? local : search(query, null);
}
