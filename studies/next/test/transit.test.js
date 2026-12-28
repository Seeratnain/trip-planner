import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createRouter, fareFor, SPARE } from '../transit/router.js'; import { arrange } from '../balance.js'; import la from '../../../app/data/la.js'; import example from '../../../app/data/example.js';
// A tiny made-up network with one answer that can be checked by hand.
const S = (n, lat) => [n, lat, 0, ''], every = (from, to, step) => { const o = [from]; for (let t = from + step; t <= to; t += step) o.push(step); return o; };
const toy = { feeds: [{ name: 'x', start: '20270101', end: '20270131' }], stops: [S('A', 0), S('B', 0.05), S('C', 0.1), S('B2', 0.0512)], routes: [['1', 'Red', 1, 'FF0000'], ['9', '', 3, '']], services: [{ feed: 0, mask: '1111100', start: '20270101', end: '20270131', add: [], cut: ['20270118'] }],
  patterns: [[0, 'B', [0, 1], [[[0, 10]]], [[0, 0, ...every(480, 1200, 30)]], [], []], [1, 'C', [3, 2], [[[0, 15]]], [[0, 0, ...every(485, 1200, 30)]], [], []]] };
const p = (name, lat) => ({ name, lat, lng: 0 });
test('catches the right vehicle, waits, changes and arrives', () => {
  const [j] = createRouter(toy).search(p('a', 0), [p('c', 0.1)], '2027-01-12', 545), rides = j.legs.filter((l) => l.kind === 'ride');
  assert.deepEqual(rides.map((r) => [r.line, r.depart, r.arrive]), [['1', 570, 580], ['9', 605, 620]]); assert.equal(j.changes, 1); assert.equal(j.leave, 570 - SPARE.first); assert.ok(!j.assumed);
});
test('nothing runs on a holiday or a weekend', () => { const r = createRouter(toy); assert.equal(r.search(p('a', 0), [p('c', 0.1)], '2027-01-18', 545)[0], null); assert.equal(r.search(p('a', 0), [p('c', 0.1)], '2027-01-16', 545)[0], null); });
test('past the end of a timetable the usual weekday is used, and says so', () => assert.equal(createRouter(toy).search(p('a', 0), [p('c', 0.1)], '2027-02-09', 545)[0].assumed, true));
test('fares: free changes inside two hours, and a daily cap', () => { const f = { ride: 1.75, transferMinutes: 120, dayCap: 5 }; assert.equal(fareFor([600, 660], f), 1.75); assert.equal(fareFor([600, 800], f), 3.5); assert.equal(fareFor([500, 700, 900, 1100], f), 5); assert.equal(fareFor([600], null), null); });
// The Los Angeles timetable is built from Metro's files (see transit/README.md). Without it, only the made-up network is tested.
const file = new URL('../transit/la.json', import.meta.url), skip = fs.existsSync(file) ? false : 'la.json has not been built', router = skip ? null : createRouter(JSON.parse(fs.readFileSync(file))), trip = (more) => ({ hold: {}, style: 'fastest', pace: 'steady', ...example('2027-01-07'), ...more });
const connects = (plan) => { for (const d of plan.days) for (const [i, s] of [...d.stops, d.home].entries()) for (const x of s.option.steps) if (x.transit?.kind === 'timetable') { const t = x.transit; let at = i ? d.stops[i - 1].end : 0; assert.ok(t.leave >= at - 1); at = t.leave; for (const l of t.legs) { if (l.kind === 'walk') at += l.minutes; else { assert.ok(l.depart >= at, `${l.line} leaves ${l.depart}, ready ${at}`); at = l.arrive; } } assert.ok(at <= s.arrive + 1); } };
test('LA with no car: every place fits, every connection can be made, the concert holds', { skip }, () => { const plan = arrange(trip({ hasCar: false }), la, router); connects(plan); assert.equal(plan.unplaced.length, 0); assert.ok(plan.days.every((d) => d.stops.every((s) => ['walk', 'transit'].includes(s.option.mode)))); assert.equal(plan.days[1].stops.find((s) => s.place.id === 'ex11').begin, 1170); });
test('LA with a car: the car is always back at the hotel', { skip }, () => { const plan = arrange(trip({}), la, router); connects(plan); assert.equal(plan.unplaced.length, 0); for (const d of plan.days) assert.equal(d.home.option.car.id, 'home'); });

test('every change leaves time to spare, and the first stop is reached early', () => {
  assert.ok(SPARE.change >= 5 && SPARE.first >= 3);
  // Arriving at 580 with a 3 minute walk: a bus at 585 is a sprint, so the 588 or later one is taken.
  const tightNet = { ...toy, patterns: [toy.patterns[0], [1, 'C', [3, 2], [[[0, 15]]], [[0, 0, 585, 15, 30]], [], []]] };
  const [j] = createRouter(tightNet).search(p('a', 0), [p('c', 0.1)], '2027-01-12', 545), rides = j.legs.filter((l) => l.kind === 'ride'); assert.equal(rides[1].depart, 600);
  if (!skip) for (const plan of [arrange(trip({ hasCar: false }), la, router), arrange(trip({}), la, router)]) for (const d of plan.days) for (const s of [...d.stops, d.home]) for (const x of s.option.steps) if (x.transit?.kind === 'timetable') {
    let at = null, walk = 0; for (const l of x.transit.legs) { if (l.kind === 'walk') { walk = l.minutes; continue; } if (at != null) assert.ok(l.depart - at - walk >= SPARE.change, `${l.line} leaves ${l.depart - at - walk} min after reaching it`); else assert.ok(l.depart - x.transit.leave - walk >= SPARE.first); at = l.arrive; walk = 0; }
  }
});
