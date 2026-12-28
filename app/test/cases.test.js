import test from 'node:test'; import assert from 'node:assert/strict';
import { planTrip } from '../js/planner.js'; import { createTravel, walkMinutes } from '../js/travel.js'; import example from '../data/example.js'; import { la, audit } from './helpers.js';
const P = (id, lat, lng, x = {}) => ({ id, name: id, lat, lng, priority: 'want', duration: 60, open: null, close: null, closedDays: [], fixedTime: null, day: null, parking: 'normal', ...x });
const T = (places, x = {}) => ({ hotel: { name: 'H', lat: 34.0238, lng: -118.3942 }, startDate: '2027-03-12', days: 1, hasCar: true, dayStart: 540, dayEnd: 1320, legModes: {}, lots: [], places, ...x });
const fmt = (m) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;
for (const style of ['fastest', 'less']) test(`example trip plans cleanly (${style})`, () => {
  const trip = { ...example('2027-03-12'), style }; const t0 = performance.now(); const plan = planTrip(trip, la); const ms = performance.now() - t0;
  plan.days.forEach((d) => { assert.deepEqual(audit(trip, d), []); console.log(`Day ${d.day + 1}`); for (const l of [...d.stops, d.home]) if (l) console.log('  ', fmt(l.depart), l.option.mode, Math.round(l.option.minutes) + 'm', l.option.lot?.name || '', '->', l.place?.name || 'hotel', l.place ? fmt(l.begin) : fmt(l.arrive), '| car:', l.option.car?.name, '| alts', l.all.map((o) => o.mode + ' ' + Math.round(o.minutes)).join(', ')); });
  console.log('unplaced', plan.unplaced.map((u) => u.place.name), Math.round(ms) + 'ms'); assert.ok(ms < 4000);
});
test('park and ride appears on the way downtown at rush hour, and the car is fetched', () => {
  const trip = T([P('dtla', 34.0545, -118.2506, { fixedTime: 1080, parking: 'hard' })], { hotel: { name: 'Pasadena', lat: 34.148, lng: -118.075 }, legModes: { 'home>dtla': 'parkride' } });
  const d = planTrip(trip, la).days[0]; assert.equal(d.stops[0].option.mode, 'parkride'); assert.equal(d.home.option.mode, 'fetch'); assert.deepEqual(audit(trip, d), []);
});
test('must-visit places win over maybes when time is short', () => {
  const trip = T([P('a', 34.05, -118.25, { priority: 'maybe', duration: 300 }), P('b', 34.0, -118.48, { priority: 'must', duration: 300 }), P('c', 34.1, -118.3, { priority: 'must', duration: 300 })]);
  const plan = planTrip(trip, la); assert.deepEqual(plan.unplaced.map((u) => u.place.id), ['a']);
});
test('a city without a pack still works and uses your own parking spot', () => {
  const trip = T([P('duomo', 45.4642, 9.19, { parking: 'hard' })], { hotel: { name: 'Milan edge', lat: 45.55, lng: 9.05 }, lots: [{ id: 'own1', name: 'My car park', lat: 45.49, lng: 9.13 }], legModes: { 'home>duomo': 'parkride' } });
  const d = planTrip(trip, null).days[0]; assert.equal(d.stops[0].option.car.id, 'own1'); assert.deepEqual(audit(trip, d), []);
});
test('no car means no driving; empty days are fine', () => {
  const trip = T([P('x', 34.05, -118.25)], { hasCar: false, days: 2 }); const plan = planTrip(trip, la);
  assert.equal(plan.days.filter((d) => d.stops.length).length, 1); for (const d of plan.days) for (const l of [...d.stops, d.home]) if (l) assert.ok(['walk', 'transit'].includes(l.option.mode));
});
test('train estimates are near published run times', () => {
  const tr = createTravel({ pack: la }); const s = (n) => ({ lat: la.stations[n][0], lng: la.stations[n][1] });
  // End-to-end rides including a 6 minute wait. Rough timetable figures.
  for (const [a, b, real] of [['Downtown Santa Monica', '7th Street/Metro Center', 47], ['North Hollywood', 'Union Station', 30], ['Downtown Long Beach', '7th Street/Metro Center', 58]]) {
    const m = tr.transit(s(a), s(b)); console.log(a, '->', b, m.kind, Math.round(m.minutes) - 6, 'vs about', real); assert.ok(Math.abs(m.minutes - 6 - real) < real * 0.35);
  }
});
test('park and ride is chosen unprompted at rush hour when less driving is preferred, and not on foot', () => {
  const trip = T([P('hollywood', 34.1017, -118.3387, { parking: 'hard', fixedTime: 1020 })], { hotel: { name: 'Sherman Oaks', lat: 34.15, lng: -118.45 }, style: 'less' });
  const d = planTrip(trip, la).days[0]; assert.equal(d.stops[0].option.mode, 'parkride'); assert.equal(d.stops[0].option.steps[2].transit.kind, 'rail'); assert.equal(d.home.option.mode, 'fetch'); assert.deepEqual(audit(trip, d), []);
});
test('a transport choice is kept, in the same order, and other rules still hold', () => {
  const base = { ...example('2027-03-12'), style: 'fastest' }; const first = planTrip(base, la); let checked = 0, failed = 0;
  for (const d of first.days) for (const l of [...d.stops, d.home]) if (l) for (const o of l.all) {
    const to = l.place?.id || 'home', ids = d.stops.map((s) => s.place.id);
    if (o.mode === l.option.mode) continue;
    const trip = { ...base, hold: { [d.day]: ids }, legModes: { [`${l.from.id}>${to}`]: o.mode } }; const p = planTrip(trip, la);
    p.days.forEach((x) => assert.deepEqual(audit(trip, x), [])); checked++;
    if (p.failedHolds) { assert.deepEqual(p.failedHolds, [d.day]); failed++; continue; }
    const legs = [...p.days[d.day].stops, p.days[d.day].home], hit = legs.find((x) => x.from.id === l.from.id && (x.place?.id || 'home') === to);
    assert.equal(hit.option.mode, o.mode); assert.deepEqual(p.days[d.day].stops.map((s) => s.place.id).filter((x) => ids.includes(x)), ids);
  }
  console.log('transport choices checked', checked, 'impossible', failed); assert.ok(checked > 10);
});
test('an impossible choice is dropped and reported', () => {
  const trip = T([P('far', 34.05, -118.25, { duration: 300 })], { dayStart: 540, dayEnd: 940, hold: { 0: ['far'] }, legModes: { 'home>far': 'transit', 'far>home': 'transit' } });
  const p = planTrip(trip, la); assert.deepEqual(p.failedHolds, [0]); assert.equal(p.unplaced.length + p.days[0].stops.length, 1);
});
test('you leave the hotel in time for opening, not hours early, and stations are on the way', () => {
  for (const mode of ['drive', 'parkride', 'transit']) {
    const trip = T([P('late', 34.0545, -118.2506, { open: 840, parking: 'hard' })], { hold: { 0: ['late'] }, legModes: { 'home>late': mode } });
    const s = planTrip(trip, la).days[0].stops[0]; assert.equal(s.option.mode, mode); assert.equal(s.wait, 0); assert.equal(s.arrive, 840); if (s.option.lot) { console.log('lot', s.option.lot.name); assert.ok(s.option.lot.lng < -118.27); }
  }
});
