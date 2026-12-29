import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { decide, citiesIn, cityNear, knownFrom, votes, elsewhere } from '../whichcity.js';
const list = (id) => [id, JSON.parse(readFileSync(new URL(`../../places/data/${id}.json`, import.meta.url))).places], known = knownFrom(['new-york', 'los-angeles', 'jaipur'].map(list));
const cap = (text, ...names) => ({ kind: 'caption', text, names: names.map((name) => ({ name })) }), shot = (...names) => ({ kind: 'screenshot', text: names.join('\n'), names: names.map((name) => ({ name })) }), pin = (lat, lng) => ({ kind: 'map', text: 'x', point: { lat, lng, name: 'x' } });
const is = (d) => [d.kind, d.id];
test('a caption that names its city is enough', () => { assert.deepEqual(is(decide([cap('best chaat #jaipurfood', 'Rawat')], known)), ['one', 'jaipur']); assert.equal(decide([cap('sunset, Bombay')], known).id, 'mumbai'); });
test('a map pin is enough, and a far pin is not forced into a listed city', () => { assert.equal(decide([pin(26.92, 75.82)], known).id, 'jaipur'); assert.equal(decide([pin(48.86, 2.35)], known).kind, 'none'); assert.equal(cityNear({ lat: 15.0, lng: 74.02 }), 'goa'); });
test('one known name is a question, two are an answer', () => { assert.deepEqual(is(decide([shot('Hawa Mahal')], known)), ['maybe', 'jaipur']); assert.deepEqual(is(decide([shot('Hawa Mahal'), shot('Amber Fort')], known)), ['one', 'jaipur']); });
test('a name held in two cities says nothing', () => { assert.equal(known.get('central park'), null); assert.equal(decide([shot('Central Park')], known).kind, 'none'); });
test('two cities are never merged', () => { const d = decide([cap('#delhi eats', 'Karim'), cap('jaipur doorways', 'Patrika Gate'), cap('Jaipur again', 'Hawa Mahal')], known); assert.equal(d.kind, 'many'); assert.deepEqual(d.groups.map(([id, l]) => [id, l.length]), [['jaipur', 2], ['delhi', 1]]); });
test('a pin far away beside a known city asks first', () => assert.equal(decide([cap('jaipur', 'x'), pin(48.86, 2.35)], known).kind, 'maybe'));
test('mostly unknown asks first', () => assert.equal(decide([cap('goa sunset', 'Thalassa'), shot('Cafe One'), shot('Cafe Two')], known).kind, 'maybe'));
test('nothing said, nothing claimed', () => { assert.equal(decide([shot('Blue Bottle')], known).kind, 'none'); assert.equal(decide([], known).kind, 'none'); });
test('city names match whole words only', () => { assert.deepEqual(citiesIn('goat cheese in a madrasa'), []); assert.deepEqual(citiesIn('#nyc'), ['new-york']); assert.deepEqual(citiesIn('#goals'), []); assert.deepEqual(citiesIn('#newyorkfood'), ['new-york']); assert.equal(votes(cap('Delhi or Mumbai?')).sure, false); });

test('a famous city outside the list is offered as a question, and only when it is the only one', () => {
  assert.equal(elsewhere([{ text: 'Paris food list' }, { text: 'Septime' }]), 'Paris'); assert.equal(elsewhere([{ text: 'London and Paris' }]), null); assert.equal(elsewhere([{ text: 'Blue Door Cafe' }]), null);
});
