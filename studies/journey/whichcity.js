// Which city do these belong to? Plain rules over what was read. Every answer keeps its reason, and nothing is decided on one weak sign.
import { CITIES } from './data.js';

const plain = (s) => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const MORE = { 'new-york': 'nyc,new york city,manhattan,brooklyn', 'los-angeles': 'dtla', 'san-francisco': 'sf bay,san fran', 'las-vegas': 'vegas', 'washington-dc': 'washington dc', phoenix: 'phoenix,tempe,phoenix az,phoenix arizona', mumbai: 'bombay', bengaluru: 'bangalore', kolkata: 'calcutta', chennai: 'madras', delhi: 'new delhi', goa: 'panaji,panjim', jaipur: 'pink city jaipur' };
/** Words that also mean something else are never enough inside a sentence. */
const NAMES = CITIES.flatMap((c) => [...new Set([plain(c.name), ...(MORE[c.id] || '').split(',').filter(Boolean).map(plain)])].filter((x) => x !== 'phoenix and tempe').map((w) => [w, c.id]));
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));
const REACH = { goa: 60, 'los-angeles': 60, phoenix: 50 };
export const cityNear = (p) => CITIES.map((c) => ({ c, d: km(c, p) })).filter(({ c, d }) => d <= (REACH[c.id] || 40)).sort((a, b) => a.d - b.d)[0]?.c.id || null;
/** Every listed city a piece of text names, hashtags included (#newyorkfood says New York). */
export function citiesIn(text) {
  const t = ` ${plain(text)} `, tags = [...String(text).matchAll(/#([\p{L}\d]+)/gu)].map((m) => plain(m[1]).replace(/ /g, '')), out = new Set();
  for (const [w, id] of NAMES) if (t.includes(` ${w} `) || tags.some((g) => (w.replace(/ /g, '').length >= 5 ? g.startsWith(w.replace(/ /g, '')) : g === w.replace(/ /g, '')))) out.add(id); return [...out];
}
/** known: Map of plain place name to city id, from our checked lists. */
export const knownFrom = (lists) => { const m = new Map(); for (const [id, list] of lists) for (const p of list) { const k = plain(p.name).replace(/^the /, ''); m.set(k, m.has(k) && m.get(k) !== id ? null : id); } return m; };
/** What one thing says: { id, sure } or null. Sure: it names one city, or it is a pin on the map. */
export function votes(item, known = new Map()) {
  if (item.point) { const id = cityNear(item.point); return id ? { ids: [id], sure: true, by: 'pin' } : { ids: [], sure: false, by: 'elsewhere' }; }
  const said = citiesIn([item.text, item.address, ...(item.cities || [])].filter(Boolean).join('\n')); if (said.length) return { ids: said, sure: said.length === 1, by: 'named' };
  const at = [...new Set((item.names || []).map((n) => known.get(plain(n.name).replace(/^the /, ''))).filter(Boolean))]; if (at.length) return { ids: at, sure: false, by: 'known' };
  return { ids: [], sure: false, by: '' };
}
/**
 * One batch, one answer. { kind: 'one', id, why, of } go straight there; { kind: 'many', groups: [[id, items]], rest } ask which first;
 * { kind: 'maybe', id } ask yes or no; { kind: 'none' } ask for the city.
 */
export function decide(items, known) {
  const by = new Map(), rest = [], signs = new Map(), read = items.filter((i) => i.point || i.names?.length || i.text); let sure = false;
  for (const i of read) { const v = votes(i, known); if (v.ids.length === 1) { by.set(v.ids[0], [...(by.get(v.ids[0]) || []), i]); signs.set(v.ids[0], (signs.get(v.ids[0]) || new Set()).add(v.by)); if (v.sure) sure = true; } else rest.push({ i, v }); }
  // A sheet that names two cities goes with whichever of them the others chose.
  for (const x of [...rest]) { const hit = x.v.ids.filter((id) => by.has(id)); if (hit.length === 1) { by.get(hit[0]).push(x.i); rest.splice(rest.indexOf(x), 1); } }
  const groups = [...by].sort((a, b) => b[1].length - a[1].length), left = rest.map((x) => x.i), split = rest.some((x) => x.v.ids.length > 1);
  if (groups.length > 1) return { kind: 'many', groups, rest: left };
  if (!groups.length) { const ids = [...new Set(rest.flatMap((x) => x.v.ids))]; return ids.length > 1 ? { kind: 'many', groups: ids.map((id) => [id, []]), rest: left } : { kind: 'none', rest: left }; }
  const [id, mine] = groups[0], away = rest.some((x) => x.v.by === 'elsewhere'); // a pin far from every listed city: someone else's city is in here too
  // One known name alone ("Central Park" is in many cities) is a guess. A named city, a pin, or two known names is an answer.
  const ok = (sure || mine.length > 1) && !away && !split && left.length <= mine.length;
  return { kind: ok ? 'one' : 'maybe', id, of: mine.length, why: [...signs.get(id)][0], rest: left };
}
const WORLD = 'London,Paris,Rome,Tokyo,Kyoto,Osaka,Lisbon,Madrid,Barcelona,Berlin,Amsterdam,Bangkok,Singapore,Dubai,Toronto,Vancouver,Montreal,Sydney,Melbourne,Austin,Portland,Denver,Nashville,San Diego,New Orleans,Mexico City,Hong Kong,Istanbul,Athens,Prague,Vienna,Venice,Milan,Copenhagen,Seoul,Bali,Udaipur,Varanasi,Pune,Kochi'.split(',');
/** A well-known city outside our list that the text names once and alone. Only ever used to ask "Are these in Paris?", never to decide. */
export function elsewhere(items) { const t = ` ${items.map((i) => plain(i.text || '').replace(/^/, '')).join(' ')} `, hit = WORLD.filter((c) => t.includes(` ${plain(c)} `) || t.includes(` ${plain(c).replace(/ /g, '')} `)); return hit.length === 1 ? hit[0] : null; }
