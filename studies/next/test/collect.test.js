import test from 'node:test'; import assert from 'node:assert/strict';
import { extractByRules, readers } from '../collect/extract.js';
import { alike, judge, sameAs } from '../collect/match.js';
import { readHours, hoursFor } from '../discover/hours.js';
const names = (text, kind = 'caption') => extractByRules({ text, kind }).names.map((n) => n.name);
test('a pinned caption gives the place and the city', () => {
  const got = extractByRules({ text: 'POV: your new favourite brunch 🥐\n📍 Bottega Louie, Los Angeles\n#losangeles #brunchtime' }); assert.equal(got.names[0].name, 'Bottega Louie'); assert.ok(got.cities.includes('Los Angeles'));
});
test('a numbered caption gives every stop and drops the notes', () => assert.deepEqual(names('5 hidden gems in LA you need to see ✨\n1. The Last Bookstore - free entry!\n2. Grand Central Market (get the egg sandwich)\n3) Echo Park Lake 🦢\n4. Angels Flight\nSave this for your next trip').sort(), ['Angels Flight', 'Echo Park Lake', 'Grand Central Market', 'The Last Bookstore']));
test('names inside a sentence', () => { const n = names('Spent the morning at Griffith Observatory and then lunch at Philippe The Original before heading home'); assert.ok(n.includes('Griffith Observatory')); assert.ok(n.some((x) => x.startsWith('Philippe'))); });
test('screen furniture is never a place', () => assert.deepEqual(extractByRules({ kind: 'screenshot', lines: ['9:41', 'Reels', 'Follow', 'Liked by sam and 2,304 others', 'View all 48 comments', '3 days ago', 'Original audio', 'Add a comment...', 'Share', 'Send'].map((text) => ({ text, confidence: 90, height: 20 })) }).names, []));
test('big text on a screenshot outranks small text', () => { const l = [['THE GETTY CENTER', 60], ['Follow', 20], ['Coffee Corner', 20], ['some words here', 20]].map(([text, height]) => ({ text, height, confidence: 90 })); assert.equal(extractByRules({ kind: 'screenshot', lines: l }).names[0].name, 'The Getty Center'); });
test('a list keeps names as written', () => assert.deepEqual(names('getty villa\n- the broad\n2. LACMA', 'list'), ['getty villa', 'the broad', 'LACMA']));
test('a better reader can be plugged in, and the rules catch it when it fails', async () => {
  readers.use({ id: 'x', async extract() { return { names: [{ name: 'A', score: 1, words: '' }], cities: [] }; } }); assert.equal((await readers.extract({ text: '' })).by, 'x');
  readers.use({ id: 'y', async extract() { throw new Error('down'); } }); const got = await readers.extract({ text: '📍 The Broad' }); assert.equal(got.by, 'rules'); assert.equal(got.names[0].name, 'The Broad'); readers.reset();
});
const at = (name, lat, lng, more = {}) => ({ name, lat, lng, category: 'tourism', importance: 0.3, ...more });
test('matching: sure, ask or none', () => {
  assert.equal(judge('The Broad', [at('The Broad', 34.054, -118.25)]).verdict, 'sure');
  const two = judge('Blue Bottle Coffee', [at('Blue Bottle Coffee', 34.05, -118.25), at('Blue Bottle Coffee', 34.09, -118.36), at('Blue Bottle', 34.0, -118.4)]); assert.equal(two.verdict, 'ask'); assert.ok(two.choices.length >= 2 && two.choices.length <= 3);
  assert.equal(judge('The Broad', [at('Taco Stand', 34.054, -118.25)]).verdict, 'none'); assert.equal(judge('Grlffith Observatory', [at('Griffith Observatory', 34.11, -118.3)]).verdict, 'sure');
});
test('duplicates by name and distance, not by either alone', () => {
  const saved = [at('The Broad', 34.05446, -118.25059)]; assert.ok(sameAs(at('Broad Museum', 34.0545, -118.2506), saved)); assert.equal(sameAs(at('Colburn School', 34.0545, -118.2496), saved), null); assert.equal(sameAs(at('The Broad', 34.02, -118.49), saved), null); assert.ok(alike('Café Zinc', 'Cafe Zinc') === 1);
});
test('opening hours: read what is clear, admit what is not', () => {
  assert.deepEqual(hoursFor('Mo off; Tu-We,Fr 11:00-17:00; Th 11:00-20:00; Sa-Su 11:00-18:00', 5), { known: true, open: 660, close: 1020, spans: null, closed: false, closedDays: [1] });
  assert.equal(readHours('Fr-Sa 11:30-01:40')[5].close, 1540); assert.equal(readHours('sunrise-sunset'), null); assert.equal(hoursFor('by appointment', 2).known, false); assert.equal(hoursFor('Tu-Su 08:00-15:30,18:00-22:00', 3).spans.length, 2);
});
