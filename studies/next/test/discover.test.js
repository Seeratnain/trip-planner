import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { arrange, tryOrders } from '../balance.js'; import { gapsOf, ideasFor } from '../discover/ideas.js';
import la from '../../../app/data/la.js'; import example from '../../../app/data/example.js';
const trip = { hold: {}, style: 'fastest', pace: 'steady', ...example('2027-01-07') }, plan = arrange(trip, la), gap = gapsOf(plan, trip).find((g) => g.day === 1 && g.before?.id === 'ex11');
const spot = (id, name, lat, lng, type, hours, more = {}) => ({ id, name, lat, lng, type, hours, checked: new Date().toISOString().slice(0, 10), ...more });
const found = [spot('a', 'Museum of Contemporary Art', 34.0533, -118.2505, 'museum', 'Mo off; Tu-We,Fr 11:00-17:00', { known: true }), spot('b', 'Angels Flight', 34.0514, -118.2502, 'sight', '06:45-22:00', { known: true }), spot('c', 'Spring Street Park', 34.0475, -118.2478, 'park', ''), spot('d', 'Closed Fridays', 34.051, -118.249, 'gallery', 'Mo-Th 10:00-18:00'), spot('e', 'Lunch Only', 34.051, -118.2491, 'food', 'Mo-Su 08:00-14:30'), spot('f', 'The Broad Museum', 34.0545, -118.2507, 'museum', 'Mo-Su 10:00-20:00'), spot('g', 'Far Away', 33.77, -118.19, 'view', 'Mo-Su 00:00-24:00')];
test('Friday has one long gap before the concert', () => { assert.ok(gap); assert.ok(gap.to - gap.from > 240); assert.equal(Math.round(gap.to + 8), 1170); });
test('every idea fits, keeps the concert, and was never saved, closed or far', () => {
  const got = ideasFor({ trip, plan, gap, found }, la); assert.ok(got.length >= 2 && got.length <= 3); for (const i of got) { assert.ok(!['d', 'e', 'f', 'g'].includes(i.place.id), i.place.name); assert.ok(i.end <= gap.to); if (i.close) assert.ok(i.end <= i.close); assert.equal(i.day.stops.find((s) => s.place.id === 'ex11').begin, 1170); }
  assert.ok(got[0].hours); assert.equal(new Set(got.map((i) => i.kind)).size, got.length);
});
test('a saved place with nowhere to go comes first, and refusals are kept', () => {
  const p = { ...trip.places[4], id: 'mine', name: 'My Saved Cafe', lat: 34.049, lng: -118.249, type: 'cafe' }; const got = ideasFor({ trip: { ...trip, places: [...trip.places, p] }, plan, gap, found, waiting: [p] }, la); assert.equal(got[0].place.id, 'mine'); assert.equal(got[0].why, 'You saved it');
  assert.ok(!ideasFor({ trip, plan, gap, found, refused: ['a'] }, la).some((i) => i.place.id === 'a'));
});
test('asking for a meal gives only places to eat, at a mealtime', () => { const got = ideasFor({ trip, plan, gap, only: ['food'], found: [spot('r', 'Bottega Louie', 34.0471, -118.2566, 'food', 'Mo-Su 08:00-23:00'), ...found] }, la); assert.equal(got.length, 1); assert.ok(got[0].begin >= 1050); });
test('leaving an hour later and going without the car change only that day', () => {
  const hold = Object.fromEntries(plan.days.map((d) => [d.day, d.stops.map((s) => s.place.id)])), later = arrange({ ...trip, hold, starts: { 2: 700 } }, la); assert.ok(later.days[2].stops[0].depart >= 699); assert.deepEqual(later.days[0].stops.map((s) => s.begin), plan.days[0].stops.map((s) => s.begin));
  const ride = tryOrders({ ...trip, hold, noCar: { 1: true } }, { 1: hold[1] }, null, la); assert.ok(ride.ok); assert.ok(ride.days[1].stops.every((s) => ['walk', 'transit'].includes(s.option.mode))); assert.ok(['walk', 'transit'].includes(ride.days[1].home.option.mode));
});
test('a dinner added to the day stays at the time it was offered', async () => {
  const { mealtimes } = await import('../balance.js'); const [x] = ideasFor({ trip, plan, gap, only: ['food'], found: [spot('r', 'Bottega Louie', 34.0471, -118.2566, 'food', 'Mo-Su 08:00-23:00')] }, la), ids = plan.days[1].stops.map((s) => s.place.id);
  const hold = Object.fromEntries(plan.days.map((d) => [d.day, d.stops.map((s) => s.place.id)])); hold[1] = [...ids.slice(0, gap.index), 'r', ...ids.slice(gap.index)];
  const after = arrange(mealtimes({ ...trip, hold, byHand: { 1: true }, places: [...trip.places, { ...x.place, duration: x.stay, after: x.after }] }), la), at = after.days[1].stops.find((s) => s.place.id === 'r');
  assert.ok(x.begin >= 1050); assert.equal(at.begin, x.begin); assert.equal(after.days[1].stops.find((s) => s.place.id === 'ex11').begin, 1170);
});

test('a restaurant known to have shut, or unchecked for too long, is never suggested', () => {
  const ask = (more, name = 'Bottega Louie') => ideasFor({ trip, plan, gap, only: ['food'], found: [spot('r', name, 34.046, -118.249, 'food', 'Mo-Su 08:00-23:00', more)] }, la).length;
  assert.equal(ask({}), 1); assert.equal(ask({}, 'Nickel Diner'), 0); assert.equal(ask({ checked: '' }), 0); assert.equal(ask({ checked: '2021-05-01' }), 0);
});
test('whatever is previewed can be added, with timetables and without a car', { skip: (await import('node:fs')).existsSync(new URL('../transit/la.json', import.meta.url)) ? false : 'la.json has not been built' }, async () => {
  const fs = await import('node:fs'), { createRouter } = await import('../transit/router.js'), { mealtimes } = await import('../balance.js'), router = createRouter(JSON.parse(fs.readFileSync(new URL('../transit/la.json', import.meta.url))));
  const eat = [spot('r1', 'One', 34.0471, -118.2566, 'food', 'Mo-Su 08:00-23:00'), spot('r2', 'Two', 34.0407, -118.2468, 'food', 'Mo-Su 17:00-23:00'), spot('r3', 'Three', 34.0983, -118.3267, 'food', 'Mo-Su 11:00-23:00'), spot('r4', 'Four', 34.0195, -118.4912, 'food', 'Mo-Su 11:00-23:00'), ...found]; let tried = 0;
  for (const hasCar of [true, false]) { const t = { ...trip, hasCar }, now = arrange(t, la, router), hold = Object.fromEntries(now.days.map((d) => [d.day, d.stops.map((s) => s.place.id)]));
    for (const g of gapsOf(now, t)) for (const only of [null, ['food']]) for (const x of ideasFor({ trip: t, plan: now, gap: g, found: eat, only }, la, router)) { tried++;
      const ids = [...hold[g.day].slice(0, g.index), x.place.id, ...hold[g.day].slice(g.index)], after = arrange(mealtimes({ ...t, hold: { ...hold, [g.day]: ids }, byHand: { [g.day]: true }, places: [...t.places, { ...x.place, duration: x.stay, ...(x.after != null ? { after: x.after } : {}) }] }), la, router);
      assert.ok(!after.failedHolds, `${x.place.name} was offered, then refused`); assert.equal(after.days[g.day].stops.find((s) => s.place.id === x.place.id).begin, x.begin); } }
  assert.ok(tried >= 4, `only ${tried} tried`);
});
