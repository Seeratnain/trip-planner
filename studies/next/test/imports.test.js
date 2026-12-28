import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.document ??= { createElement: () => ({}) };
const hits = { 'the broad': [{ name: 'The Broad', display_name: 'The Broad, 221, South Grand Avenue, Los Angeles', lat: '34.0544', lon: '-118.2505', category: 'tourism', type: 'museum', importance: 0.4, address: {} }] };
globalThis.fetch = async (u) => { const q = new URL(u).searchParams.get('q')?.toLowerCase() || ''; const list = Object.entries(hits).find(([k]) => q.startsWith(k))?.[1] || []; return { ok: true, status: 200, json: async () => list }; };
const { imports, items } = await import('../collect/imports.js');
const until = async (f) => { for (let i = 0; i < 500 && !f(); i++) await new Promise((r) => setTimeout(r, 50)); assert.ok(f(), 'the queue did not finish'); };
test('a full Google Maps link is placed from the link itself, and the queue finishes', { timeout: 15000 }, async () => {
  let got = null; imports.connect({ near: () => ({ name: 'Los Angeles', lat: 34.05, lng: -118.24 }), saved: () => [], onFound: (x) => { got = x; } });
  imports.addText('https://www.google.com/maps/place/Hammer+Museum/@34.0592,-118.4437,17z/data=!3d34.0592!4d-118.4437'); await until(() => !imports.busy && got);
  assert.equal(items[0].status, 'found'); assert.equal(got.add[0].name, 'Hammer Museum'); assert.ok(Math.abs(got.add[0].lat - 34.0592) < 1e-6);
});
test('one batch keeps one copy of a place and both of its sources', { timeout: 15000 }, async () => {
  imports.clear(); let got = null; imports.connect({ onFound: (x) => { got = x; } });
  imports.addText('https://www.google.com/maps/place/The+Broad/@34.0544,-118.2505,17z/data=!3d34.0544!4d-118.2505\nThe Broad'); await until(() => !imports.busy && got);
  assert.equal(got.add.length, 1); assert.equal(got.add[0].sources.length, 2);
});
test('a title above a list gives the city and is not a place', { timeout: 15000 }, async () => {
  imports.clear(); imports.connect({ near: () => null }); imports.addText('Chicago weekend\n- Navy Pier\n2. Green Mill'); await until(() => !imports.busy);
  assert.deepEqual(imports.cityHints, ['Chicago']); assert.deepEqual(items.map((i) => i.text), ['Navy Pier', 'Green Mill']);
});
test('names, a caption and a link pasted together all come through', { timeout: 30000 }, async () => {
  imports.clear(); for (const n of ['bestia', 'el matador', 'runyon canyon', 'bradbury', 'republique', 'petersen']) { const i = Object.keys(hits).length; hits[n] = [{ name: { bestia: 'Bestia', 'el matador': 'El Matador Beach', 'runyon canyon': 'Runyon Canyon', bradbury: 'Bradbury Building', republique: 'Republique', petersen: 'Petersen Automotive Museum' }[n], display_name: 'x', lat: String(34 + i * 0.02), lon: '-118.3', category: 'tourism', type: 'attraction', importance: 0.3 }]; }
  let got = null; imports.connect({ near: () => ({ name: 'Los Angeles', lat: 34.05, lng: -118.24 }), saved: () => [], onFound: (x) => { got = x; } });
  imports.addText('Los Angeles trip\nBestia\nEl Matador Beach\nRunyon Canyon\nBradbury Building\nRepublique\nBest afternoon ever ✨\n📍 Petersen Automotive Museum, Los Angeles\n#losangeles\nhttps://www.google.com/maps/place/Griffith+Observatory/@34.1184,-118.3004,17z/data=!3d34.1184!4d-118.3004'); await until(() => !imports.busy && got);
  assert.deepEqual(got.add.map((x) => x.name).sort(), ['Bestia', 'Bradbury Building', 'El Matador Beach', 'Griffith Observatory', 'Petersen Automotive Museum', 'Republique', 'Runyon Canyon']); assert.ok(items.filter((i) => i.status === 'found').every((i) => i.places.length === 1));
});
test('a name that is not found is shown, not dropped', { timeout: 15000 }, async () => {
  imports.clear(); imports.addText('Weekend plans ✨\n📍 The Broad, Los Angeles\n📍 Zzyzx Supper Club, Los Angeles'); await until(() => !imports.busy);
  assert.ok(items.some((i) => i.status === 'found')); assert.ok(items.some((i) => i.status === 'none' && i.names[0].name === 'Zzyzx Supper Club'));
});
