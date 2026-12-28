import test from 'node:test'; import assert from 'node:assert/strict';
import { solveDay, weekdayOf } from '../js/planner.js'; import { createTravel } from '../js/travel.js'; import { la, randomTrip } from './helpers.js';
function exhaustive(trip, places, travel) {
  const wd = weekdayOf(trip.startDate, 0), home = { ...trip.hotel, id: 'home' }; let best = Infinity;
  (function go(at, car, t, cost, left) {
    if (cost >= best) return;
    if (!left.length) { for (const o of travel.options(at, home, car, t, wd)) if ((!o.car || o.car.id === 'home') && t + o.minutes <= trip.dayEnd) best = Math.min(best, cost + o.minutes + o.hassle); return; }
    for (const p of left) for (const o of travel.options(at, p, car, t, wd)) {
      const a = t + o.minutes, b = p.fixedTime ?? Math.max(a, p.open ?? 0), e = b + p.duration;
      if (a > b || (p.close != null && e > p.close) || e > trip.dayEnd) continue;
      go(p, o.car, e, cost + o.minutes + o.hassle + (at === home ? 0 : (b - a) * 0.4), left.filter((x) => x !== p));
    }
  })(home, trip.hasCar ? home : null, trip.dayStart, 0, places);
  return best;
}
test('day solver is close to an exhaustive search', () => {
  let worst = 0, feasible = 0, missed = 0, exact = 0;
  for (let s = 100; s < 160; s++) {
    const trip = randomTrip(s, 4, 1); trip.places.forEach((p) => { p.closedDays = []; });
    const travel = createTravel({ pack: la, style: trip.style });
    const truth = exhaustive(trip, trip.places, travel); const got = solveDay(trip, 0, trip.places, travel);
    if (truth === Infinity) { assert.equal(got, null); continue; }
    feasible++; if (!got) { missed++; continue; }
    const visits = trip.places.reduce((x, p) => x + p.duration, 0);
    // Rebuild the raw cost from the plan, before the long-day charge and the later departure.
    const raw = got.rawCost; const gap = raw - truth; assert.ok(gap > -1e-6); worst = Math.max(worst, gap); if (gap < 1e-6) exact++;
  }
  console.log({ feasible, exact, missed, worstGapMinutes: +worst.toFixed(2) });
  assert.equal(missed, 0); assert.ok(worst < 5);
});
