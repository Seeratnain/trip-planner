import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs';
import { OWN } from '../pics/list.js'; import { small, load } from '../data.js';
const here = new URL('../', import.meta.url);
test('every photograph we copied is found by the address the city data gives it', () => {
  assert.deepEqual(Object.keys(OWN).filter((k) => k.includes('?')), []);
  for (const city of ['new-york', 'los-angeles', 'jaipur']) for (const p of JSON.parse(readFileSync(new URL(`../places/data/${city}.json`, here))).places) {
    const name = p.photo?.src.split('/').pop().replace(/^\d+px-/, '').split('?')[0]; if (!name || !OWN[name]) continue;
    for (const w of [330, 500, 960]) assert.ok(existsSync(new URL(small(p.photo.src, w))), `${p.id} ${w}`);
  }
});
test('no photograph the app shows for a city comes from Wikimedia', async () => {
  const real = globalThis.fetch; globalThis.fetch = async (u) => ({ json: async () => JSON.parse(readFileSync(new URL(u))) });
  try { for (const city of ['new-york', 'los-angeles', 'jaipur']) { const d = await load(city); assert.deepEqual(d.list.filter((p) => p.photo && !small(p.photo.src).startsWith('file:')).map((p) => p.id), []); } } finally { globalThis.fetch = real; }
});
