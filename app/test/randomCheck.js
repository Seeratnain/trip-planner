import test from 'node:test'; import assert from 'node:assert/strict';
import { planTrip } from '../js/planner.js'; import { randomTrip, audit } from './helpers.js';
export function check(label, pack, from, to, needRail) {
  test(`random trips ${from}-${to} obey every rule (${label})`, () => {
    const modes = {}; let slow = 0, offered = 0;
    for (let s = from; s <= to; s++) {
      const trip = randomTrip(s, 9, 3); const t0 = performance.now(); const plan = planTrip(trip, pack); slow = Math.max(slow, performance.now() - t0);
      const placed = plan.days.flatMap((d) => d.stops.map((x) => x.place.id));
      assert.equal(new Set(placed).size, placed.length); assert.equal(placed.length + plan.unplaced.length, 9);
      for (const d of plan.days) { assert.deepEqual(audit(trip, d), [], `seed ${s}`); for (const l of [...d.stops, d.home]) if (l) { if (l.all.some((o) => o.mode === 'parkride')) offered++; const k = l.option.mode + (l.option.steps.some((x) => x.transit?.kind === 'rail') ? '+rail' : ''); modes[k] = (modes[k] || 0) + 1; } }
    }
    console.log(label, from, to, modes, 'slowest', Math.round(slow) + 'ms');
    if (needRail) { assert.ok(modes['transit+rail'] > 0); assert.ok(offered > 0); }
  });
}
