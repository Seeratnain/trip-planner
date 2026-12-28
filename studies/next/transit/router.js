// Timetable routing for any network made by build.py. Runs on the device: no server, no key.
// Method: RAPTOR, one round per vehicle boarded, so journeys with fewer changes are always known.
import { km } from '../../../app/js/travel.js';

const WALK = 1.25 / 4.8 * 60;             // minutes per straight-line km, as the planner uses
const NEAR = { bus: 0.9, rail: 1.6 };     // km someone will walk to a stop
const CHANGE_KM = 0.3, ROOM = 5, EARLY = 3, ROUNDS = 4, HORIZON = 180, PER_CHANGE = 6;
const NONE = 32000;
// ROOM: minutes to spare at every change, on top of the walk. EARLY: minutes at the first stop before the vehicle is due.
export const SPARE = { change: ROOM, first: EARLY };
const iso = (d) => d.replaceAll('-', '');
const weekday = (d) => (new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6))).getUTCDay() + 6) % 7;
const shift = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6) + n)).toISOString().slice(0, 10).replaceAll('-', '');
const undelta = (v) => { let s = 0; return v.map((x) => (s += x)); };

export function createRouter(net) {
  const { stops, patterns, routes, services } = net, n = stops.length;
  const isRail = new Uint8Array(n), at = Array.from({ length: n }, () => []);
  patterns.forEach((p, i) => p[2].forEach((s, k) => { at[s].push(i, k); if (routes[p[0]][2] !== 3) isRail[s] = 1; }));
  const cell = (lat, lng) => `${Math.floor(lat / 0.016)}|${Math.floor(lng / 0.016)}`, grid = new Map();
  stops.forEach((s, i) => { const c = cell(s[1], s[2]); if (!grid.has(c)) grid.set(c, []); grid.get(c).push(i); });
  const around = (lat, lng, max) => {
    const out = [], a = Math.floor(lat / 0.016), b = Math.floor(lng / 0.016);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 2; j <= b + 2; j++) for (const s of grid.get(`${i}|${j}`) || []) {
      const d = km({ lat, lng }, { lat: stops[s][1], lng: stops[s][2] }); if (d <= (typeof max === 'number' ? max : isRail[s] ? max.rail : max.bus)) out.push([s, d * WALK]);
    }
    return out;
  };
  const paths = [];
  const pathsFrom = (s) => (paths[s] ||= Int32Array.from(around(stops[s][1], stops[s][2], CHANGE_KM).filter(([o]) => o !== s && at[o].length)
    .sort((a, b) => a[1] - b[1]).map(([o, w]) => [o, Math.ceil(w) + ROOM]).flat()));

  /** The date whose timetable to use. Outside a file's dates: the nearest ordinary day that also runs on this weekday. */
  const running = (feed, date) => services.flatMap((s, i) => (s.feed === feed && (s.add.includes(date) || (s.start && s.start <= date && date <= s.end && s.mask[weekday(date)] === '1' && !s.cut.includes(date))) ? [i] : []));
  const dates = new Map();
  function useDate(feed, date) {
    const key = `${feed}|${date}`; if (dates.has(key)) return dates.get(key);
    const f = net.feeds[feed]; let got = { date, assumed: false };
    if (date < f.start || date > f.end) {
      const w = weekday(date), end = date > f.end ? f.end : f.start, step = date > f.end ? -1 : 1; got = null;
      for (let i = 0, d = end; i < 60 && d >= f.start && d <= f.end; i++, d = shift(d, step)) {
        const on = running(feed, d); if (on.length && on.every((s) => services[s].mask[w] === '1' && !services[s].add.includes(d))) { got = { date: d, assumed: true }; break; }
      }
    }
    dates.set(key, got); return got;
  }

  const tables = new Map();
  /** Every vehicle of the day per pattern, in order. */
  function table(date) {
    if (tables.has(date)) return tables.get(date);
    const on = new Set(), assumed = [];
    net.feeds.forEach((_, f) => { const u = useDate(f, date); if (u) running(f, u.date).forEach((s) => on.add(s)); assumed[f] = u ? u.assumed : null; });
    const t = patterns.map(([, , list, profiles, runs]) => {
      const trips = [], prof = profiles.map((p) => p.map(undelta));
      for (const run of runs) if (on.has(run[0])) { let s = 0; for (let i = 2; i < run.length; i++) trips.push([s += run[i], run[1]]); }
      if (!trips.length) return null;
      trips.sort((a, b) => a[0] - b[0]); const m = list.length, dep = new Int16Array(trips.length * m), arr = new Int16Array(trips.length * m);
      trips.forEach(([s, p], i) => { const [d, a = d] = prof[p]; for (let k = 0; k < m; k++) { dep[i * m + k] = s + d[k]; arr[i * m + k] = s + a[k]; } });
      return { m, count: trips.length, dep, arr };
    });
    const got = { t, assumed }; tables.set(date, got); return got;
  }
  const noBoard = patterns.map((p) => new Set(p[5])), noAlight = patterns.map((p) => new Set(p[6]));

  // Scratch space, reused by every search.
  const ride = [], reach = [], pat = [], trip = [], from = [], to = [], foot = [];
  for (let k = 0; k <= ROUNDS; k++) { ride.push(new Int16Array(n)); reach.push(new Int16Array(n)); pat.push(new Int16Array(n)); trip.push(new Int16Array(n)); from.push(new Int16Array(n)); to.push(new Int16Array(n)); foot.push(new Int16Array(n)); }
  const near = new WeakMap(); const nearOf = (p) => { if (!near.has(p)) near.set(p, around(p.lat, p.lng, NEAR)); return near.get(p); };
  const best = new Int16Array(n), first = new Int32Array(patterns.length);

  /** Best journeys from one point to many, leaving at or after `minute`. */
  function search(origin, targets, date, minute) {
    date = iso(date); const { t, assumed } = table(date), start = Math.ceil(minute - 1e-6), limit = Math.min(start + HORIZON, NONE - 1);
    best.fill(NONE); for (let k = 0; k <= ROUNDS; k++) { ride[k].fill(NONE); reach[k].fill(NONE); }
    let marked = new Set(); const access = new Map(nearOf(origin));
    for (const [s, w] of access) { reach[0][s] = best[s] = start + Math.ceil(w) + EARLY; foot[0][s] = -1; marked.add(s); }
    let used = 0;
    for (let k = 1; k <= ROUNDS && marked.size; k++) {
      used = k; const queue = [];
      for (const s of marked) for (let i = 0; i < at[s].length; i += 2) {
        const p = at[s][i], pos = at[s][i + 1]; if (!t[p]) continue;
        if (!first[p]) { first[p] = pos + 1; queue.push(p); } else if (pos + 1 < first[p]) first[p] = pos + 1;
      }
      const rode = [];
      for (const p of queue) {
        const { m, count, dep, arr } = t[p], list = patterns[p][2]; let cur = -1, board = 0;
        for (let pos = first[p] - 1; pos < m; pos++) {
          const s = list[pos];
          if (cur >= 0 && !noAlight[p].has(pos)) {
            const a = arr[cur * m + pos];
            if (a < best[s] && a <= limit) { if (ride[k][s] === NONE) rode.push(s); ride[k][s] = reach[k][s] = best[s] = a; pat[k][s] = p; trip[k][s] = cur; from[k][s] = board; to[k][s] = pos; foot[k][s] = -1; }
          }
          let ready = reach[k - 1][s]; if (ready >= NONE || noBoard[p].has(pos) || pos === m - 1) continue;
          if (k > 1 && foot[k - 1][s] === -1) ready += ROOM;
          if (cur >= 0 && dep[cur * m + pos] <= ready) continue;
          // Earliest vehicle at this stop from `ready`: they run in order of departure.
          let lo = 0, hi = cur >= 0 ? cur : count; while (lo < hi) { const mid = (lo + hi) >> 1; if (dep[mid * m + pos] < ready) lo = mid + 1; else hi = mid; }
          if (lo < count && lo !== cur) { cur = lo; board = pos; }
        }
        first[p] = 0;
      }
      marked = new Set(rode);
      const got = reach[k], rk = ride[k], fk = foot[k];
      for (const s of rode) { const w = pathsFrom(s), t0 = rk[s]; for (let i = 0; i < w.length; i += 2) { const o = w[i], a = t0 + w[i + 1]; if (a < best[o] && a <= limit) { got[o] = best[o] = a; fk[o] = s; marked.add(o); } } }
    }
    return targets.map((target) => {
      const egress = nearOf(target); let top = null;
      for (let k = 1; k <= used; k++) for (const [s, w] of egress) if (ride[k][s] < NONE) {
        const arrive = ride[k][s] + Math.ceil(w), cost = arrive + (k - 1) * PER_CHANGE + w * 0.25; if (!top || cost < top.cost) top = { cost, arrive, k, s, w };
      }
      if (!top) return null;
      const legs = []; let s = top.s; legs.push({ kind: 'walk', minutes: Math.ceil(top.w), from: stops[s][0], to: target.name });
      for (let k = top.k; k >= 1; k--) {
        const p = pat[k][s], x = trip[k][s], { m, dep, arr } = t[p], [r, head, list] = patterns[p], b = list[from[k][s]], [short, long, type, color] = routes[r];
        legs.unshift({ kind: 'ride', type, line: short, long, color, route: r, p, at: [from[k][s], to[k][s]], towards: head, from: stops[b][0], to: stops[s][0], a: [stops[b][1], stops[b][2]], b: [stops[s][1], stops[s][2]],
          depart: dep[x * m + from[k][s]], arrive: arr[x * m + to[k][s]], stops: to[k][s] - from[k][s], assumed: assumed[services[patterns[p][4][0][0]].feed] });
        const walked = foot[k - 1][b];
        if (k > 1 && walked >= 0) { legs.unshift({ kind: 'walk', change: true, minutes: pathsFrom(walked)[pathsFrom(walked).findIndex((o, i) => i % 2 === 0 && o === b) + 1] - ROOM, from: stops[walked][0], to: stops[b][0] }); s = walked; }
        else { s = b; if (k > 1) legs.unshift({ kind: 'walk', change: true, minutes: 0, from: stops[b][0], to: stops[b][0] }); }
      }
      const walk = Math.ceil(access.get(s)); legs.unshift({ kind: 'walk', minutes: walk, from: origin.name, to: stops[s][0] });
      // The latest moment to set off for this same journey: anything before it is waiting that can be spent elsewhere.
      const rides = legs.filter((l) => l.kind === 'ride'), leave = rides[0].depart - walk - EARLY;
      return { kind: 'timetable', leave, arrive: top.arrive, legs, changes: rides.length - 1, walk: legs.reduce((a, l) => a + (l.kind === 'walk' ? l.minutes : 0), 0), lines: rides.map((l) => l.line), board: rides[0].from, alight: rides.at(-1).to, assumed: rides.some((l) => l.assumed) };
    });
  }
  /** The real track of a train, or the line of stops of a bus, between boarding and getting off. */
  function path(l) {
    const list = patterns[l.p][2].slice(l.at[0], l.at[1] + 1).map((s) => [stops[s][1], stops[s][2]]), shape = net.shapes[l.route]; if (!shape) return list;
    const nearest = (q) => { let b = 0, d = 9; shape.forEach((x, i) => { const e = Math.hypot(x[0] - q[0], (x[1] - q[1]) * 0.83); if (e < d) { d = e; b = i; } }); return [b, d]; }, [i, di] = nearest(l.a), [j, dj] = nearest(l.b);
    if (di > 0.01 || dj > 0.01) return list; const cut = i <= j ? shape.slice(i, j + 1) : shape.slice(j, i + 1).reverse(); return [l.a, ...cut, l.b];
  }
  const info = { name: net.name, policy: net.farePolicy || null, missing: net.missing || [], feeds: net.feeds.map(({ name, agency, start, end }) => ({ name, agency, start, end })) };
  return { search, path, info, covers: (p) => nearOf(p).length > 0, net, useDate: (f, d) => useDate(f, iso(d)) };
}

/** What a set of rides costs under a flat-fare policy with free changes and a daily cap, or null when unknown. */
export function fareFor(rideStarts, policy) {
  if (!policy) return null; let paid = 0, until = -1;
  for (const t of [...rideStarts].sort((a, b) => a - b)) if (t > until) { paid += policy.ride; until = t + policy.transferMinutes; }
  return policy.dayCap ? Math.min(paid, policy.dayCap) : paid;
}
