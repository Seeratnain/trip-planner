// The trip, its plan, and every change a traveller can make. The screens only draw what is here.
// Planning runs in workers: one for the plan, one for previews and suggestions, so carrying a place never blocks the page.
import example from '../../app/data/example.js';
import la from '../../app/data/la.js';
import { packFor } from '../../app/js/travel.js';
import { dayView, soon, photoFor, findPhoto } from '../shared/core.js';
import { sameAs } from './collect/match.js';
import { loadShots, dropShots } from './collect/shots.js';
import { nearby } from './discover/nearby.js';
import { gapsOf } from './discover/ideas.js';
import { enrich } from './ways.js';
import { remember } from '../shared/photos.js';
import { loadOf, pruneModes, isFixed } from './balance.js';

const KEY = 'trip-next';
const url = new URL('./worker.js', import.meta.url);
const blank = () => ({ places: [], lots: [], legModes: {}, hold: {}, byHand: {}, placed: {}, dismissed: [], days: 3, hasCar: true, dayStart: 540, dayEnd: 1320, style: 'fastest', pace: 'steady', name: '' });
const listeners = new Set();
const state = { trip: null, plan: null, tips: [], planning: false, error: false, info: null };
try { state.trip = JSON.parse(localStorage.getItem(KEY)); } catch { /* first visit */ }
state.trip?.places.forEach((p) => p.photo && remember(p.id, p.photo));
const tell = (what, more = {}) => listeners.forEach((f) => f(what, more));
const save = () => { try { if (state.trip) localStorage.setItem(KEY, JSON.stringify(state.trip)); else localStorage.removeItem(KEY); } catch { /* private window */ } };

function caller() {
  let w = null, n = 0; const wait = new Map();
  const fail = () => { for (const f of wait.values()) f({ error: 'stopped' }); wait.clear(); w?.terminate(); w = null; };
  const call = (job, data) => new Promise((done) => {
    if (!w) { w = new Worker(url, { type: 'module' }); w.onmessage = ({ data: d }) => { wait.get(d.id)?.(d); wait.delete(d.id); }; w.onerror = fail; }
    const id = ++n; wait.set(id, done); w.postMessage({ id, job, ...data });
  });
  call.stop = fail; return call;
}
const planner = caller(), helper = caller();
const ids = (d) => d.stops.map((s) => s.place.id);
const ordersNow = () => Object.fromEntries((state.plan?.days || []).map((d) => [d.day, ids(d)]).filter(([, o]) => o.length));
const wants = (id) => state.trip?.places.find((p) => p.id === id);

let turn = 0, tipTurn = 0;
/** Replans. why travels to the screens so they know what the traveller just did. If a day can no longer hold together and `back` is given, the change is refused. */
async function replan(why = 'change', back = null) {
  save(); const mine = ++turn; state.error = false; state.tips = [];
  if (!state.trip?.places.length) { planner.stop(); state.plan = null; state.planning = false; tell('plan', { why }); return { ok: true }; }
  state.planning = true; tell('trip', { why });
  const got = await planner('plan', { trip: state.trip });
  if (mine !== turn) return { ok: false, stale: true };
  state.planning = false;
  if (got.error) { state.error = true; tell('plan', { why }); return { ok: false, error: true }; }
  if (got.plan.failedHolds && back) { state.trip = back; save(); await refreshTips(); tell('plan', { why: 'refused' }); return { ok: false, refused: true }; }
  if (got.plan.failedHolds) for (const d of got.plan.failedHolds) { const { hold, byHand } = state.trip; delete hold[d]; delete byHand[d]; }
  state.plan = got.plan; state.info = got.info || null; save(); tell('plan', { why }); pictures(); refreshTips(); return { ok: true };
}
async function refreshTips() {
  const mine = ++tipTurn, plan = state.plan; if (!plan) return;
  const got = await helper('suggest', { trip: state.trip, plan });
  if (mine !== tipTurn || plan !== state.plan) return;
  state.tips = (got.tips || []).map((t) => ({ ...t, views: Object.fromEntries(Object.keys(t.days).map((d) => [d, dayView({ trip: state.trip, plan: { days: t.days } }, Number(d))])) })); tell('tips');
}

/** Everything as it stands, so one edit cannot reshuffle the other days. */
const frozen = (orders = {}) => { const all = { ...ordersNow(), ...orders }; return Object.fromEntries(Object.entries(all).filter(([, o]) => o.length)); };
const snapshot = () => ({ trip: state.trip, plan: state.plan });
const change = (fields) => { state.trip = { ...state.trip, ...fields }; };

let looking = false;
async function pictures() {
  if (looking) return; looking = true; const tried = new Set();
  for (;;) {
    const next = state.trip?.places.filter((p) => p.photo === undefined && !photoFor(p) && !tried.has(p.id)).slice(0, 4) || []; if (!next.length) break;
    const got = Object.fromEntries(await Promise.all(next.map(async (p) => { tried.add(p.id); return [p.id, await findPhoto(p)]; }))); if (!state.trip) break;
    change({ places: state.trip.places.map((p) => (p.id in got ? { ...p, photo: got[p.id] } : p)) }); save();
    if (Object.values(got).some(Boolean)) tell('photos', { ids: Object.keys(got).filter((id) => got[id]) });
  }
  looking = false;
}

export const store = {
  state, wants, pack: () => (state.trip ? packFor(state.trip.hotel, [la]) : null),
  subscribe: (f) => { listeners.add(f); return () => listeners.delete(f); },
  start: () => { if (!state.trip) return; replan('open'); loadShots(state.trip.places.flatMap((p) => (p.sources || []).map((s) => s.shot)).filter(Boolean)).then((any) => any && tell('photos', {})); },
  /** This day's own rules: no car, or a later start. */
  tripFor: (d) => (state.trip.noCar?.[d] ? { ...state.trip, hasCar: false } : state.trip),
  retry: () => replan('open'),
  loadExample(more = {}) { state.plan = null; state.trip = { ...blank(), ...example(soon()), ...more }; return replan('new'); },
  create(fields) { state.plan = null; state.trip = { ...blank(), startDate: soon(), ...fields }; return replan('new'); },
  erase() { turn++; tipTurn++; planner.stop(); dropShots(); Object.assign(state, { trip: null, plan: null, tips: [], planning: false, error: false }); save(); tell('plan', { why: 'erased' }); },
  /** Returns a function that puts everything back. */
  undoPoint() { const was = snapshot(); return () => { turn++; state.trip = was.trip; state.plan = was.plan; state.planning = false; save(); tell('plan', { why: 'undo' }); refreshTips(); }; },

  /** The engine sets off at once and waits at the door. When no driving is involved, the free time reads better before setting off. */
  dayView(d) {
    const v = enrich(dayView(state, d), state.plan?.days[d]); if (!v?.home) return v;
    for (const s of v.stops) { const l = s.legView, wait = s.begin - l.arrive; if (wait >= 15 && !l.chosen.steps.some((x) => x.kind === 'drive' || x.trip)) { l.depart += wait; l.arrive += wait; } }
    return v;
  },
  load: (d) => loadOf(state.plan?.days[d]),
  unplaced: () => state.plan?.unplaced || [],
  isFixed: (id) => isFixed(state.trip, wants(id)),
  whereIs(id) { for (const d of state.plan?.days || []) { const i = d.stops.findIndex((s) => s.place.id === id); if (i >= 0) return { day: d.day, index: i, begin: d.stops[i].begin, end: d.stops[i].end }; } return null; },

  /** The two days as they would read with this place at `index` of `to`. */
  ordersFor(id, to, index) {
    const now = ordersNow(), was = this.whereIs(id), out = {}; const target = (now[to] || []).filter((x) => x !== id);
    target.splice(Math.min(index, target.length), 0, id); if (was && was.day !== to) out[was.day] = now[was.day].filter((x) => x !== id); out[to] = target; return out;
  },
  /** Tries a move without making it. {ok, days} or {ok: false, reason, name, at, better}. */
  /** Moved by hand, a meal is no longer tied to the mealtime it was suggested for. */
  loose: (id) => state.trip.places.map((p) => { if (p.id !== id || p.after == null) return p; const { after, ...rest } = p; return rest; }),
  preview(id, to, index) { return helper('try', { trip: { ...state.trip, places: this.loose(id), hold: frozen() }, orders: this.ordersFor(id, to, index), moved: id }).then((r) => (r.error ? { ok: false, reason: 'error' } : r)); },
  async move(id, to, index) {
    const orders = this.ordersFor(id, to, index), tried = await this.preview(id, to, index); if (!tried.ok) return tried;
    return this.setOrders(orders, { places: this.loose(id), placed: { ...state.trip.placed, [id]: true } }, 'move');
  },
  setOrders(orders, more = {}, why = 'move') {
    const back = state.trip, byHand = why === 'move' ? { ...back.byHand, ...Object.fromEntries(Object.keys(orders).map((d) => [d, true])) } : back.byHand;
    change({ hold: frozen(orders), byHand, legModes: pruneModes(back.legModes, orders), ...more }); for (const [d, o] of Object.entries(orders)) if (!o.length) delete state.trip.hold[d];
    return replan(why, back);
  },
  accept: (tip) => store.setOrders(tip.orders, {}, 'balance'),
  dismiss(tip) { change({ dismissed: [...(state.trip.dismissed || []), tip.key] }); save(); state.tips = state.tips.filter((t) => t !== tip); tell('tips'); refreshTips(); },

  /** The plan these settings would give, without saving them. */
  previewTrip(fields) { return helper('plan', { trip: { ...state.trip, hold: {}, byHand: {}, placed: {}, legModes: {}, ...fields } }).then((r) => r.plan || null); },
  chooseMode(day, key, mode) { const back = state.trip; change({ hold: frozen(), byHand: { ...back.byHand, [day]: true }, legModes: { ...back.legModes, [key]: mode } }); return replan('mode', back); },
  /** What each way of travelling does to the rest of the day: {mode: {back, fits}}. */
  async whatIf(day, key, modes) {
    const orders = { [day]: ordersNow()[day] };
    return Object.fromEntries(await Promise.all(modes.map(async (m) => { const r = await helper('try', { trip: { ...state.trip, hold: frozen(), legModes: { ...state.trip.legModes, [key]: m } }, orders, moved: null }); return [m, { fits: Boolean(r.ok), back: r.days?.[day]?.home?.arrive ?? null }]; })));
  },
  /** Gives one day, or every day, back to the planner. */
  arrangeAgain(day = null) {
    if (day == null) { change({ hold: {}, byHand: {}, placed: {}, legModes: {}, dismissed: [], starts: {}, noCar: {} }); return replan('arrange'); }
    const hold = frozen(), byHand = { ...state.trip.byHand }, own = new Set(['home', ...(hold[day] || [])]), placed = { ...state.trip.placed }; (hold[day] || []).forEach((id) => delete placed[id]);
    const legModes = Object.fromEntries(Object.entries(state.trip.legModes).filter(([k]) => !k.split('>').every((x) => own.has(x)))); delete hold[day]; delete byHand[day];
    change({ hold, byHand, placed, legModes }); return replan('arrange');
  },
  /** New places all at once, so the days are planned once. again: [[id, source]] for places already here. */
  addMany(add, again = []) {
    const back = state.trip, seen = Object.groupBy ? Object.groupBy(again, ([id]) => id) : again.reduce((o, x) => { (o[x[0]] ||= []).push(x); return o; }, {});
    const places = [...back.places.map((p) => (seen[p.id] ? { ...p, sources: [...(p.sources || []), ...seen[p.id].map(([, s]) => s)], link: p.link || seen[p.id][0][1].link || '' } : p))];
    for (const x of add) { const old = sameAs(x, places); if (old) { old.sources = [...(old.sources || []), ...(x.sources || [])]; continue; } places.push({ id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, priority: 'want', fixedTime: null, day: null, parking: 'normal', ...x }); }
    const fresh = places.length - back.places.length; change({ places }); if (!fresh) { save(); tell('plan', { why: 'words' }); return Promise.resolve({ ok: true, fresh }); }
    if (state.plan) change({ hold: frozen() }); return replan('add').then((r) => ({ ...r, fresh }));
  },
  // ---- time to fill ----
  gaps: (d) => gapsOf(state.plan, state.trip).filter((g) => g.day === d),
  /** Ideas the planner has already fitted into this gap. {list, reached}: reached is false when the nearby service did not answer. */
  async ideas(gap, only = null) {
    const plan = state.plan, trip = state.trip, waiting = (plan.unplaced || []).map((u) => u.place), found = await nearby(gap.near); if (plan !== state.plan) return null;
    const got = await helper('ideas', { trip, plan, gap, found: found || [], waiting, only, refused: trip.refused || [] }); return plan === state.plan ? { list: got.ideas || [], reached: Boolean(found) } : null;
  },
  acceptIdea(gap, idea) {
    const back = state.trip, ids_ = ordersNow()[gap.day] || [], p = { ...idea.place, duration: idea.stay, ...(idea.after != null ? { after: idea.after } : {}), ...(idea.saved ? {} : { sources: [{ kind: 'nearby', words: idea.why }] }) };
    change({ places: [...back.places.filter((x) => x.id !== p.id), p], hold: frozen({ [gap.day]: [...ids_.slice(0, gap.index), p.id, ...ids_.slice(gap.index)] }), byHand: { ...back.byHand, [gap.day]: true }, legModes: pruneModes(back.legModes, { [gap.day]: [...ids_.slice(0, gap.index), p.id, ...ids_.slice(gap.index)] }) }); return replan('idea', back);
  },
  refuseIdea(id) { change({ refused: [...(state.trip.refused || []), id] }); save(); tell('ideas'); },
  dayRules(day, { later = 0, noCar = null }) {
    const t = state.trip, starts = { ...t.starts }, cars = { ...t.noCar }; if (later) starts[day] = Math.round((state.plan.days[day].stops[0]?.depart ?? t.dayStart) + later); if (noCar != null) { if (noCar) cars[day] = true; else delete cars[day]; }
    const own = new Set(['home', ...(ordersNow()[day] || [])]); return { starts, noCar: cars, legModes: noCar == null ? t.legModes : Object.fromEntries(Object.entries(t.legModes).filter(([k]) => !k.split('>').every((x) => own.has(x)))) };
  },
  /** One day under a different rule, not saved. {ok, day, travel} */
  async tryDay(day, rule) { const r = await helper('try', { trip: { ...state.trip, hold: frozen(), ...this.dayRules(day, rule) }, orders: { [day]: ordersNow()[day] }, moved: null }); return r.ok ? { ok: true, day: r.days[day] } : { ok: false }; },
  setDay(day, rule) { const back = state.trip; change({ hold: frozen(), byHand: { ...back.byHand, [day]: true }, ...this.dayRules(day, rule) }); return replan('mode', back); },
  addPlace(r, more = {}) {
    const p = { id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: r.name, address: r.address || '', lat: r.lat, lng: r.lng, link: r.link || '', priority: 'want', duration: 60, open: null, close: null, closedDays: [], fixedTime: null, day: null, parking: 'normal', ...more };
    const hold = state.plan ? frozen() : state.trip.hold; change({ places: [...state.trip.places, p], hold }); if (more.day != null) delete state.trip.hold[more.day]; replan('add'); return p;
  },
  updatePlace(id, fields) { const back = state.trip, timing = ['duration', 'open', 'close', 'closedDays', 'fixedTime', 'day', 'parking'].some((k) => k in fields && JSON.stringify(fields[k]) !== JSON.stringify(wants(id)[k])); change({ places: back.places.map((p) => (p.id === id ? { ...p, ...fields } : p)) });
    if (!timing) { save(); if (state.plan) for (const d of state.plan.days) for (const s of d.stops) if (s.place.id === id) Object.assign(s.place, fields); tell('plan', { why: 'words' }); return Promise.resolve({ ok: true }); }
    const at = this.whereIs(id); state.trip.hold = state.plan ? frozen() : {}; if (at) state.trip.hold[at.day] = state.trip.hold[at.day].filter((x) => x !== id); if (at && !state.trip.hold[at.day].length) delete state.trip.hold[at.day]; state.trip.legModes = at ? pruneModes(back.legModes, { [at.day]: state.trip.hold[at.day] || [] }) : back.legModes; if (state.trip.placed) state.trip.placed = Object.fromEntries(Object.entries(state.trip.placed).filter(([k]) => k !== id)); return replan('edit'); },
  /** A longer or shorter visit, everything else staying in order. Refused if the day cannot hold it. */
  resize(id, duration) { const back = state.trip, at = this.whereIs(id); change({ hold: frozen(), byHand: { ...back.byHand, [at.day]: true }, places: back.places.map((p) => (p.id === id ? { ...p, duration } : p)) }); return replan('edit', back); },
  removePlace(id) { const orders = Object.fromEntries(Object.entries(ordersNow()).map(([d, o]) => [d, o.filter((x) => x !== id)])); change({ places: state.trip.places.filter((p) => p.id !== id), hold: frozen(orders), legModes: pruneModes(state.trip.legModes, orders) }); for (const [d, o] of Object.entries(orders)) if (!o.length) delete state.trip.hold[d]; return replan('remove'); },
  /** Trip-wide settings change what a good plan is, so days not arranged by hand are planned afresh. */
  updateTrip(fields) {
    const t = { ...state.trip, ...fields }; if ('name' in fields && Object.keys(fields).length === 1) { state.trip = t; save(); tell('plan', { why: 'words' }); return Promise.resolve({ ok: true }); }
    t.places = t.places.map((p) => (p.day != null && p.day >= t.days ? { ...p, day: null } : p)); t.dismissed = [];
    const now = ordersNow(); t.byHand = Object.fromEntries(Object.entries(t.byHand || {}).filter(([d]) => Number(d) < t.days)); t.hold = Object.fromEntries(Object.keys(t.byHand).filter((d) => now[d]?.length).map((d) => [d, now[d]]));
    if ('hasCar' in fields && fields.hasCar !== state.trip.hasCar) t.legModes = {}; state.trip = t; return replan('settings');
  },
  /** A new pace that only changes what is suggested. */
  keepWithPace(pace) { change({ pace, dismissed: [], hold: frozen() }); save(); tell('plan', { why: 'words' }); refreshTips(); return Promise.resolve({ ok: true }); },
  addLot(r) { change({ lots: [...(state.trip.lots || []), { id: `own:${Date.now().toString(36)}`, name: r.name, lat: r.lat, lng: r.lng }] }); return replan('settings'); },
  removeLot(id) { change({ lots: state.trip.lots.filter((l) => l.id !== id) }); return replan('settings'); },
};
