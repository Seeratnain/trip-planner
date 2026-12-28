import test from 'node:test'; import assert from 'node:assert/strict'; import { arrange } from '../balance.js';
const place = (id, lat, lng, more = {}) => ({ id, name: id, lat, lng, duration: 60, open: null, close: null, closedDays: [], priority: 'want', fixedTime: null, day: null, parking: 'normal', ...more });
test('one dinner place does not pull the whole day into the evening', () => {
  const trip = { places: [place('dinner', 34.034, -118.229, { open: 1020, close: 1380 }), place('a', 34.048, -118.25), place('b', 34.05, -118.248), place('c', 34.046, -118.235)], lots: [], legModes: {}, hold: {}, days: 1, hasCar: false, dayStart: 540, dayEnd: 1320, style: 'fastest', pace: 'steady', startDate: '2027-01-07', hotel: { id: 'home', name: 'h', lat: 34.0537, lng: -118.2428 } };
  const d = arrange(trip, null).days[0]; assert.equal(d.stops.length, 4); assert.ok(d.stops[0].begin < 660, `starts ${d.stops[0].begin}`); assert.equal(d.stops.at(-1).place.id, 'dinner');
});
test('a dinner place and one other stop still start in the morning', () => {
  const trip = { places: [place('dinner', 34.034, -118.229, { open: 1020, close: 1380 }), place('beach', 34.038, -118.8745)], lots: [], legModes: {}, hold: {}, days: 1, hasCar: true, dayStart: 540, dayEnd: 1320, style: 'fastest', pace: 'steady', startDate: '2027-01-07', hotel: { id: 'home', name: 'h', lat: 34.0537, lng: -118.2428 } };
  const d = arrange(trip, null).days[0]; assert.deepEqual(d.stops.map((s) => s.place.id), ['beach', 'dinner']); assert.ok(d.stops[0].begin < 720);
});
