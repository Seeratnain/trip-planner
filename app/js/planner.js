// The planner: which day each place goes on, in what order, and how to travel each leg.
// It tracks the car through the whole day, so a drive is only offered from where the car is.
import { createTravel, km, retime } from './travel.js';

export const MAX_STOPS = 7;
const PRIORITY_ORDER = { must: 0, want: 1, maybe: 2 };

export const weekdayOf = (startDate, day) => {
  const d = new Date(`${startDate}T12:00:00`);
  d.setDate(d.getDate() + day);
  return d.getDay();
};

export function planTrip(trip, pack) {
  const travel = createTravel({ pack, userLots: trip.lots || [], style: trip.style });
  const memo = new Map();
  const solve = (day, places) => {
    const key = `${day}|${places.map((p) => p.id).sort().join(',')}`;
    if (!memo.has(key)) memo.set(key, solveDay(trip, day, places, travel));
    return memo.get(key);
  };

  const days = Array.from({ length: trip.days }, () => []);
  const unplaced = [];
  const allowed = (p, day) => (p.day == null || p.day === day)
    && !(p.closedDays || []).includes(weekdayOf(trip.startDate, day));

  // Days where the traveller chose transport keep their places and order. If that choice makes the
  // day impossible, the hold is dropped and reported rather than quietly ignored.
  const held = new Set();
  const failedHolds = [];
  for (const [d, ids] of Object.entries(trip.hold || {})) {
    const day = Number(d);
    if (day >= trip.days) continue;
    const places = ids.map((id) => trip.places.find((p) => p.id === id)).filter((p) => p && allowed(p, day));
    if (solve(day, places)) {
      days[day] = places;
      places.forEach((p) => held.add(p));
    } else {
      failedHolds.push(day);
    }
  }
  if (failedHolds.length) return { ...planTrip(releaseDays(trip, failedHolds), pack), failedHolds };

  const queue = trip.places.filter((p) => !held.has(p)).sort((a, b) =>
    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
    || (b.fixedTime != null) - (a.fixedTime != null)
    || (b.day != null) - (a.day != null)
    || b.duration - a.duration);

  for (const place of queue) {
    let best = null;
    for (let day = 0; day < trip.days; day++) {
      if (!allowed(place, day) || days[day].length >= MAX_STOPS) continue;
      const after = solve(day, [...days[day], place]);
      if (!after) continue;
      const added = after.cost - solve(day, days[day]).cost;
      if (!best || added < best.added) best = { day, added };
    }
    if (best) days[best.day].push(place);
    else unplaced.push(place);
  }

  improve(days, solve, (p, day) => (held.has(p) ? days[day].includes(p) : allowed(p, day)));

  // Moving places around can free up room for something that did not fit at first.
  for (const place of [...unplaced]) {
    for (let day = 0; day < trip.days; day++) {
      if (allowed(place, day) && days[day].length < MAX_STOPS && solve(day, [...days[day], place])) {
        days[day].push(place);
        unplaced.splice(unplaced.indexOf(place), 1);
        break;
      }
    }
  }

  return {
    days: days.map((places, day) => solve(day, places)),
    unplaced: unplaced.map((place) => ({ place, reason: whyNot(trip, place, allowed, solve, days) })),
  };
}

/** Forget the held order and chosen transport for some days. */
export function releaseDays(trip, which) {
  const hold = { ...trip.hold };
  const legModes = { ...trip.legModes };
  for (const day of which) {
    const ids = ['home', ...(hold[day] || [])];
    for (const key of Object.keys(legModes)) {
      const [from, to] = key.split('>');
      if (ids.includes(from) && ids.includes(to)) delete legModes[key];
    }
    delete hold[day];
  }
  return { ...trip, hold, legModes };
}

// Move places or small groups between days, and swap pairs, while that lowers the total cost.
function improve(days, solve, allowed) {
  const cost = (day, places) => solve(day, places)?.cost ?? Infinity;
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let a = 0; a < days.length; a++) {
      for (const p of [...days[a]]) {
        const without = days[a].filter((x) => x !== p);
        const base = cost(a, days[a]);
        let best = null;
        for (let b = 0; b < days.length; b++) {
          if (b === a || !allowed(p, b)) continue;
          const now = base + cost(b, days[b]);
          if (days[b].length < MAX_STOPS) {
            const next = cost(a, without) + cost(b, [...days[b], p]);
            if (next < now - 0.5 && (!best || next - now < best.gain)) {
              best = { gain: next - now, b, swap: null };
            }
          }
          // Neighbours often only make sense together, so also try moving small groups.
          const near = without.filter((x) => allowed(x, b)).sort((x, y) => km(x, p) - km(y, p));
          for (let k = 1; k <= Math.min(3, near.length); k++) {
            const group = [p, ...near.slice(0, k)];
            if (days[b].length + group.length > MAX_STOPS) break;
            const next = cost(a, days[a].filter((x) => !group.includes(x))) + cost(b, [...days[b], ...group]);
            if (next < now - 0.5 && (!best || next - now < best.gain)) {
              best = { gain: next - now, b, swap: null, group };
            }
          }
          for (const q of days[b]) {
            if (!allowed(q, a)) continue;
            const next = cost(a, [...without, q]) + cost(b, [...days[b].filter((x) => x !== q), p]);
            if (next < now - 0.5 && (!best || next - now < best.gain)) {
              best = { gain: next - now, b, swap: q };
            }
          }
        }
        if (best) {
          const moving = best.group || [p];
          days[a] = [...days[a].filter((x) => !moving.includes(x)), ...(best.swap ? [best.swap] : [])];
          days[best.b] = [...days[best.b].filter((x) => x !== best.swap), ...moving];
          changed = true;
          break;
        }
      }
    }
    if (!changed) return;
  }
}

function whyNot(trip, place, allowed, solve, days) {
  const open = days.map((_, d) => d).filter((d) => allowed(place, d));
  if (!open.length) return 'It is closed on every day it could go.';
  if (place.close != null && place.close - (place.open ?? 0) < place.duration) {
    return 'The visit is longer than its opening hours.';
  }
  if (!open.some((d) => solve(d, [place]))) {
    return place.fixedTime != null
      ? 'Its fixed time does not fit between your day start and end.'
      : 'It does not fit in a day, even on its own.';
  }
  return 'The days it could go on are already full.';
}

/** Best order and transport for one day, or null when the places cannot all fit. */
export function solveDay(trip, day, places, travel) {
  const weekday = weekdayOf(trip.startDate, day);
  const home = { ...trip.hotel, id: 'home' };
  const n = places.length;
  if (n > MAX_STOPS) return null;
  const full = (1 << n) - 1;
  const start = { t: trip.dayStart, cost: 0, at: home, car: trip.hasCar ? home : null, prev: null };
  const layers = Array.from({ length: full + 1 }, () => new Map());
  layers[0].set('home', [start]);

  const choices = (from, to, car, t) => {
    const all = travel.options(from, to, car, t, weekday);
    const forced = trip.legModes?.[`${from.id}>${to.id}`];
    const match = forced && all.filter((o) => o.mode === forced);
    // On a held day a chosen way is binding, so a route that rules it out is not allowed.
    const binding = forced && trip.hold?.[day];
    return { all, use: match?.length || binding ? match : all, forced: Boolean(match?.length) };
  };

  // Held places keep their relative order, and a leg with chosen transport stays a leg.
  const index = new Map(places.map((p, i) => [p.id, i]));
  const before = new Array(n).fill(0);
  let earlier = 0;
  for (const id of trip.hold?.[day] || []) {
    if (index.has(id)) { before[index.get(id)] = earlier; earlier |= 1 << index.get(id); }
  }
  const mustFollow = new Map();
  for (const key of trip.hold?.[day] ? Object.keys(trip.legModes || {}) : []) {
    const [from, to] = key.split('>');
    if ((from === 'home' || index.has(from)) && (to === 'home' || index.has(to))) mustFollow.set(to, from);
  }
  const mayFollow = (from, to) => !mustFollow.has(to.id) || mustFollow.get(to.id) === from.id;

  // Keep the cheapest and the earliest way to reach each state; tight windows may need the latter.
  const keep = (layer, key, label) => {
    const list = layer.get(key);
    if (!list) { layer.set(key, [label]); return; }
    if (list.some((l) => l.cost <= label.cost && l.t <= label.t)) return;
    list.push(label);
    if (list.length > 2) {
      const cheap = list.reduce((a, b) => (b.cost < a.cost ? b : a));
      const early = list.reduce((a, b) => (b.t < a.t ? b : a));
      layer.set(key, cheap === early ? [cheap] : [cheap, early]);
    }
  };

  for (let mask = 0; mask < full; mask++) {
    for (const labels of layers[mask].values()) {
      for (const label of labels) {
        for (let i = 0; i < n; i++) {
          if (mask & (1 << i)) continue;
          const place = places[i];
          if ((before[i] & ~mask) || !mayFollow(label.at, place)) continue;
          const { all, use, forced } = choices(label.at, place, label.car, label.t);
          for (const option of use) {
            const arrive = label.t + option.minutes;
            const begin = place.fixedTime ?? Math.max(arrive, place.open ?? 0);
            if (arrive > begin) continue;
            const end = begin + place.duration;
            if (place.close != null && end > place.close) continue;
            if (end > trip.dayEnd) continue;
            const wait = begin - arrive;
            keep(layers[mask | (1 << i)], `${i}|${option.car?.id ?? ''}`, {
              t: end, at: place, car: option.car, prev: label,
              // Waiting before the first stop is free: you simply leave the hotel later.
              cost: label.cost + option.minutes + option.hassle + (label.at === home ? 0 : wait * 0.4),
              leg: { option, all, forced, depart: label.t, arrive, wait, begin, end, place },
            });
          }
        }
      }
    }
  }

  if (n === 0) return { day, weekday, stops: [], cost: 0, travelMinutes: 0, freeMinutes: 0 };

  let best = null;
  for (const labels of layers[full].values()) {
    for (const label of labels) {
      if (!mayFollow(label.at, home)) continue;
      const { all, use, forced } = choices(label.at, home, label.car, label.t);
      for (const option of use) {
        // The night ends with the car back at the hotel, never stranded at a station.
        if (option.car && option.car.id !== 'home') continue;
        const arrive = label.t + option.minutes;
        if (arrive > trip.dayEnd) continue;
        const cost = label.cost + option.minutes + option.hassle;
        if (!best || cost < best.cost) {
          best = { cost, label, home: { option, all, forced, depart: label.t, arrive } };
        }
      }
    }
  }
  if (!best) return null;

  const stops = [];
  for (let l = best.label; l.prev; l = l.prev) stops.unshift({ ...l.leg, from: l.prev.at, carBefore: l.prev.car });
  leaveLater(stops[0], travel, weekday);

  const travelMinutes = [...stops, best.home].reduce((s, x) => s + x.option.minutes, 0);
  const visits = places.reduce((s, p) => s + p.duration, 0);
  return {
    day, weekday, stops,
    home: { ...best.home, from: best.label.at, carBefore: best.label.car, to: home },
    travelMinutes,
    freeMinutes: stops.reduce((s, x) => s + x.wait, 0),
    // Long days cost progressively more, which spreads places across the trip.
    rawCost: best.cost,
    cost: best.cost + ((travelMinutes + visits) / 60) ** 2 * 1.5,
  };
}

function leaveLater(first, travel, weekday) {
  if (first.wait < 1) return;
  const depart = first.depart + first.wait;
  first.option = retime(first.option, depart, weekday);
  first.all = travel.options(first.from, first.place, first.carBefore, depart, weekday)
    .map((o) => (o.mode === first.option.mode ? first.option : o));
  first.arrive = first.begin;
  first.depart = first.begin - first.option.minutes;
  first.wait = 0;
}
