// From a name to a place on the map: sure, needs a person to choose, or not found. Also spots places already saved.
import { km } from '../../../app/js/travel.js';
import { SEARCH } from '../../../app/js/places.js';
import { plain } from './extract.js';
import { typeOf } from '../discover/types.js';

const FILL = new Set('the a of and de la los las el at in museum restaurant cafe'.split(' '));
const words = (s) => plain(s).split(' ').filter(Boolean);
const pairs = (s) => { const t = plain(s).replace(/ /g, ''), out = new Set(); for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2)); return out; };
/** 0 to 1: how alike two names are, forgiving a slip or two in reading and words like "The". */
export function alike(a, b) {
  const x = words(a), y = words(b), core = (w) => { const c = w.filter((t) => !FILL.has(t)); return c.length ? c : w; }; if (!x.length || !y.length) return 0; if (x.join(' ') === y.join(' ')) return 1;
  const p = core(x), q = core(y); if (p.join(' ') === q.join(' ')) return 0.97; const both = p.filter((t) => q.includes(t)).length, share = both / Math.max(p.length, q.length), inside = both === Math.min(p.length, q.length) && both ? 0.55 + 0.4 * share : 0;
  const A = pairs(p.join('')), B = pairs(q.join('')); let n = 0; for (const t of A) if (B.has(t)) n++; const dice = A.size + B.size ? (2 * n) / (A.size + B.size) : 0; return Math.max(share, inside, dice * 0.95);
}
export function sameAs(p, places) { return places.find((o) => { const d = km(p, o), a = alike(p.name, o.name); return (d < 0.03 && a > 0.4) || (d < 0.25 && a >= 0.72) || (d < 1.2 && a >= 0.96); }) || null; }

let slot = 0; const kept = new Map();
/** OpenStreetMap search, one request a second at most, each question asked once. */
export async function locate(query, near, limit = 5) {
  const key = `${plain(query)}|${near ? `${near.lat.toFixed(1)},${near.lng.toFixed(1)}` : ''}|${limit}`; if (kept.has(key)) return kept.get(key);
  const wait = Math.max(0, slot - Date.now()); slot = Date.now() + wait + SEARCH.gapMs; if (wait) await new Promise((r) => setTimeout(r, wait));
  const q = new URLSearchParams({ q: query, format: 'jsonv2', limit: String(limit), extratags: '1', 'accept-language': 'en' }); if (near) { q.set('viewbox', [near.lng - 0.7, near.lat + 0.5, near.lng + 0.7, near.lat - 0.5].join(',')); q.set('bounded', '1'); }
  const r = await fetch(`${SEARCH.url}?${q}`); if (!r.ok) throw new Error('search');
  const got = (await r.json()).map((x) => ({ name: x.name || x.display_name.split(',')[0], address: x.display_name.replace(/(^|, )(\d+[A-Za-z]?), /, '$1$2 '), lat: Number(x.lat), lng: Number(x.lon), category: x.category, kind: x.type, type: typeOf(x.category, x.type), hours: x.extratags?.opening_hours || '', known: Boolean(x.extratags?.wikidata), importance: x.importance || 0 }));
  kept.set(key, got); return got;
}
/** A whole town is where a trip is, not somewhere to visit in it. */
const AREA = new Set(['administrative', 'city', 'town', 'county', 'state', 'country', 'municipality', 'postcode']);
const ROAD = new Set(['highway', 'boundary', 'railway', 'landuse', 'place', 'office']);
/** verdict: 'sure' | 'ask' | 'none'. choices: up to three real alternatives, never the same building twice. */
export function judge(name, results, score = 0.9) {
  const list = []; for (const r of results.filter((x) => !AREA.has(x.kind)).map((x) => ({ ...x, fit: alike(name, x.name) - (ROAD.has(x.category) && x.category !== 'place' ? 0.25 : 0) + Math.min(0.04, x.importance * 0.08) })).sort((a, b) => b.fit - a.fit)) if (!list.some((o) => km(o, r) < 0.15 && alike(o.name, r.name) > 0.6)) list.push(r);
  const [a, b] = list; if (!a || a.fit < 0.45) return { verdict: 'none', choices: [] };
  const clear = !b || a.fit - b.fit >= 0.12 || b.fit < 0.6 || (alike(a.name, b.name) >= 0.96 && a.importance - b.importance >= 0.2); // one is well known, the other a branch
  return a.fit >= (score >= 0.6 ? 0.74 : 0.88) && clear ? { verdict: 'sure', place: a, choices: [a] } : { verdict: 'ask', choices: list.filter((x) => x.fit >= 0.45).slice(0, 3) };
}
