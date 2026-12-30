import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const css = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), sels = (s) => [...s.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((x) => !x.startsWith('@')).flatMap((x) => x.split(',').map((y) => y.trim())), names = (x) => [...x.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]);
test('Collect never restyles another page: a class it shares is always named inside Collect', () => {
  const shared = new Set(['where.css', 'disc.css', 'style.css', 'front.css'].flatMap((f) => sels(css(f)).flatMap(names)));
  assert.deepEqual(sels(css('coll.css')).filter((x) => !/^(from|to|\d+%)$/.test(x) && names(x).every((n) => shared.has(n))), []);
});
