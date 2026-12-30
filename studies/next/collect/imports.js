// Everything being brought in: read it, name it, place it, and ask only when it is not clear. One queue for screenshots, captions, links and lists.
import { readLine } from './links.js';
import { readers, plain, isName } from './extract.js';
import { findPhoto, photoFor, remember } from '../../shared/photos.js';
import example from '../../../app/data/example.js';
import { locate, judge, sameAs, alike } from './match.js';
import { hoursFor } from '../discover/hours.js';
import { TYPES } from '../discover/types.js';

const squash = (s) => plain(s).replace(/ /g, ''), CITY = new Set('chicago seattle austin boston miami portland denver nashville london paris rome tokyo kyoto osaka lisbon madrid barcelona berlin amsterdam bangkok singapore dubai toronto vancouver montreal sydney melbourne'.split(' '));
/** Hashtags run words together. */
const MANY = Object.fromEntries(['Los Angeles', 'New York', 'San Francisco', 'Las Vegas', 'San Diego', 'New Orleans', 'Mexico City', 'Hong Kong', 'Rio de Janeiro', 'Buenos Aires', 'Kuala Lumpur', 'Cape Town', 'Tel Aviv', 'Salt Lake City', 'Santa Fe', 'San Antonio', 'Palm Springs', 'New Delhi', 'Ho Chi Minh City', 'San Sebastian'].map((c) => [c.toLowerCase().replace(/ /g, ''), c]));
let n = 0; const uid = () => `i${Date.now().toString(36)}${(n++).toString(36)}`;
/** status: waiting, reading, matching, found, ask, none. */
export const items = []; const listeners = new Set(); let near = () => null, saved = () => [], known = () => [], early = false, eyes = () => import('./ocr.js'), onFound = () => {}, working = false; const hints = new Map();
const tell = () => listeners.forEach((f) => f());
/** Places we already hold a credited photo of. */
const KNOWN = example('2027-01-08').places;
export const imports = {
  items, subscribe: (f) => { listeners.add(f); return () => listeners.delete(f); },
  /** known: places we already hold for this city, checked before the map is asked. early: hand places over as they are found.
   *  near: where to look. saved: places already in the trip. onFound(list): called once per batch with new places and with sources for old ones. */
  connect(c) { near = c.near || near; saved = c.saved || saved; onFound = c.onFound || onFound; known = c.known || known; early = c.early ?? early; eyes = c.eyes || eyes; },
  get busy() { return working; }, /** Cities mentioned, most often first. Only a hint: the traveller sees which one is used. */
  get cityHints() { return [...hints].sort((a, b) => b[1] - a[1]).map(([c]) => c); }, counts: () => ({ found: items.reduce((s, i) => s + (i.places?.length || 0), 0), ask: items.filter((i) => i.status === 'ask').length, none: items.filter((i) => i.status === 'none').length, left: items.filter((i) => ['waiting', 'reading', 'matching', 'named'].includes(i.status)).length }),
  clear() { items.length = 0; hints.clear(); tell(); }, drop(id) { const i = items.findIndex((x) => x.id === id); if (i >= 0) items.splice(i, 1); tell(); },
  async addShots(files, link = '') {
    const { keep } = await import('./shots.js'); const fresh = [...files].filter((f) => /^image\//.test(f.type)).slice(0, 40).map((file) => ({ id: uid(), kind: 'screenshot', status: 'waiting', file, url: URL.createObjectURL(file), progress: 0, ...(link ? { link } : {}) }));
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
  /** One name, said to be in a picture already read. */
  addName(name, shot) { items.push({ id: uid(), kind: 'screenshot', status: 'named', src: shot, shotOf: shot, names: [{ name, score: 1, words: name }], text: name }); tell(); return go(); },
  /** The traveller's answer: one of the choices, or nothing. */
  answer(id, choice) { const i = items.find((x) => x.id === id); if (!i) return; if (choice) finish(i, [make(i, i.asking, choice)]); else { i.status = i.places?.length ? 'found' : 'none'; i.choices = null; if (i.asking) { i.names = [i.asking]; i.refused = true; } } deliver(); tell(); },
  async typed(id, name) { const i = items.find((x) => x.id === id); if (!i) return; const k = /^https?:|^www\./i.test(name.trim()) ? readLine(name.trim()) : null; if (k?.kind === 'point') { i.point = k; i.link = k.link; } else if (k && !(k.kind === 'name' && k.link)) { i.problem = 'That link does not name a place either.'; tell(); return; } else if (k) { i.link = k.link; i.address = k.address || ''; name = k.name; } i.refused = false; i.typed = name; i.names = [{ name, score: 1, words: name }]; i.problem = ''; i.status = 'named'; tell(); await go(); },
  /** The words of a post whose link we could not open: read as a caption, with the link kept. */
  caption(id, text) { const i = items.find((x) => x.id === id); if (!i) return; Object.assign(i, { kind: 'caption', text, status: 'waiting', problem: '', names: null }); tell(); return go(); },
  /** Look one name up again after the place search went quiet. */
  again(id) { const i = items.find((x) => x.id === id); if (!i) return; Object.assign(i, { status: i.names?.length ? 'named' : 'waiting', problem: '' }); tell(); return go(); },
  retry: () => go(),
  /** Things left unanswered last time, put back as they were. */
  restore(list) { items.push(...list); tell(); return go(); },
  /** A different city: everything read so far is looked up again there. */
  relocate() { for (const i of [...items]) if (i.shotOf) items.splice(items.indexOf(i), 1); else if (i.names && !i.point) Object.assign(i, { status: 'named', places: null, choices: null, given: false, problem: '' }); tell(); return go(); },
};
const source = (i, words) => ({ kind: i.kind, shot: i.kind === 'screenshot' ? i.src || i.id : '', link: i.link || '', words: words || '', text: i.kind === 'caption' ? i.text.slice(0, 600) : '' });
function make(i, name, r) { const h = hoursFor(r.hours, new Date().getDay()); return { id: `p${uid()}`, name: r.name || name.name, address: r.address || '', lat: r.lat, lng: r.lng, link: i.link || '', type: r.type || 'other', duration: TYPES[r.type]?.stay || 60, open: h.open, close: h.close, closedDays: h.closedDays, source: source(i, name.words) }; }
function finish(i, places) { i.places = [...(i.places || []), ...places]; i.status = 'found'; i.choices = null; for (const p of places) (async () => photoFor(sameAs(p, KNOWN) || p) || findPhoto(p))().then((x) => { if (x) { p.photo = x; remember(p.id, x); tell(); } }).catch(() => {}); }

async function name(i) {
  if (i.names || i.point) { i.names ||= []; i.status = 'named'; return; } let got;
  if (i.kind === 'screenshot') { i.status = 'reading'; tell(); const { readWords } = await eyes(); const read = await readWords(i.file, (p) => { if (p - i.progress > 0.08 || p === 1) { i.progress = p; tell(); } }); i.text = read.text; got = await readers.extract({ text: read.text, lines: read.lines, image: i.file, kind: 'screenshot' }); }
  else if (i.kind === 'map') got = { names: [{ name: i.text, score: 0.95, words: i.text }], cities: [] };
  else got = await readers.extract({ text: i.text, kind: i.kind === 'list' ? 'list' : 'caption' });
  i.names = got.names; i.cities = got.cities; for (const c of [...got.cities, ...got.names.filter((x) => MANY[squash(x.name)] || CITY.has(squash(x.name))).map((x) => x.name)]) { const k = MANY[squash(c)] || c; hints.set(k, (hints.get(k) || 0) + 1); } i.status = 'named';
}
/** Our own city list read against the words of a picture: a slip or two in the reading still finds a place we know. Close, but not the same, is a question. */
const close = (a, b) => { const A = squash(a), B = squash(b), x = new Set(), y = new Set(); if (A === B) return 1; for (let i = 0; i < A.length - 1; i++) x.add(A.slice(i, i + 2)); for (let i = 0; i < B.length - 1; i++) y.add(B.slice(i, i + 2)); let n = 0; for (const t of x) if (y.has(t)) n++; return (2 * n) / Math.max(1, x.size + y.size); };
export function spotted(text, list) {
  const out = []; for (const p of list) { const size = plain(p.name).split(' ').length, bare = plain(p.name).replace(/ /g, ''); if (bare.length < 7) continue; let best = 0;
    const rows = text.split('\n'); for (const line of [...rows, ...rows.slice(1).map((r, k) => `${rows[k]} ${r}`)]) { const w = plain(line).split(' ').filter(Boolean); for (let k = 0; k + 1 <= w.length; k++) for (const s of [size, size - 1, size + 1]) { if (s < 1 || k + s > w.length) continue; const said = w.slice(k, k + s).join(' ').replace(/(?<=[a-z])1|1(?=[a-z])/g, 'i').replace(/(?<=[a-z])0|0(?=[a-z])/g, 'o'); if (Math.abs(said.replace(/ /g, '').length - bare.length) <= 2) best = Math.max(best, close(said, plain(p.name))); } } if (best >= 0.82) out.push({ p, fit: best }); }
  return out.sort((a, b) => b.fit - a.fit).slice(0, 6);
}
/** Words that say what kind of place it is, never which one. "Pizza" on a sign is not a restaurant called Pizza. */
const KIND_ONLY = new Set('the a an and of in at pizza pizzeria coffee cafe caffe bar pub deli bakery bagel bagels books book bookstore store shop market museum park restaurant hotel diner grill kitchen tea tacos burger burgers records music gallery theater theatre station street avenue road food open closed exit entrance sale menu since'.split(' '));
export const saysWhich = (name) => plain(name).split(' ').some((w) => w.length > 1 && !KIND_ONLY.has(w) && !/^\d+$/.test(w));
/** Our list says "The Strand", the post says "Strand Book Store": every telling word is there, so it is worth asking. */
export const nickname = (name, list) => { const w = plain(name).split(' '); return list.find((p) => { const k = plain(p.name).split(' ').filter((t) => !KIND_ONLY.has(t)); return k.length && k.join('').length >= 5 && k.every((t) => w.includes(t)); }); };
const apart = (a, b) => 111 * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180));
export const astray = (p, rest) => rest.length > 1 && rest.every((o) => apart(o, p) > 2.5) && rest.some((a) => rest.some((b) => a !== b && apart(a, b) < 2));
async function place(i) {
  if (i.point) { const p = i.point; finish(i, [{ id: `p${uid()}`, name: p.name, address: '', lat: p.lat, lng: p.lng, link: i.link, type: 'other', duration: 60, open: null, close: null, closedDays: [], source: source(i, '') }]); return; }
  const city = plain(near()?.name || ''), list = i.names.filter((x) => plain(x.name) !== city && ![...(i.cities || []), ...hints.keys()].some((c) => squash(c) === squash(x.name))), top = list.slice(0, i.kind === 'screenshot' ? 5 : 12), sure = [], ask = [], lost = []; i.status = 'matching'; tell();
  const heard = ['screenshot', 'caption'].includes(i.kind) && !i.typed && i.text && i.shotOf !== i.src ? spotted(i.text, known()) : []; for (const { p, fit } of heard) if (fit >= 0.93) sure.push([{ name: p.name, score: 1, words: p.name }, p]); else ask.push([{ name: p.name, score: 0.9, words: '', maybe: true }, [{ ...p, fit }]]);
  for (const x of top) {
    if (i.kind === 'screenshot' && !i.typed && !saysWhich(x.name)) continue;
    if (heard.some(({ p }) => alike(x.name, p.name) > 0.5 || plain(x.name).split(' ').some((t) => t.length > 4 && plain(p.name).includes(t)))) continue;
    if (!known().some((p) => alike(x.name, p.name) >= 0.96) && x.score < 0.6 && (sure.length || ask.length) && i.kind === 'screenshot') break; const score = i.kind === 'screenshot' ? x.score : Math.max(x.score, 0.6); const ours = known().find((p) => alike(x.name, p.name) >= 0.96); if (ours) { sure.push([x, ours]); continue; } let v = judge(x.name, await locate(x.name, near()), score); const short = x.name.replace(/^the\s+/i, '').split(/\s+(?:at|in|by)\s+/i)[0]; if (v.verdict !== 'sure' && i.address) { const a = judge(x.name, await locate(`${x.name}, ${i.address}`, null, 3), score); if (a.verdict === 'sure' || v.verdict === 'none') v = a; } if (v.verdict === 'none' && short !== x.name) v = judge(short, await locate(short, near()), score);
    const mine = v.choices.find((c) => sameAs(c, saved())); if (mine && v.verdict === 'ask' && v.choices[0].fit - mine.fit < 0.05) v = { verdict: 'sure', place: mine, choices: [mine] }; if (v.verdict === 'sure' && i.kind === 'screenshot' && !i.typed && known().length && Math.min(...[...known(), ...saved()].map((p) => apart(p, v.place))) > 12) v = { verdict: 'ask', choices: [{ ...v.place, fit: 0.9 }] };
    if (v.verdict === 'none') { const p = nickname(x.name, known()); if (p) { ask.push([{ ...x, maybe: true }, [{ ...p, fit: 0.9 }]]); continue; } }
    if (v.verdict === 'sure') sure.push([x, v.place]); else if (v.verdict === 'ask' && (x.score >= 0.6 || v.choices[0].fit >= 0.9)) ask.push([x, v.choices]); else if (x.score >= 0.8) lost.push(x);
  }
  // Named together, found far apart: the others sit close to each other, this one is across town. Ask.
  if (['screenshot', 'caption'].includes(i.kind)) for (const one of [...sure]) { const rest = sure.filter((o) => o !== one).map(([, p]) => p); if (!known().includes(one[1]) && astray(one[1], rest)) { sure.splice(sure.indexOf(one), 1); ask.push([{ ...one[0], maybe: true }, [{ ...one[1], fit: 0.9 }]]); } }
  if (i.kind === 'screenshot') for (const x of [...lost]) if (!/^[\p{L}'’&. -]{4,}$/u.test(x.name) || !/\p{L}{4}/u.test(x.name)) lost.splice(lost.indexOf(x), 1); const kept = []; for (const [x, p] of sure) { const m = make(i, x, p); if (!sameAs(m, kept)) kept.push(m); } const at = items.indexOf(i), beside = (list) => items.splice(at + 1, 0, ...list.map((x) => ({ ...i, id: uid(), shotOf: i.id, src: i.src || i.id, given: false, places: null, choices: null, problem: '', ...x }))); if (kept.length) { if (i.kind === 'screenshot') finish(i, kept); else { beside(kept.slice(1).map(() => ({}))); kept.forEach((m, k) => finish(k ? items[at + k] : i, [m])); } }
  // A name that was clearly given but not found is shown, never dropped.
  if (kept.length || ask.length) beside(lost.map((x) => ({ status: 'none', names: [x], problem: `Read "${x.name}", but it was not found near there.` })));
  if (ask.length) { const rest = kept.length ? ask : ask.slice(1); if (!kept.length) { i.status = 'ask'; [i.asking, i.choices] = ask[0]; } rest.reverse().forEach(([asking, choices]) => items.splice(items.indexOf(i) + 1, 0, { ...i, id: uid(), shotOf: i.id, src: i.src || i.id, places: null, given: false, asking, choices, status: 'ask' })); }
  else if (!kept.length) { i.status = 'none'; if (i.kind === 'screenshot' && !lost.length) i.names = []; i.problem = i.names.length && top.length ? `Read "${top[0].name}", but it was not found near there.` : 'No place name was found in it.'; }
}
/** Hands over whatever is found, once, so the trip is planned once per batch. */
function deliver() {
  if (!near()) return; const ready = items.filter((i) => i.status === 'found' && !i.given && i.places?.length); if (!ready.length) return;
  const add = [], again = []; for (const i of ready) { i.given = true; for (const p of i.places) { const old = sameAs(p, saved()), twin = sameAs(p, add); if (old) again.push([old.id, p.source, p]); else if (twin) twin.sources.push(p.source); else { const { source: s, ...rest } = p; add.push({ ...rest, sources: [s] }); } } }
  onFound({ add, again });
}
let again = false;
async function go() {
  if (working) { again = true; return; } working = true; tell();
  do { again = false;
    for (let i; (i = items.find((x) => x.status === 'waiting'));) { try { await name(i); } catch { i.status = 'none'; i.problem = 'This one could not be read. Type the name of the place.'; } tell(); }
    if (near()) for (let i; (i = items.find((x) => x.status === 'named'));) { try { await place(i); } catch { i.status = 'none'; i.problem = 'Place search did not answer. Try again in a moment.'; } if (early) deliver(); tell(); }
  } while (again || (near() && items.some((x) => ['waiting', 'named'].includes(x.status))));
  working = false; deliver(); tell(); if (!items.some((x) => x.kind === 'screenshot' && x.status === 'waiting')) eyes().then((m) => m.stopReading()).catch(() => {});
}
