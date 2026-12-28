// Ideas for the empty parts of a day. Rules, not AI: a short list by interest, distance and hours, then the planner times each one.
// Nothing is returned that the planner has not fitted into that exact day with every booking unmoved.
import { tryOrders } from '../balance.js';
import { km, walkMinutes } from '../../../app/js/travel.js';
import { weekdayOf } from '../../../app/js/planner.js';
import { hoursFor } from './hours.js';
import { TYPES, kindOf } from './types.js';
import { into } from '../../shared/kit.js';
import { alike } from '../collect/match.js';
import { shut, recent } from './closed.js';

const COMES_AND_GOES = new Set(['food', 'cafe', 'bar', 'shop']);

const MIN_GAP = 75, MEALS = [[690, 810], [1050, 1170]];
/** Stretches with nothing in them: {day, index, from, to, near, before}. `to` is when the traveller must set off again. */
export function gapsOf(plan, trip) {
  const out = [];
  for (const d of plan?.days || []) { if (!d?.stops.length) continue;
    d.stops.forEach((s, i) => { if (!i) return; const prev = d.stops[i - 1], leave = s.begin - s.option.minutes; if (leave - prev.end >= MIN_GAP) out.push({ day: d.day, index: i, from: prev.end, to: leave, near: prev.place, before: s.place }); });
    const last = d.stops.at(-1), end = trip.dayEnd - d.home.option.minutes; if (d.home.arrive <= trip.dayEnd - 150) out.push({ day: d.day, index: d.stops.length, from: last.end, to: end, near: last.place, before: null });
  }
  return out;
}
const atMeal = (from, to) => MEALS.some(([a, b]) => from < b && to > a);
function interest(trip) { const n = {}; for (const p of trip.places) { const k = kindOf(p); n[k] = (n[k] || 0) + (p.priority === 'must' ? 1.5 : 1); } return n; }

/**
 * gap: one of gapsOf. found: places near it. waiting: saved places not in any day.
 * only: kinds to keep ("fit another restaurant"). Returns up to `most`, each {place, saved, why, begin, end, walk, way, home, was, hours, travelChange}.
 */
export function ideasFor({ trip, plan, gap, found = [], waiting = [], only = null, most = 3, refused = [] }, pack, router = null) {
  const weekday = weekdayOf(trip.startDate, gap.day), likes = interest(trip), d = plan.days[gap.day], ids = d.stops.map((s) => s.place.id), today = new Set(d.stops.map((s) => kindOf(s.place)));
  const list = [];
  for (const p of waiting) if (!refused.includes(p.id) && !(p.closedDays || []).includes(weekday) && p.fixedTime == null && (p.day == null || p.day === gap.day)) list.push({ p: { ...p }, saved: true, hours: p.open != null || p.close != null });
  for (const f of found) {
    if (shut(f) || (COMES_AND_GOES.has(f.type) && !recent(f.verified || f.checked))) continue;
    if (refused.includes(f.id) || trip.places.some((o) => o.id === f.id || (km(o, f) < 0.4 && alike(o.name, f.name) >= 0.6))) continue;
    const h = hoursFor(f.hours, weekday); if (h.closed) continue; const stay = TYPES[f.type]?.stay || 60;
    let { open, close } = h; if (h.spans) { const s = h.spans.find((x) => x.close - stay >= gap.from && x.open <= gap.to - stay); if (!s) continue; ({ open, close } = s); }
    if (h.known && (close - stay < gap.from || open > gap.to - stay)) continue;
    list.push({ p: { id: f.id, name: f.name, address: f.address || '', lat: f.lat, lng: f.lng, link: '', type: f.type, cuisine: f.cuisine, priority: 'want', duration: stay, open, close, closedDays: h.closedDays, fixedTime: null, day: null, parking: 'normal' }, saved: false, hours: h.known, known: f.known, verified: f.verified || '' });
  }
  const meal = atMeal(gap.from, gap.to);
  for (const c of list) {
    const kind = kindOf(c.p), walk = walkMinutes(gap.near, c.p); c.kind = kind; c.walk = walk;
    c.score = (c.saved ? 45 + (c.p.priority === 'must' ? 15 : 0) : 0) + Math.min(24, (likes[kind] || 0) * 8) + (c.known ? 16 : 0) + (c.hours ? 12 : 0) - Math.min(60, walk) * 1.1 - (today.has(kind) && kind !== 'museum' ? 6 : 0) + (kind === 'food' ? (meal ? 10 : -20) : 0);
  }
  const picked = [], kinds = new Set(); let tried = 0;
  for (const c of list.filter((x) => !only || only.includes(x.kind)).sort((a, b) => b.score - a.score)) {
    if (picked.length === most || tried >= 14) break; if (!c.saved && !c.hours && !['park', 'area'].includes(c.kind)) continue; // may be shut for good; open-air places are the exception
    if (!only && kinds.has(c.kind)) continue; tried++;
    let duration = c.p.duration; const room = gap.to - gap.from - Math.min(c.walk, 25); if (room < duration) { duration = Math.floor(room / 15) * 15; if (duration < 30) continue; }
    // A meal belongs at a mealtime, so it may start later than the gap does.
    const eat = c.kind === 'food' && meal ? MEALS.map(([a]) => a).find((a) => a + duration <= gap.to && a >= gap.from) : null;
    const p = { ...c.p, duration, open: eat != null ? Math.max(eat, c.p.open ?? 0) : c.p.open }, orders = { [gap.day]: [...ids.slice(0, gap.index), p.id, ...ids.slice(gap.index)] }, hold = { ...Object.fromEntries(plan.days.filter((x) => x?.stops.length).map((x) => [x.day, x.stops.map((s) => s.place.id)])) };
    const got = tryOrders({ ...trip, hold, places: [...trip.places.filter((x) => x.id !== p.id), p] }, orders, p.id, pack, router); if (!got.ok) continue;
    const day = got.days[gap.day], at = day.stops.find((s) => s.place.id === p.id);
    if (d.stops.some((s) => { const n = day.stops.find((x) => x.place.id === s.place.id); return !n || Math.abs(n.begin - s.begin) > (s.place.fixedTime != null ? 0 : 30); })) continue;
    kinds.add(c.kind); const same = trip.places.filter((x) => kindOf(x) === c.kind && !x.sources?.some((s) => s.kind === 'nearby')).length, T = TYPES[c.kind];
    picked.push({ place: c.p, stay: duration, after: eat ?? null, saved: c.saved, kind: c.kind, hours: c.hours, close: c.p.close, begin: at.begin, end: at.end, way: { mode: at.option.mode, minutes: at.option.minutes, timetable: at.option.steps.some((s) => s.transit?.kind === 'timetable') }, home: day.home.arrive, was: d.home.arrive, travelChange: Math.round(day.travelMinutes - d.travelMinutes), day,
      why: c.saved ? 'You saved it' : eat != null && gap.before ? `${eat < 900 ? 'Lunch' : 'Dinner'} before ${into(gap.before.name)}` : same >= 2 ? `Like the ${same} ${T.many} you saved` : `Near ${gap.near.name}` });
  }
  // Something with known hours leads whenever there is one.
  return picked.sort((a, b) => b.saved - a.saved || b.hours - a.hours);
}
