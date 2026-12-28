// Balance and pace, layered on the untouched planning engine.
// The engine finds good routes. It has two blind spots: it charges for free time between stops but not for a late
// start, so a day with an evening booking stays empty; and nothing in it values an even trip.
// This layer starts from the engine's plan and moves places between days, using the engine to time every candidate.
import { planTrip, solveDay, releaseDays, weekdayOf, MAX_STOPS } from '../../app/js/planner.js';
import { createTravel, km } from '../../app/js/travel.js';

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
const canGo = (trip, p, day) => (p.day == null || p.day === day) && !(p.closedDays || []).includes(weekdayOf(trip.startDate, day));

function solver(trip, travel) {
  const memo = new Map();
  return (day, places) => {
    const key = `${day}|${places.map((p) => p.id).sort().join()}`;
    if (!memo.has(key)) memo.set(key, places.length > MAX_STOPS ? null : solveDay(trip, day, places, travel));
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
export function arrange(trip, pack, budget = 400000) {
  const first = planTrip(trip, pack);
  if (first.failedHolds) trip = releaseDays(trip, first.failedHolds);
  const travel = createTravel({ pack, userLots: trip.lots || [], style: trip.style });
  const solve = solver(trip, travel), pace = paceOf(trip); let work = 0;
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
  return { ...first, days, unplaced, work };
}

/** At most two concrete moves that would even the trip out. Bookings, pinned days and hand-placed stops never move. */
export function suggest(trip, plan, pack) {
  if (plan.days.length < 2) return [];
  // Orders the traveller made stay in order; orders the planner made may change.
  const hold = Object.fromEntries(Object.entries(trip.hold || {}).filter(([d]) => trip.byHand?.[d]));
  const free = { ...trip, hold }, travel = createTravel({ pack, userLots: trip.lots || [], style: trip.style }), solve = solver(free, travel);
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
  const second = out.find((s) => s.from !== out[0].from && !s.ids.some((id) => out[0].ids.includes(id)));
  return [out[0], second].filter(Boolean);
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
export function tryOrders(trip, orders, moved, pack) {
  const place = trip.places.find((p) => p.id === moved), t = { ...trip, hold: { ...trip.hold, ...orders }, legModes: pruneModes(trip.legModes, orders) };
  const travel = createTravel({ pack, userLots: trip.lots || [], style: trip.style }), days = {};
  for (const [d, ids] of Object.entries(orders)) {
    const day = Number(d), places = ids.map((id) => trip.places.find((p) => p.id === id)), solve = (ps, tt = t) => solveDay(tt, day, ps, travel);
    if (ids.includes(moved)) {
      if (place.day != null && place.day !== day) return { ok: false, reason: 'pinned' };
      if (!canGo(trip, place, day)) return { ok: false, reason: 'closed-day' };
      if (ids.length > MAX_STOPS) return { ok: false, reason: 'too-many', limit: MAX_STOPS };
    }
    const got = solve(places);
    if (got) { days[day] = got; continue; }
    const loose = solve(places, { ...t, hold: { ...t.hold, [day]: undefined } });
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
