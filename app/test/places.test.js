import test from 'node:test'; import assert from 'node:assert/strict'; import { parseLine, directionsUrl } from '../js/places.js';
test('pasted lines are understood', () => {
  const g = parseLine('https://www.google.com/maps/place/The+Broad/@34.05,-118.25,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d34.0544578!4d-118.250584');
  assert.deepEqual([g.kind, g.name, g.lat, g.lng], ['point', 'The Broad', 34.0544578, -118.250584]);
  assert.equal(parseLine('https://maps.app.goo.gl/abc').kind, 'short'); assert.equal(parseLine('https://www.instagram.com/reel/x').kind, 'link');
  assert.deepEqual(parseLine('Tacos, 34.05, -118.2'), { kind: 'point', name: 'Tacos', lat: 34.05, lng: -118.2 });
  assert.equal(parseLine('- 7th Street Market').name, '7th Street Market'); assert.equal(parseLine('2. Cafe').name, 'Cafe'); assert.equal(parseLine('101 Coffee Shop').name, '101 Coffee Shop'); assert.equal(parseLine('  '), null);
  assert.equal(parseLine('https://www.google.com/maps/place/%E0%A4%A/@34.0,-118.2,3z').kind, 'point');
});
test('directions links follow the documented format', () => {
  const u = new URL(directionsUrl({ lat: 1.5, lng: 2 }, { lat: 3, lng: 4 }, 'transit')); assert.equal(u.searchParams.get('api'), '1'); assert.equal(u.searchParams.get('origin'), '1.5,2'); assert.equal(u.searchParams.get('travelmode'), 'transit');
});
