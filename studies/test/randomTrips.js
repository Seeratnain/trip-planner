import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, loadOf } from '../one/balance.js';
import { planTrip } from '../../app/js/planner.js';
const ids = (d) => d.stops.map((s) => s.place.id);
const spread = (plan) => { const e = plan.days.map((d) => loadOf(d).effort); return Math.max(...e) - Math.min(...e); };
const checkDay = (d, trip) => { let t = 0; for (const s of d.stops) { const p = s.place; assert.ok(s.arrive <= s.begin + 0.01 && s.depart >= t - 0.01); if (p.open != null) assert.ok(s.begin >= p.open - 0.01); if (p.close != null) assert.ok(s.end <= p.close + 0.01); if (p.fixedTime != null) assert.equal(s.begin, p.fixedTime); if (p.day != null) assert.equal(p.day, d.day); assert.ok(!p.closedDays.includes(d.weekday)); t = s.end; } if (d.home) assert.ok(d.home.arrive <= trip.dayEnd + 0.01); };
export const randomTrips = (first, last) => test(`random trips ${first} to ${last - 1}: nothing lost or doubled, hours and bookings kept, more even than the engine alone`, () => {
  let seed = 7 + first * 7919; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let better = 0, worse = 0;
  for (let k = first; k < last; k++) {
    const days = 2 + Math.floor(r() * 4), n = days * 2 + Math.floor(r() * days * 2);
    const places = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, lat: 41.85 + r() * 0.12, lng: -87.72 + r() * 0.12, priority: ['must', 'want', 'maybe'][i % 3], duration: 45 + Math.floor(r() * 4) * 30, open: r() < 0.4 ? 600 : null, close: r() < 0.4 ? 1080 : null, closedDays: r() < 0.2 ? [Math.floor(r() * 7)] : [], fixedTime: i === 0 ? 1140 : null, day: i === 0 ? days - 1 : null, parking: 'normal' }));
    const trip = { hotel: { name: 'H', lat: 41.89, lng: -87.63 }, startDate: '2027-03-05', days, hasCar: k % 2 === 0, dayStart: 540, dayEnd: 1320, lots: [], legModes: {}, hold: {}, style: 'fastest', pace: ['easy', 'steady', 'full'][k % 3], places };
    const plan = arrange(trip, null, 1500), old = planTrip(trip, null);
    const all = [...plan.days.flatMap(ids), ...plan.unplaced.map((u) => u.place.id)];
    assert.deepEqual([...all].sort(), places.map((p) => p.id).sort());
    assert.ok(plan.unplaced.length <= old.unplaced.length);
    plan.days.forEach((d) => checkDay(d, trip));
    const gap = spread(plan) - spread(old); if (gap < -0.05) better++; if (gap > 0.05) worse++;
  }
  assert.ok(better > worse, `${better} better, ${worse} worse`);
});
