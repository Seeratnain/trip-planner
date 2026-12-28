// Everything being brought in: read it, name it, place it, and ask only when it is not clear. One queue for screenshots, captions, links and lists.
import { readLine } from './links.js';
import { readers, plain, isName } from './extract.js';
import { findPhoto, photoFor, remember } from '../../shared/photos.js';
import example from '../../../app/data/example.js';
import { locate, judge, sameAs } from './match.js';
import { hoursFor } from '../discover/hours.js';
import { TYPES } from '../discover/types.js';

const squash = (s) => plain(s).replace(/ /g, ''), CITY = new Set('chicago seattle austin boston miami portland denver nashville london paris rome tokyo kyoto osaka lisbon madrid barcelona berlin amsterdam bangkok singapore dubai toronto vancouver montreal sydney melbourne'.split(' '));
/** Hashtags run words together. */
const MANY = Object.fromEntries(['Los Angeles', 'New York', 'San Francisco', 'Las Vegas', 'San Diego', 'New Orleans', 'Mexico City', 'Hong Kong', 'Rio de Janeiro', 'Buenos Aires', 'Kuala Lumpur', 'Cape Town', 'Tel Aviv', 'Salt Lake City', 'Santa Fe', 'San Antonio', 'Palm Springs', 'New Delhi', 'Ho Chi Minh City', 'San Sebastian'].map((c) => [c.toLowerCase().replace(/ /g, ''), c]));
let n = 0; const uid = () => `i${Date.now().toString(36)}${(n++).toString(36)}`;
/** status: waiting, reading, matching, found, ask, none. */
export const items = []; const listeners = new Set(); let near = () => null, saved = () => [], onFound = () => {}, working = false; const hints = new Map();
const tell = () => listeners.forEach((f) => f());
/** Places we already hold a credited photo of. */
const KNOWN = example('2027-01-08').places;
export const imports = {
  items, subscribe: (f) => { listeners.add(f); return () => listeners.delete(f); },
  /** near: where to look. saved: places already in the trip. onFound(list): called once per batch with new places and with sources for old ones. */
  connect(c) { near = c.near || near; saved = c.saved || saved; onFound = c.onFound || onFound; },
  get busy() { return working; }, /** Cities mentioned, most often first. Only a hint: the traveller sees which one is used. */
  get cityHints() { return [...hints].sort((a, b) => b[1] - a[1]).map(([c]) => c); }, counts: () => ({ found: items.reduce((s, i) => s + (i.places?.length || 0), 0), ask: items.filter((i) => i.status === 'ask').length, none: items.filter((i) => i.status === 'none').length, left: items.filter((i) => ['waiting', 'reading', 'matching', 'named'].includes(i.status)).length }),
  clear() { items.length = 0; hints.clear(); tell(); }, drop(id) { const i = items.findIndex((x) => x.id === id); if (i >= 0) items.splice(i, 1); tell(); },
  async addShots(files) {
    const { keep } = await import('./shots.js'); const fresh = [...files].filter((f) => /^image\//.test(f.type)).slice(0, 40).map((file) => ({ id: uid(), kind: 'screenshot', status: 'waiting', file, url: URL.createObjectURL(file), progress: 0 }));
    items.push(...fresh); tell(); fresh.forEach((i) => keep(i.id, i.file).catch(() => {})); go(); return fresh.length;
  },
  /** Pasted text. Links and plain lists go line by line; anything that reads like a caption is read whole. */
  addText(text) {
    let lines = text.split(/\r?\n/).map((t) => t.trim()).filter(Boolean); if (!lines.length) return 0;
    // "Chicago weekend" above a list says where, not what.
    const title = lines.length > 1 && lines[0].match(/^(.{3,30}?)[\s:]+(weekend|trip|itinerary|guide|list|plans?|places|\d+ days?|20\d\d)\b.{0,12}$/i); if (title) { const c = MANY[squash(title[1])] || title[1]; hints.set(c, (hints.get(c) || 0) + 1); lines = lines.slice(1); }
    lines = lines.map((l) => l.replace(/^(?:[-–•*]|\d{1,2}[.)])\s+/, '')); const kinds = lines.map(readLine), social = lines.find((l) => /https?:\/\/(www\.|vm\.)?(instagram|tiktok|youtube|youtu)\./i.test(l));
    const push = (x) => items.push({ id: uid(), status: 'waiting', ...x }), said = (l) => /[\p{Extended_Pictographic}]|#\p{L}/u.test(l) || l.split(' ').length > 8;
    // Each line is what it is: a link, a name, or part of a caption. One emoji does not turn a whole list into a caption.
    const mixed = lines.some((l, i) => kinds[i]?.kind === 'name' && !kinds[i].link && said(l)), block = [], end = () => { if (block.length) push({ kind: 'caption', text: block.splice(0).join('\n'), link: social || '' }); };
    const plainRun = (i) => { let a = i, b = i; const short = (k) => kinds[k]?.kind === 'name' && !kinds[k].link && !said(lines[k]) && lines[k].split(' ').length <= 6; if (!short(i)) return 0; while (short(a - 1)) a--; while (short(b + 1)) b++; return b - a + 1; };
    lines.forEach((l, i) => { const k = kinds[i]; if (!k) return;
      if (k.kind === 'point') push({ kind: 'map', text: l, point: k, link: k.link || '' }); else if (k.kind === 'name' && k.link) push({ kind: 'map', text: k.name, address: k.address || '', link: k.link });
      else if (k.kind === 'name') { if (mixed && (said(l) || (plainRun(i) < 2 && !isName(l)))) block.push(l); else push({ kind: 'list', text: l, link: mixed ? social || '' : '' }); }
      else if (l === social && mixed) { /* kept as the caption's source */ } else push({ kind: social === l ? 'post' : 'link', text: l, link: l, status: 'none', problem: k.kind === 'short' ? 'Short links hide the place. Paste the full Google Maps link, or type the name.' : 'The post cannot be opened from here. Add a screenshot of it, or type the name.' }); });
    end();
    tell(); go(); return items.length;
  },
  /** The traveller's answer: one of the choices, or nothing. */
  answer(id, choice) { const i = items.find((x) => x.id === id); if (!i) return; if (choice) finish(i, [make(i, i.asking, choice)]); else { i.status = i.places?.length ? 'found' : 'none'; i.choices = null; } deliver(); tell(); },
  async typed(id, name) { const i = items.find((x) => x.id === id); if (!i) return; i.typed = name; i.names = [{ name, score: 1, words: name }]; i.problem = ''; i.status = 'named'; tell(); await go(); },
  retry: () => go(),
  /** A different city: everything read so far is looked up again there. */
  relocate() { for (const i of [...items]) if (i.shotOf) items.splice(items.indexOf(i), 1); else if (i.names && !i.point) Object.assign(i, { status: 'named', places: null, choices: null, given: false, problem: '' }); tell(); return go(); },
};
const source = (i, words) => ({ kind: i.kind, shot: i.kind === 'screenshot' ? i.src || i.id : '', link: i.link || '', words: words || '', text: i.kind === 'caption' ? i.text.slice(0, 600) : '' });
function make(i, name, r) { const h = hoursFor(r.hours, new Date().getDay()); return { id: `p${uid()}`, name: r.name || name.name, address: r.address || '', lat: r.lat, lng: r.lng, link: i.link || '', type: r.type || 'other', duration: TYPES[r.type]?.stay || 60, open: h.open, close: h.close, closedDays: h.closedDays, source: source(i, name.words) }; }
function finish(i, places) { i.places = [...(i.places || []), ...places]; i.status = 'found'; i.choices = null; for (const p of places) (async () => photoFor(sameAs(p, KNOWN) || p) || findPhoto(p))().then((x) => { if (x) { p.photo = x; remember(p.id, x); tell(); } }).catch(() => {}); }

async function name(i) {
  if (i.names || i.point) { i.names ||= []; i.status = 'named'; return; } let got;
  if (i.kind === 'screenshot') { i.status = 'reading'; tell(); const { readWords } = await import('./ocr.js'); const read = await readWords(i.file, (p) => { if (p - i.progress > 0.08 || p === 1) { i.progress = p; tell(); } }); i.text = read.text; got = await readers.extract({ text: read.text, lines: read.lines, image: i.file, kind: 'screenshot' }); }
  else if (i.kind === 'map') got = { names: [{ name: i.text, score: 0.95, words: i.text }], cities: [] };
  else got = await readers.extract({ text: i.text, kind: i.kind === 'list' ? 'list' : 'caption' });
  i.names = got.names; i.cities = got.cities; for (const c of [...got.cities, ...got.names.filter((x) => MANY[squash(x.name)] || CITY.has(squash(x.name))).map((x) => x.name)]) { const k = MANY[squash(c)] || c; hints.set(k, (hints.get(k) || 0) + 1); } i.status = 'named';
}
async function place(i) {
  if (i.point) { const p = i.point; finish(i, [{ id: `p${uid()}`, name: p.name, address: '', lat: p.lat, lng: p.lng, link: i.link, type: 'other', duration: 60, open: null, close: null, closedDays: [], source: source(i, '') }]); return; }
  const city = plain(near()?.name || ''), list = i.names.filter((x) => plain(x.name) !== city && ![...(i.cities || []), ...hints.keys()].some((c) => squash(c) === squash(x.name))), top = list.slice(0, i.kind === 'screenshot' ? 5 : 12), sure = [], ask = [], lost = []; i.status = 'matching'; tell();
  for (const x of top) {
    if (x.score < 0.6 && (sure.length || ask.length) && i.kind === 'screenshot') break; const score = i.kind === 'screenshot' ? x.score : Math.max(x.score, 0.6); let v = judge(x.name, await locate(x.name, near()), score); const short = x.name.replace(/^the\s+/i, '').split(/\s+(?:at|in|by)\s+/i)[0]; if (v.verdict !== 'sure' && i.address) { const a = judge(x.name, await locate(`${x.name}, ${i.address}`, null, 3), score); if (a.verdict === 'sure' || v.verdict === 'none') v = a; } if (v.verdict === 'none' && short !== x.name) v = judge(short, await locate(short, near()), score);
    const mine = v.choices.find((c) => sameAs(c, saved())); if (mine && v.verdict === 'ask' && v.choices[0].fit - mine.fit < 0.05) v = { verdict: 'sure', place: mine, choices: [mine] }; if (v.verdict === 'sure') sure.push([x, v.place]); else if (v.verdict === 'ask' && (x.score >= 0.6 || v.choices[0].fit >= 0.9)) ask.push([x, v.choices]); else if (x.score >= 0.8) lost.push(x);
  }
  const kept = []; for (const [x, p] of sure) { const m = make(i, x, p); if (!sameAs(m, kept)) kept.push(m); } const at = items.indexOf(i), beside = (list) => items.splice(at + 1, 0, ...list.map((x) => ({ ...i, id: uid(), shotOf: i.id, src: i.src || i.id, given: false, places: null, choices: null, problem: '', ...x }))); if (kept.length) { if (i.kind === 'screenshot') finish(i, kept); else { beside(kept.slice(1).map(() => ({}))); kept.forEach((m, k) => finish(k ? items[at + k] : i, [m])); } }
  // A name that was clearly given but not found is shown, never dropped.
  if (kept.length || ask.length) beside(lost.map((x) => ({ status: 'none', names: [x], problem: `Read "${x.name}", but it was not found near there.` })));
  if (ask.length) { const rest = kept.length ? ask : ask.slice(1); if (!kept.length) { i.status = 'ask'; [i.asking, i.choices] = ask[0]; } rest.reverse().forEach(([asking, choices]) => items.splice(items.indexOf(i) + 1, 0, { ...i, id: uid(), shotOf: i.id, src: i.src || i.id, places: null, given: false, asking, choices, status: 'ask' })); }
  else if (!kept.length) { i.status = 'none'; i.problem = top.length ? `Read "${top[0].name}", but it was not found near there.` : 'No place name was found in it.'; }
}
/** Hands over whatever is found, once, so the trip is planned once per batch. */
function deliver() {
  if (!near()) return; const ready = items.filter((i) => i.status === 'found' && !i.given && i.places?.length); if (!ready.length) return;
  const add = [], again = []; for (const i of ready) { i.given = true; for (const p of i.places) { const old = sameAs(p, saved()), twin = sameAs(p, add); if (old) again.push([old.id, p.source]); else if (twin) twin.sources.push(p.source); else { const { source: s, ...rest } = p; add.push({ ...rest, sources: [s] }); } } }
  onFound({ add, again });
}
let again = false;
async function go() {
  if (working) { again = true; return; } working = true; tell();
  do { again = false;
    for (let i; (i = items.find((x) => x.status === 'waiting'));) { try { await name(i); } catch { i.status = 'none'; i.problem = 'This one could not be read. Type the name of the place.'; } tell(); }
    if (near()) for (let i; (i = items.find((x) => x.status === 'named'));) { try { await place(i); } catch { i.status = 'none'; i.problem = 'Place search did not answer. Try again in a moment.'; } tell(); }
  } while (again || (near() && items.some((x) => ['waiting', 'named'].includes(x.status))));
  working = false; deliver(); tell(); if (!items.some((x) => x.kind === 'screenshot' && x.status === 'waiting')) import('./ocr.js').then((m) => m.stopReading());
}
