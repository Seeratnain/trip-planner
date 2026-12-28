// The train time offered for the first journey is the one you get after choosing it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { settleStart } from '../transit/travel.js';
const ride = (leave, arrive, t) => ({ mode: 'transit', car: null, minutes: arrive - t, steps: [{ kind: 'transit', transit: { kind: 'timetable', leave, arrive } }] }), drive = { mode: 'drive', car: null, minutes: 43, steps: [{ kind: 'drive' }] };
const trains = [[605, 641], [617, 658], [627, 668]], travel = { options: (f, to, c, t) => { const r = trains.find(([l]) => l >= t); return [drive, ...(r ? [ride(r[0], r[1], t)] : [])]; } };
const day = (option) => ({ day: 0, weekday: 6, travelMinutes: 43, rawCost: 43, stops: [{ from: { id: 'home' }, place: { id: 'a' }, carBefore: null, option, all: travel.options(0, 0, 0, 620), begin: 660, depart: 617, wait: 0 }] });
test('a train offered instead of driving gets there on time, and matches what choosing it gives', () => {
  const offered = settleStart(day(drive), () => travel).stops[0].all.find((o) => o.mode === 'transit'); assert.ok(offered.startAt + offered.minutes <= 660);
  const chosen = settleStart(day(travel.options(0, 0, 0, 620)[1]), () => travel).stops[0]; assert.equal(chosen.option.minutes, offered.minutes); assert.equal(chosen.depart, offered.startAt); assert.equal(chosen.option.steps[0].transit.leave, 617);
});
