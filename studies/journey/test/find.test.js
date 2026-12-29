import test from 'node:test'; import assert from 'node:assert/strict';
import { listed, exact, tidy } from '../find.js';
const ids = (q) => listed(q).map((c) => c.id);
test('listed cities match from the start of a word, so half a word inside another never does', () => { assert.deepEqual(ids('go'), ['goa']); assert.equal(ids('york')[0], 'new-york'); assert.deepEqual(ids('oa'), []); assert.deepEqual(ids('goat'), []); });
test('other names people use lead to the same city', () => { assert.equal(exact('Bombay')?.id, 'mumbai'); assert.equal(exact('NYC')?.id, 'new-york'); assert.ok(!exact('york')); });
test('search results are settlements, once each', () => { const r = tidy([{ name: 'York', lat: '53.96', lon: '-1.08', addresstype: 'city', display_name: 'York, England, United Kingdom', address: { state: 'England', country: 'United Kingdom' } }, { name: 'York', lat: '53.961', lon: '-1.081', addresstype: 'city', display_name: 'York, England, United Kingdom', address: { state: 'England', country: 'United Kingdom' } }]); assert.equal(r.length, 1); assert.match(r[0].id, /^at-/); });
