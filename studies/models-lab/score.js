// One scoring rule for every reader: the app's own name rules and its own "same name" test.
import { extractByRules, plain } from '../next/collect/extract.js';
import { alike } from '../next/collect/match.js';
export const namesFrom = (got) => got.names || extractByRules({ kind: 'screenshot', lines: got.lines }).names.map((n) => n.name);
const near = (a, b) => alike(a, b) >= 0.8 || (plain(b).length > 5 && ` ${plain(a)} `.includes(` ${plain(b)} `));
/** found: right names offered. missed: names in the picture not offered. extra: names offered that are not places in the picture. read: the words were legible to the reader, whether or not the rules picked them. */
export function score(truth, got) {
  const offered = namesFrom(got), want = truth.names.map((n) => [n, ...(truth.names.length === 1 ? truth.alias || [] : [])]);
  const hit = want.map((w) => offered.some((o) => w.some((x) => near(o, x) || o.includes(x)))), text = plain(got.text || '').replace(/ /g, '');
  const read = want.map((w) => w.some((x) => text.includes(plain(x).replace(/ /g, '')) || (got.text || '').includes(x)));
  return { offered, found: hit.filter(Boolean).length, missed: want.filter((_, i) => !hit[i]).map((w) => w[0]), read: read.filter(Boolean).length, extra: offered.filter((o) => !want.some((w) => w.some((x) => near(o, x) || o.includes(x)))) };
}
