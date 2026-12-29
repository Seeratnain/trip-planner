// The trip itself: what is saved, what is chosen, and the plan the engine makes of it. Every stage reads this one copy.
import { soon } from '../shared/core.js';
import { gapsOf } from '../next/discover/ideas.js';
import { sameAs, alike } from '../next/collect/match.js';
import { readLine } from '../next/collect/links.js';
import { imports, items } from '../next/collect/imports.js';
import { CITIES, load, shown } from './data.js';
import { tripOf, told, parts as partsOf, backAt, up, five } from './days.js';
import { TRIPS } from './demo/trips.js';
import { TRIP_PHOTOS } from './trip-photos.js';
import { LA_PHOTOS } from './photos.js';
export { imports, items };

const KEY = 'trip-journey', fresh = () => ({ city: null, place: null, saved: [], own: [], asks: [], days: 0, start: '', hotel: null, car: false, hold: {}, legModes: {}, booked: {}, after: {}, stay: {}, pin: {}, refused: [], skipped: [], made: false });
let all = {}; try { all = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first visit */ }
if (all['los-angeles']?.sample) { all.sample = all['los-angeles']; delete all['los-angeles']; if (all.last === 'los-angeles') all.last = 'sample'; } // the sample once shared a slot with a real trip
export let S = fresh(), db = { list: [], by: new Map() }, plan = null, info = null, busy = false;
const heard = new Set(); export const onChange = (f) => heard.add(f); const tell = () => heard.forEach((f) => f());
export function save() { const slot = S.sample ? 'sample' : S.city; if (slot) { all[slot] = S; all.last = slot; } try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private window */ } }
export const cityOf = (id = S.city) => CITIES.find((c) => c.id === id) || all[id]?.place || S.place || null;
export const lastTrip = () => { const t = all.last && all[all.last]; return t?.saved.length ? t : null; };
export const trips = () => Object.entries(all).filter(([k, t]) => k !== 'last' && !t?.sample && (t?.saved?.length || t?.waiting?.length)).reverse().sort(([a], [b]) => (b === all.last) - (a === all.last)).map(([id, t]) => ({ ...t, id }));
export const get = (id) => db.by.get(id) || S.own.find((p) => p.id === id);
export const mine = () => S.saved.map(get).filter(Boolean);
export const suggestions = () => db.list.filter(shown);

// ---------- opening a trip ----------
/** keep: a batch of screenshots was read before the city was known. */
export async function enter(id, { keep = false, place = null } = {}) { turn++; busy = false; /* a plan still being made belongs to the trip we are leaving */ S = { ...fresh(), ...(all[id] || { city: id, place }) }; plan = null; info = null; db = await load(S.city); if (!keep) imports.clear(); const wait = S.waiting; delete S.waiting; save(); if (wait?.length) { const held = parked.get(id); parked.delete(id); if (held) { items.push(...held); imports.retry(); } else imports.addText(wait.join('\n')); } if (keep) imports.relocate(); }
/** Back to no trip at all, as on the front page: what is brought in next belongs to none of the old ones. */
export function leave() { turn++; busy = false; S = fresh(); plan = null; info = null; db = { list: [], by: new Map() }; imports.clear(); }
const parked = new Map(), lineOf = (i) => (i.point ? [`${i.point.name}, ${i.point.lat}, ${i.point.lng}`] : i.kind === 'list' || i.kind === 'map' ? [i.text] : (i.names || []).filter((x) => x.score >= 0.6).slice(0, 5).map((x) => x.name));
/** Things that belong to another city wait there, as a trip of their own. */
export function park(id, list, place = null) { all[id] = { ...fresh(), city: id, place, ...all[id] }; all[id].waiting = [...(all[id].waiting || []), ...list.flatMap(lineOf)]; parked.set(id, [...(parked.get(id) || []), ...list]); for (const i of list) { const k = items.indexOf(i); if (k >= 0) items.splice(k, 1); } save(); }
/** The wrong city was chosen for a batch: take its places out again, and the trip with them if it held nothing else. */
export function unload(ids) { const id = S.city; ids.forEach(drop); for (const d of Object.keys(S.hold)) S.hold[d] = S.hold[d].filter((x) => !ids.includes(x)); S.own = S.own.filter((p) => !ids.includes(p.id)); if (!S.saved.length && !S.made) { delete all[id]; if (all.last === id) delete all.last; S = fresh(); } save(); for (const i of items) if (i.point) i.given = false; }
export async function resume() { if (S.city || !all.last || !all[all.last]) return Boolean(S.city); await enter(all.last); return true; }
export async function sample(key) { const A = TRIPS[key] || TRIPS.la, had = all.sample; if (had?.hotel?.name === A.hotel.name && had.start >= soon(0)) { await enter('sample'); return; } all.sample = { ...fresh(), ...A.state(nextFriday()) }; await enter('sample'); S.own = S.own.map((p) => ({ ...p, photo: LA_PHOTOS[p.id] || TRIP_PHOTOS[key]?.[p.id] || null })); save(); }
export const nextFriday = () => { const d = new Date(); d.setDate(d.getDate() + 14 - ((d.getDay() + 2) % 7)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------- the planner, in its own thread ----------
const calls = new Map(); let worker = null, callId = 0, turn = 0;
export const ask = (job, data) => new Promise((done) => { if (!worker) { worker = new Worker(new URL('../next/worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: d }) => { calls.get(d.id)?.(d); calls.delete(d.id); }; } const id = ++callId; calls.set(id, done); worker.postMessage({ id, job, ...data }); });
const middle = () => { const l = mine(), c = cityOf(), m = (k) => (l.length ? l.reduce((a, p) => a + p[k], 0) / l.length : c[k]); return { name: 'the middle of your places', stand: true, lat: m('lat'), lng: m('lng') }; };
export const hasHotel = () => Boolean(S.hotel);
export const trip = (more = {}) => ({ ...tripOf({ ...S, saved: S.saved.filter((id) => !S.skipped.includes(id)) }, get, cityOf().name, S.hotel || S.base || middle(), soon()), ...more });
export const orders = (of = plan) => Object.fromEntries((of?.days || []).filter((d) => d.stops.length).map((d) => [d.day, d.stops.map((s) => s.place.id)]));
export async function replan() {
  if (!S.hotel && !S.base) S.base = middle(); const mineTurn = ++turn; busy = true; const was = plan, done = () => { busy = false; }; let got = await ask('plan', { trip: trip() }); if (mineTurn !== turn) return false;
  if (got.error || (got.plan.failedHolds && was)) { done(); return false; }
  // Once a place has its day, that day's own opening hours count, not the shortest of the whole trip.
  if (S.start && !Object.keys(S.hold).length) { S.hold = orders(got.plan); const next = await ask('plan', { trip: trip() }); if (mineTurn !== turn) return false; if (next.error || next.plan.failedHolds) S.hold = {}; else got = next; }
  plan = got.plan; info = got.info; done(); S.made = true; save(); tell(); return true;
}
export const ready = async () => { while (busy) await new Promise((r) => setTimeout(r, 60)); if (S.made && !plan) await replan(); return plan; };
/** One change to the trip: it holds, or everything goes back as it was. Resolves to an undo, or null. */
export async function change(alter, check = () => true) {
  const keep = structuredClone(S), was = plan, back = () => { S = keep; plan = was; save(); tell(); }; alter(S); const ok = await replan(); if (!ok || !check(was)) { back(); return null; } return back;
}
export async function make(days) { if (S.days !== days) S.pin = Object.fromEntries(Object.entries(S.pin).filter(([id]) => S.booked[id] != null)); S.days = days; S.hold = {}; S.legModes = {}; S.skipped = []; S.base = S.hotel ? null : middle(); plan = null; return replan(); }

// ---------- reading the plan ----------
export const day = (d, of = plan) => told(trip(), of, d);
export const parts = (v) => partsOf(v, hasHotel());
export const ends = (d, of = plan) => backAt(day(d, of), hasHotel());
export function whereIs(id) { for (const d of plan?.days || []) if (d.stops.some((s) => s.place.id === id)) return { day: d.day, begin: day(d.day).stops.find((s) => s.place.id === id).told }; return null; }
export const openEnd = (d) => gapsOf(plan, trip()).find((g) => g.day === d && !g.before);

// ---------- ideas for free time: rules, checked by the planner ----------
export async function ideas(d, i) {
  const gap = gapsOf(plan, trip()).find((g) => g.day === d && g.index === i); if (!gap) return [];
  const found = suggestions().filter((p) => !S.saved.includes(p.id)).map((p) => ({ id: p.id, name: p.name, address: p.address, lat: p.lat, lng: p.lng, type: p.type, hours: p.hours, known: true, verified: p.verified || '' }));
  const got = await ask('ideas', { trip: { ...trip(), hold: orders() }, plan, gap, found, waiting: (plan.unplaced || []).map((u) => u.place), only: null, refused: S.refused }), before = day(d).stops[i - 1];
  return (got.ideas || []).map((x) => { const a = Math.max(up(x.begin), x.way.timetable ? 0 : before.toldEnd + Math.max(5, Math.round(x.way.minutes / 5) * 5)); return { ...x, gap, told: a, toldEnd: a + x.stay }; });
}
export const take = (x) => change(() => { const id = x.place.id, d = x.gap.day, o = orders(); o[d] = (o[d] || []).toSpliced(x.gap.index, 0, id); if (!S.saved.includes(id)) S.saved.push(id); S.hold = o; S.stay[id] = x.stay; if (x.after != null) S.after[id] = x.after; }, () => whereIs(x.place.id)?.day === x.gap.day);

// ---------- changing the trip ----------
export function add(id) { if (!S.saved.includes(id)) S.saved.push(id); save(); }
export function drop(id) { S.saved = S.saved.filter((x) => x !== id); for (const k of ['pin', 'booked', 'after', 'stay']) delete S[k][id]; }
const without = (id) => { const o = orders(); for (const d of Object.keys(o)) { o[d] = o[d].filter((x) => x !== id); if (!o[d].length) delete o[d]; } return o; };
/** After saving or removing once days exist: the other days stay as they are. */
export const settle = (id) => { S.hold = without(id); return replan(); };
export const move = (id, to) => { const lost = (plan.unplaced || []).length; return change(() => { const o = without(id); delete o[to]; S.hold = o; S.pin[id] = to; }, () => whereIs(id)?.day === to && (plan.unplaced || []).length <= lost); };
export const useWay = (key, mode) => change(() => { S.hold = orders(); S.legModes = { ...S.legModes, [key]: mode }; });
/** Skipping at a given moment: what follows cannot begin before you could get there from here. */
export const skip = (id, at = null) => { const v = at && day(at.d), i = v ? v.stops.findIndex((s) => s.place.id === id) : -1, nx = i >= 0 ? v.stops[i + 1] : null, lost = (plan.unplaced || []).length; return change(() => { S.hold = without(id); S.skipped.push(id); if (nx && nx.place.fixedTime == null) S.after[nx.place.id] = Math.max(S.after[nx.place.id] || 0, up(at.m + five(nx.legView.chosen))); }, () => (plan.unplaced || []).length <= lost); };
/** Late: the next stop cannot begin before its time plus the delay. Bookings never move. */
export const late = (d, id, minutes) => { const at = day(d).stops.find((s) => s.place.id === id), lost = (plan.unplaced || []).length; return change(() => { S.hold = orders(); S.after[id] = Math.round(at.told + minutes); }, () => (plan.unplaced || []).length <= lost && plan.days[d].stops.length === (S.hold[d] || []).length); };
export async function tryWay(d, key, mode) { const r = await ask('try', { trip: { ...trip(), hold: orders(), legModes: { ...S.legModes, [key]: mode } }, orders: { [d]: orders()[d] }, moved: null }), got = r.days?.[d]; return !r.ok || !got ? null : ends(d, { ...plan, days: plan.days.map((y, k) => (k === d ? got : y)) }); }

// ---------- bringing places in ----------
let arrived = () => {}; /** New places join the days first, so the page never shows them half placed. */
async function land(ids, again) { save(); if (S.made && ids.length) { S.hold = orders(); try { await replan(); } catch { /* the places are saved either way */ } } arrived(ids, again); }
 export const onArrive = (f) => { arrived = f; };
export function own(x, note) { const same = sameAs(x, db.list), id = same?.id || x.id; if (!same && !S.own.some((p) => p.id === id)) S.own.push({ ...x, stay: x.duration || x.stay, area: '', tags: [], note: '', hours: '', given: x.open != null ? { open: x.open, close: x.close, closedDays: x.closedDays } : null, sources: [] }); if (note) (S.source ||= {})[id] = note; if (S.saved.includes(id)) return null; S.saved.push(id); return id; }
imports.connect({ near: () => cityOf(), saved: mine, onFound: ({ add: list, again }) => { const ids = []; for (const x of list) { const w = x.sources?.[0], id = own(x, w ? { kind: w.kind, words: (w.words || '').slice(0, 90), link: w.link || '' } : null); if (id) ids.push(id); } land(ids, again.length); } });
const bare = (x) => x.normalize('NFKD').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
/** Lines naming a place we already hold are saved at once; the rest go to the search. */
export function paste(text) {
  const city = bare(cityOf().name), ids = []; let again = 0;
  const left = text.split('\n').filter((line) => { if (!line.trim() || (line.length > 60 && !/^https?:/i.test(line.trim()))) return Boolean(line.trim()); const g = readLine(line); if (!g?.name) return true; const a = bare(g.name).replace(new RegExp(` ${city}( ny| city)?$`), ''), p = db.list.find((x) => bare(x.name) === a) || db.list.find((x) => alike(x.name, a) >= 0.96); if (!p) return true; if (S.saved.includes(p.id)) again++; else { S.saved.push(p.id); (S.source ||= {})[p.id] = { kind: 'list', words: g.name, link: '' }; ids.push(p.id); } return false; }).join('\n');
  if (ids.length || again) land(ids, again); if (left.trim()) imports.addText(left);
}
