// Real departures for the planning engine. The engine asks "how can I get from here to there at this minute?";
// this answers with its own options, but every bus or train journey it can look up is replaced by a timetabled one.
// Driving, parking and walking stay the engine's estimates. A place with no stop nearby keeps the estimate, labelled so.
import { createTravel, driveMinutes, walkMinutes } from '../../../app/js/travel.js';

const SPAN = 120, TYPICAL_WAIT = 6; // while comparing plans: one lookup per two hours, plus an ordinary wait
const LEAVE_EVERY = 5; // set off on five-minute marks: how people leave, and far fewer lookups
export const dateOf = (start, day) => { const d = new Date(`${start}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + day); return d.toISOString().slice(0, 10); };

// Answers outlive one planning run, so the second plan of a trip is quick.
const known = new WeakMap();
const spot = (p) => `${p.lat},${p.lng}`;

/**
 * travelFor(day) for one trip: exact departures. travelFor(day, true): typical times for that part of the day, for
 * comparing hundreds of possible days quickly. Only days timed exactly are ever shown. router may be null, which gives the engine's own estimates.
 */
export function timedTravel(trip, pack, router) {
  const base = createTravel({ pack, userLots: trip.lots || [], style: trip.style });
  /** trip.leaveCar: a car left at the hotel stays there when going back for it takes far longer than any other way. Waiting costs little in a plan, so a long gap could otherwise be spent fetching the car. */
  const worth = (list, car) => { if (!trip.leaveCar || car?.id !== 'home') return list; const rest = list.filter((o) => o.mode !== 'fetch'), best = Math.min(...rest.map((o) => o.minutes)); return rest.length ? list.filter((o) => o.mode !== 'fetch' || o.minutes <= best + 30) : list; };
  if (!router) return () => (trip.leaveCar ? { ...base, options: (from, to, car, minute, weekday) => worth(base.options(from, to, car, minute, weekday), car) } : base);
  const home = { ...trip.hotel, id: 'home' }, points = [home, ...trip.places, ...base.lots], byId = new Map(points.map((p) => [p.id, p]));
  const covered = new Map(points.map((p) => [p.id, router.covers(p)]));
  if (!known.has(router)) known.set(router, new Map()); const perDate = known.get(router);

  function lookups(date) {
    if (!perDate.has(date)) perDate.set(date, { exact: new Map(), typical: new Map() });
    const kept = perDate.get(date); // from>to: [[asked, leave, journey]]
    return { exact: finder(date, kept.exact), typical: finder(date, kept.typical, SPAN) };
  }
  function finder(date, seen, span) {
    const lots = base.lots, spots = [home, ...trip.places];
    return (from, to, minute) => {
      const t = span ? Math.floor(minute / span) * span + span / 3 : Math.ceil(minute / LEAVE_EVERY - 1e-6) * LEAVE_EVERY, key = `${spot(from)}>${spot(to)}`;
      // A journey that sets off at 10:07 is also the answer for anyone ready between the time asked and 10:07.
      const hit = seen.get(key)?.find(([a, l]) => a <= t && t <= l); if (hit) return hit[2];
      const list = spots.includes(to) || !lots.includes(to) ? spots : [...spots, ...lots];
      router.search(from, list, date, t).forEach((j, i) => { const k = `${spot(from)}>${spot(list[i])}`; if (!seen.has(k)) seen.set(k, []); seen.get(k).push([t, j ? Math.max(t, j.leave) : t, j]); });
      return seen.get(key).at(-1)[2];
    };
  }

  const made = new Map();
  return (day, rough = false) => { const k = `${day}|${rough}`; if (!made.has(k)) made.set(k, make(day, rough)); return made.get(k); };
  function make(day, rough) {
    const find = lookups(dateOf(trip.startDate, day))[rough ? 'typical' : 'exact'], options = new Map();
    /** Car-free travel between two points: {minutes, transit} by timetable, or null when nothing runs. */
    const ride = (from, to, minute) => {
      const a = byId.get(from.id) || from, b = byId.get(to.id) || to; if (!covered.get(a.id) || !covered.get(b.id)) return undefined;
      const j = find(a, b, minute); if (j && rough) { const minutes = j.arrive - j.leave + TYPICAL_WAIT; return { minutes, transit: { ...j, minutes } }; }
      return j ? { minutes: j.arrive - minute, transit: { ...j, minutes: j.arrive - minute } } : null;
    };
    const onward = (from, to, minute, given) => {
      const got = ride(from, to, minute), w = walkMinutes(from, to);
      if (got === undefined) return given; if (w <= 25 && (!got || w <= got.minutes)) return { kind: 'walk', minutes: w };
      return got && { kind: 'transit', ...got };
    };
    function time(o, from, to, minute, weekday) {
      if (o.mode === 'transit') {
        const got = ride(from, to, minute); if (got === undefined) return o; if (!got) return null;
        return { ...o, minutes: got.minutes, hassle: o.hassle + got.transit.changes * 4, guess: false, steps: [{ kind: 'transit', from, to, ...got }] };
      }
      if (rough) return o; // stations with parking are many and rarely decide a plan: the estimate will do until the chosen day is timed
      if (o.mode === 'parkride') {
        const [drive, park, last] = o.steps, on = onward(o.lot, to, minute + drive.minutes + park.minutes, last); if (!on) return null;
        return { ...o, minutes: drive.minutes + park.minutes + on.minutes, hassle: o.hassle + (on.transit?.changes || 0) * 4, steps: [drive, park, { ...on, from: o.lot, to }] };
      }
      if (o.mode === 'fetch') {
        const [back, drive, park] = o.steps, on = onward(from, back.to, minute, back); if (!on) return null;
        const minutes = driveMinutes(drive.from, to, minute + on.minutes, weekday);
        return { ...o, minutes: on.minutes + minutes + park.minutes, steps: [{ ...on, from, to: back.to }, { ...drive, minutes }, park] };
      }
      return o;
    }
    return { ...base, options(from, to, car, minute, weekday) {
      const key = `${from.id}>${to.id}|${car?.id}|${minute}`; if (options.has(key)) return options.get(key);
      const got = worth(base.options(from, to, car, minute, weekday).map((o) => time(o, from, to, minute, weekday)).filter(Boolean), car); options.set(key, got); return got;
    } };
  }
}

/** The engine times the first journey from the start of the day, then slides it to meet the first stop. A timetable cannot slide, so look it up again. */
export function settleStart(day, travelFor) {
  if (!day?.stops.length) return day;
  const travel = travelFor(day.day), stops = day.stops.map((s, i) => (i && s.wait >= 15 && onTimetable(s.option) && !s.option.steps.some((x) => x.kind === 'drive') ? { ...s, ...(latest(s, travel, day.weekday, s.depart) || {}), wait: s.wait } : s));
  day = { ...day, stops }; const first = stops[0]; if (!onTimetable(first.option)) return { ...day, stops: [{ ...first, all: first.all.map((x) => (onTimetable(x) ? ownStart(first, travel, day.weekday, x) : x)) }, ...stops.slice(1)] };
  const best = latest(first, travel, day.weekday, 0);
  if (!best) return day;
  const change = best.option.minutes - first.option.minutes;
  return { ...day, stops: [{ ...first, ...best }, ...stops.slice(1)], travelMinutes: day.travelMinutes + change, rawCost: day.rawCost + change };
}
const onTimetable = (o) => o.steps.some((s) => s.transit?.kind === 'timetable');
/** Every way on offer is timed for its own best start, so the time compared is the time you get after choosing it. */
function ownStart(first, travel, weekday, x) {
  for (let t = Math.floor(first.begin / LEAVE_EVERY) * LEAVE_EVERY - LEAVE_EVERY, n = 0; t >= 0 && n < 40; t -= LEAVE_EVERY, n++) { const o = travel.options(first.from, first.place, first.carBefore, t, weekday).find((y) => y.mode === x.mode && y.car?.id === x.car?.id); if (o && t + o.minutes <= first.begin) return { ...o, startAt: t }; }
  return x;
}
/** The last sensible moment to set off and still be there when the visit begins. */
function latest(first, travel, weekday, from) {
  let best = null;
  for (let t = Math.floor(first.begin / LEAVE_EVERY) * LEAVE_EVERY - LEAVE_EVERY, tries = 0; t >= from && tries < 40; t -= LEAVE_EVERY, tries++) {
    const all = travel.options(first.from, first.place, first.carBefore, t, weekday), o = all.find((x) => x.mode === first.option.mode && x.car?.id === first.option.car?.id);
    if (o && t + o.minutes <= first.begin) { best = { option: o, all: all.map((x) => (x === o || !onTimetable(x) ? x : ownStart(first, travel, weekday, x))), depart: t, arrive: t + o.minutes, wait: first.begin - t - o.minutes }; break; }
  }
  return best;
}
