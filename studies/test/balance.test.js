import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, suggest, tryOrders, loadOf, isFixed, pruneModes } from '../one/balance.js';
import { planTrip } from '../../app/js/planner.js';
import la from '../../app/data/la.js';
import example from '../../app/data/example.js';

const base = (more = {}) => ({ hold: {}, style: 'fastest', pace: 'steady', ...example('2027-01-07'), ...more });
const kept = new Map();
const arranged = (pace = 'steady') => { if (!kept.has(pace)) kept.set(pace, arrange(base({ pace }), la)); return kept.get(pace); };
const ids = (d) => d.stops.map((s) => s.place.id);
const spread = (plan) => { const e = plan.days.map((d) => loadOf(d).effort); return Math.max(...e) - Math.min(...e); };
const total = (plan) => plan.days.reduce((n, d) => n + d.travelMinutes, 0);

test('the LA example: Friday is used, days are even, travel does not grow', () => {
  const trip = base(), before = planTrip(trip, la), after = arranged();
  assert.equal(before.days[1].stops.length, 1);
  assert.ok(after.days[1].stops.length >= 3);
  assert.ok(spread(after) < spread(before) / 2, `${spread(before)} to ${spread(after)}`);
  assert.ok(total(after) <= total(before));
});
test('the concert keeps its day and time at every pace', () => {
  for (const pace of ['easy', 'steady', 'full']) { const s = arranged(pace).days[1].stops.find((x) => x.place.id === 'ex11'); assert.equal(s.begin, 1170); }
});
test('suggestions never move bookings, pinned days or hand-placed stops, and deliver what they say', () => {
  const trip = base({ placed: { ex3: true } }), plan = planTrip(trip, la), tips = suggest(trip, plan, la);
  assert.ok(tips.length);
  for (const tip of tips) {
    for (const id of tip.ids) assert.ok(!isFixed(trip, trip.places.find((p) => p.id === id)));
    const got = tryOrders(trip, tip.orders, tip.ids[0], la);
    assert.ok(got.ok);
    assert.equal(Math.round(got.days[tip.from].travelMinutes + got.days[tip.to].travelMinutes - plan.days[tip.from].travelMinutes - plan.days[tip.to].travelMinutes), tip.travelChange);
    assert.ok(Math.abs(tip.after.from.effort - tip.after.to.effort) < tip.before.from.effort - tip.before.to.effort);
  }
});
test('a dismissed suggestion does not come back, and a balanced trip gets none', () => {
  const trip = base(), plan = planTrip(trip, la), [tip] = suggest(trip, plan, la);
  assert.ok(!suggest({ ...trip, dismissed: [tip.key] }, plan, la).some((x) => x.key === tip.key));
  assert.equal(suggest(trip, arranged(), la).length, 0);
});
test('a held day is left exactly as it was', () => {
  const plan = planTrip(base(), la), trip = base({ hold: { 2: ids(plan.days[2]) } });
  assert.deepEqual(ids(arrange(trip, la).days[2]), ids(plan.days[2]));
});
test('refused moves say why', () => {
  const at = arranged().days.map(ids), t = base();
  assert.equal(tryOrders(t, { 0: [...at[0], 'ex11'] }, 'ex11', la).reason, 'pinned');
  const late = tryOrders(t, { 1: ['ex11', 'ex3'] }, 'ex3', la);
  assert.equal(late.ok, false); assert.equal(late.reason, 'closes'); assert.equal(late.name, 'The Broad'); assert.deepEqual(late.better, ['ex3', 'ex11']);
  const thursday = base({ places: base().places.map((p) => (p.id === 'ex7' ? { ...p, closedDays: [4] } : p)) });
  assert.equal(tryOrders(thursday, { 0: ['ex7'] }, 'ex7', la).reason, 'closed-day');
});
test('chosen transport is dropped only when its stops are no longer neighbours', () => {
  assert.deepEqual(pruneModes({ 'home>a': 'transit', 'a>b': 'walk', 'x>y': 'drive' }, { 0: ['a', 'c', 'b'] }), { 'home>a': 'transit', 'x>y': 'drive' });
});
