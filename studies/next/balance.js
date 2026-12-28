// Balance and pace, layered on the untouched planning engine.
// The engine finds good routes. It has two blind spots: it charges for free time between stops but not for a late
// start, so a day with an evening booking stays empty; and nothing in it values an even trip.
// This layer starts from the engine's plan and moves places between days, using the engine to time every candidate.
import { planTrip, solveDay, releaseDays, weekdayOf, MAX_STOPS } from '../../app/js/planner.js';
import { km } from '../../app/js/travel.js';
import { timedTravel, settleStart } from './transit/travel.js';

// hours: a comfortable day out, visits and travel together. even: how strongly days pull towards each other.
export const PACES = {
  easy: { hours: 6, stops: 4, even: 8, over: 14 },
  steady: { hours: 8.5, stops: 5, even: 6, over: 10 },
  full: { hours: 11, stops: 7, even: 2, over: 8 },
};
const paceOf = (trip) => PACES[trip.pace] || PACES.steady;
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

/** What a solved day asks of someone. Minutes, plus effort in hours (free time while out counts a quarter). */
export function loadOf(d) {
  const visits = sum(d?.stops || [], (s) => s.place.duration), travel = d?.travelMinutes || 0, free = d?.freeMinutes || 0;
  return { visits, travel, free, stops: d?.stops.length || 0, hours: (visits + travel) / 60, effort: (visits + travel + free * 0.25) / 60, start: d?.stops[0]?.depart ?? null, end: d?.home?.arrive ?? null };
}

const roadCost = (d) => (d.stops.length ? d.rawCost - d.freeMinutes * 0.4 + sum(d.stops, (s) => Math.max(0, s.wait - 60) * 0.08) : 0);
function score(days, trip) {
  const pace = paceOf(trip), loads = days.map(loadOf), mean = sum(loads, (l) => l.effort) / loads.length;
  return sum(days, roadCost)
    + pace.even * sum(loads, (l) => (l.effort - mean) ** 2)
    + pace.over * sum(loads, (l) => Math.max(0, l.effort - pace.hours) ** 2 + Math.max(0, l.stops - pace.stops) * 1.5);
}

/** A booking, a pinned day, or a place the traveller put there by hand. None of these is ever moved for balance. */
export const isFixed = (trip, p) => p.fixedTime != null || p.day != null || Boolean(trip.placed?.[p.id]);
/** A meal added for a mealtime waits for it. Moving the place by hand lets go of that. */
export const mealtimes = (trip) => (trip.places.some((p) => p.after != null) ? { ...trip, places: trip.places.map((p) => (p.after != null ? { ...p, open: Math.max(p.after, p.open ?? 0) } : p)) } : trip);
/** A day the traveller changed for itself: a later start, or no car. */
export const tripOn = (trip, day, places = []) => {
  // A late booking outranks the usual time to be home: allow the journey back from it.
  const late = Math.max(0, ...places.filter((p) => p.fixedTime != null).map((p) => p.fixedTime + p.duration + 90)), t = late > trip.dayEnd ? { ...trip, dayEnd: late } : trip;
  return t.starts?.[day] == null && !t.noCar?.[day] ? t : { ...t, dayStart: t.starts?.[day] ?? t.dayStart, hasCar: t.hasCar && !t.noCar?.[day] };
};
const RANK = { must: 0, want: 1, maybe: 2 };
const canGo = (trip, p, day) => (p.day == null || p.day === day) && !(p.closedDays || []).includes(weekdayOf(trip.startDate, day));

/** The day as it will really run: the order found with typical times, timed again with actual departures. */
function exactly(trip, d, travelFor) {
  if (!d?.stops.length) return d;
  const places = d.stops.map((s) => s.place), ids = places.map((p) => p.id), order = { ...trip, hold: { ...trip.hold, [d.day]: ids }, legModes: pruneModes(trip.legModes || {}, { [d.day]: ids }) };
  return settleStart(solveDay(tripOn(order, d.day, places), d.day, places, travelFor(d.day)) || (trip.hold?.[d.day] ? null : solveDay(tripOn(trip, d.day, places), d.day, places, travelFor(d.day))), travelFor);
}
const EVENING = 900;
/**
 * The engine sets off when the first stop opens, so one dinner place could pull a whole day into the evening.
 * When that happens, everything else goes first and the places that open late come last.
 */
function wholeDay(trip, day, places, travel) {
  const got = solveDay(trip, day, places, travel); if (!got?.stops.length || trip.hold?.[day] || got.stops[0].begin - trip.dayStart < 180) return got;
  const late = places.filter((p) => p.fixedTime == null && p.open >= EVENING).sort((a, b) => a.open - b.open), rest = places.filter((p) => !late.includes(p)); if (!late.length || !rest.some((p) => p.fixedTime == null)) return got;
  const first = solveDay(trip, day, rest, travel); if (!first?.stops.length || got.stops[0].begin - first.stops[0].begin < 60) return got; const ids = first.stops.map((s) => s.place.id), more = late.map((p) => p.id);
  const tries = Array.from({ length: Math.min(ids.length, 2) + 1 }, (_, k) => [...ids.slice(0, ids.length - k), ...more, ...ids.slice(ids.length - k)]).map((order) => solveDay({ ...trip, hold: { ...trip.hold, [day]: order } }, day, places, travel)).filter(Boolean);
  return tries.filter((d) => d.stops[0].begin <= got.stops[0].begin - 60).sort((a, b) => a.rawCost - b.rawCost)[0] || got;
}
function solver(trip, travelFor) {
  const memo = new Map();
  return (day, places) => {
    const key = `${day}|${places.map((p) => p.id).sort().join()}`;
    if (!memo.has(key)) memo.set(key, places.length > MAX_STOPS ? null : wholeDay(tripOn(trip, day, places), day, places, travelFor(day, true)) || (trip.hold?.[day] ? solveDay(tripOn(trip, day, places), day, places, travelFor(day)) : null));
    return memo.get(key);
  };
}
const nearest = (p, rest, max) => [...rest].sort((a, b) => km(a, p) - km(b, p)).slice(0, max);

/** Every single place and neighbouring group that could leave `from`. */
function groupsOf(movable, max = 5) {
  const seen = new Map();
  for (const p of movable) for (let k = 0; k < Math.min(max, movable.length); k++) {
    const g = [p, ...nearest(p, movable.filter((x) => x !== p), k)];
    seen.set(g.map((x) => x.id).sort().join(), g);
  }
  return [...seen.values()];
}

/**
 * The plan to show. Days in trip.hold are left exactly as they are.
 * The search is limited by work done, not by the clock, so a slow phone gets the same days as a fast laptop.
 */
export function arrange(trip, pack, router = null, budget = 400000) {
  const travelFor = timedTravel(trip, pack, router);
  let first = planTrip(trip, pack);
  if (first.failedHolds) {
    // The engine refuses a day on estimated travel. The timetable, or that day's own rules, may still allow it: that is what the preview used, so it decides.
    const real = {}; for (const d of first.failedHolds) { const ps = trip.hold[d].map((id) => trip.places.find((p) => p.id === id)).filter(Boolean), got = solveDay(tripOn(trip, d, ps), d, ps, travelFor(d)); if (got) real[d] = got; }
    const lost = first.failedHolds.filter((d) => !real[d]);
    if (Object.keys(real).length) {
      const own = new Set(Object.keys(real).flatMap((d) => trip.hold[d])), rest = planTrip({ ...trip, places: trip.places.filter((p) => !own.has(p.id)), hold: Object.fromEntries(Object.entries(trip.hold).filter(([d]) => !real[d] && !lost.includes(Number(d)))) }, pack), out = [];
      first = { ...rest, days: rest.days.map((x, d) => { if (!real[d]) return x; out.push(...x.stops.map((s) => ({ place: s.place, reason: 'There is no room left on the other days.' }))); return real[d]; }) }; first.unplaced = [...rest.unplaced, ...out]; delete first.failedHolds; if (lost.length) first.failedHolds = lost;
    }
    if (lost.length) trip = releaseDays(trip, lost);
  }
  /** Times a plan again with `check`, letting go of the least important places when a day cannot be done. */
  const settle = (plan, check) => {
    const out = [], failed = [];
    const days = plan.days.map((d) => {
      let places = d.stops.map((s) => s.place), got = check(d.day, places, d);
      if (!got && trip.hold?.[d.day]) { failed.push(d.day); return d; }
      while (!got && places.length) { const drop = [...places].sort((a, b) => (isFixed(trip, a) - isFixed(trip, b)) || RANK[b.priority] - RANK[a.priority] || b.duration - a.duration)[0]; places = places.filter((p) => p !== drop); out.push({ place: drop, reason: 'It does not fit with the buses and trains that run that day.' }); got = check(d.day, places, null); }
      return got;
    });
    return { ...plan, days, unplaced: [...plan.unplaced, ...out], failed };
  };
  const again = (failed) => ({ ...arrange(releaseDays(trip, failed), pack, router, budget), failedHolds: [...(first.failedHolds || []), ...failed] });
  // The engine's first plan used estimates, so check it against the timetable before improving it.
  if (router || trip.starts || trip.noCar || trip.places.some((p) => p.open >= EVENING)) { const got = settle(first, solver(trip, travelFor)); if (got.failed.length) return again(got.failed); first = { ...first, days: got.days, unplaced: got.unplaced }; }
  const solve = solver(trip, travelFor), pace = paceOf(trip); let work = 0;
  // Fuller than both days are now and than the pace allows: never an improvement, and the slowest to time.
  const visits = (list) => sum(list, (p) => p.duration) / 60;
  const tooFull = (list, a, b) => list.length > Math.max(pace.stops + 1, days[a].stops.length, days[b].stops.length) || visits(list) > Math.max(pace.hours, loadOf(days[a]).effort, loadOf(days[b]).effort);
  const held = (d) => Boolean(trip.hold?.[d]);
  let days = first.days, now = score(days, trip);
  const sets = () => days.map((d) => d.stops.map((s) => s.place));
  for (let pass = 0; pass < 30 && work < budget; pass++) {
    let best = null; const at = sets();
    const consider = (a, b, A, B) => {
      if (tooFull(A, a, b) || tooFull(B, a, b)) return; work += 2 ** A.length + 2 ** B.length;
      const x = solve(a, A); if (!x) return; const y = solve(b, B); if (!y) return;
      const next = days.map((d, i) => (i === a ? x : i === b ? y : d)), s = score(next, trip);
      if (s < now - 1 && (!best || s < best.s)) best = { s, next };
    };
    for (let a = 0; a < days.length; a++) {
      // On a day kept as it was, only places added since may still look for a better home.
      const kept = held(a) ? new Set(trip.hold[a]) : null, movable = at[a].filter((p) => !isFixed(trip, p) && !kept?.has(p.id));
      const groups = groupsOf(movable);
      for (let b = 0; b < days.length; b++) {
        if (a === b || (held(b) && !kept)) continue;
        const back = kept || held(b) ? [] : groupsOf(at[b].filter((p) => !isFixed(trip, p) && canGo(trip, p, a)), 2);
        for (const g of groups) {
          if (work > budget) break;
          if (g.some((p) => !canGo(trip, p, b))) continue;
          const A = at[a].filter((p) => !g.includes(p));
          consider(a, b, A, [...at[b], ...g]);
          if (g.length <= 3) for (const h of back) consider(a, b, [...A, ...h], [...at[b].filter((p) => !h.includes(p)), ...g]);
        }
      }
    }
    if (!best) break;
    days = best.next; now = best.s;
  }
  const unplaced = [];
  for (const u of first.unplaced) {
    const at = sets(); let best = null;
    for (let d = 0; d < days.length; d++) {
      if (held(d) || !canGo(trip, u.place, d)) continue;
      const x = solve(d, [...at[d], u.place]); if (!x) continue;
      const next = days.map((y, i) => (i === d ? x : y)), s = score(next, trip);
      if (!best || s < best.s) best = { s, next };
    }
    if (best) days = best.next; else unplaced.push(u);
  }
  if (!router && !trip.starts && !trip.noCar) return { ...first, days, unplaced, work };
  const last = settle({ days, unplaced }, (day, places, d) => { const x = d || solve(day, places); return x && exactly(trip, x, travelFor); });
  return last.failed.length ? again(last.failed) : { ...first, days: last.days, unplaced: last.unplaced, work };
}

/** At most two concrete moves that would even the trip out. Bookings, pinned days and hand-placed stops never move. */
export function suggest(trip, plan, pack, router = null) {
  if (plan.days.length < 2) return [];
  // Orders the traveller made stay in order; orders the planner made may change.
  const hold = Object.fromEntries(Object.entries(trip.hold || {}).filter(([d]) => trip.byHand?.[d]));
  const free = { ...trip, hold }, travelFor = timedTravel(trip, pack, router), solve = solver(free, travelFor);
  const now = score(plan.days, trip), loads = plan.days.map(loadOf), at = plan.days.map((d) => d.stops.map((s) => s.place)), out = [];
  for (let a = 0; a < at.length; a++) for (const g of groupsOf(at[a].filter((p) => !isFixed(trip, p)), 4)) for (let b = 0; b < at.length; b++) {
    if (a === b || loads[a].effort - loads[b].effort < 1.5 || g.some((p) => !canGo(trip, p, b))) continue;
    const x = solve(a, at[a].filter((p) => !g.includes(p))), y = solve(b, [...at[b], ...g]);
    if (!x || !y) continue;
    const travelChange = Math.round(x.travelMinutes + y.travelMinutes - plan.days[a].travelMinutes - plan.days[b].travelMinutes);
    const gap = Math.abs(loadOf(x).effort - loadOf(y).effort), gain = now - score(plan.days.map((d, i) => (i === a ? x : i === b ? y : d)), trip);
    if (gain < 15 || travelChange > 25 || gap > loads[a].effort - loads[b].effort - 1) continue;
    const ids = at[a].filter((p) => g.includes(p)).map((p) => p.id), key = `${[...ids].sort().join()}>${b}`;
    if (trip.dismissed?.includes(key)) continue;
    out.push({ key, ids, from: a, to: b, gain, travelChange, before: { from: loads[a], to: loads[b] }, after: { from: loadOf(x), to: loadOf(y) }, days: { [a]: x, [b]: y }, orders: { [a]: x.stops.map((s) => s.place.id), [b]: y.stops.map((s) => s.place.id) } });
  }
  out.sort((x, y) => y.gain - x.gain);
  const picked = []; let looked = 0;
  for (const tip of out) {
    if (picked.length === 2 || (router && looked >= 6)) break;
    if (picked.length && (tip.from === picked[0].from || tip.ids.some((id) => picked[0].ids.includes(id)))) continue;
    if (!router) { picked.push(tip); continue; }
    // Promise only what the real departures allow.
    looked++; const x = exactly(free, tip.days[tip.from], travelFor), y = exactly(free, tip.days[tip.to], travelFor); if (!x || !y) continue;
    const travelChange = Math.round(x.travelMinutes + y.travelMinutes - plan.days[tip.from].travelMinutes - plan.days[tip.to].travelMinutes); if (travelChange > 25) continue;
    picked.push({ ...tip, travelChange, days: { [tip.from]: x, [tip.to]: y }, after: { from: loadOf(x), to: loadOf(y) } });
  }
  return picked;
}

const clock = (m) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(Math.round(m) % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };

/** Chosen transport only makes sense while its two stops are still neighbours. */
export function pruneModes(legModes, orders) {
  const out = { ...legModes };
  for (const ids of Object.values(orders)) {
    const run = ['home', ...ids, 'home'], pairs = new Set(run.slice(1).map((id, i) => `${run[i]}>${id}`));
    for (const key of Object.keys(out)) { const [f, t] = key.split('>'); if (run.includes(f) && run.includes(t) && !pairs.has(key)) delete out[key]; }
  }
  return out;
}

/** Times a hand-made order without saving it. orders: {day: [ids]}. moved: the place being carried. */
export function tryOrders(trip, orders, moved, pack, router = null) {
  const place = trip.places.find((p) => p.id === moved), t = { ...trip, hold: { ...trip.hold, ...orders }, legModes: pruneModes(trip.legModes, orders) };
  const travelFor = timedTravel(trip, pack, router), days = {};
  for (const [d, ids] of Object.entries(orders)) {
    const day = Number(d), places = ids.map((id) => trip.places.find((p) => p.id === id)), solve = (ps, tt = t) => solveDay(tripOn(tt, day, ps), day, ps, travelFor(day));
    if (ids.includes(moved)) {
      if (place.day != null && place.day !== day) return { ok: false, reason: 'pinned' };
      if (!canGo(trip, place, day)) return { ok: false, reason: 'closed-day' };
      if (ids.length > MAX_STOPS) return { ok: false, reason: 'too-many', limit: MAX_STOPS };
    }
    const got = solve(places);
    if (got) { days[day] = settleStart(got, travelFor); continue; }
    const loose = solveDay(tripOn({ ...t, hold: { ...t.hold, [day]: undefined } }, day, places), day, places, travelFor(day, true));
    const better = loose ? loose.stops.map((s) => s.place.id) : null;
    const swap = (p, change) => places.map((x) => (x === p ? { ...x, ...change } : x));
    // The carried place's own closing time is the most useful answer, then a booking, then someone else's hours.
    const late = { ...t, dayEnd: 2880 };
    if (ids.includes(moved) && place.close != null && !solve(places, late) && solve(swap(place, { close: null }), late)) return { ok: false, reason: 'closes', name: place.name, at: clock(place.close), better };
    for (const p of places) if (p.fixedTime != null && solve(swap(p, { fixedTime: null }))) return { ok: false, reason: 'booking', name: p.name, at: clock(p.fixedTime), better };
    for (const p of places) if (p.close != null && solve(swap(p, { close: null }))) return { ok: false, reason: 'closes', name: p.name, at: clock(p.close), better };
    return { ok: false, reason: 'too-long', at: clock(trip.dayEnd), better };
  }
  return { ok: true, days };
}
