// Which places sit together: by idea, by distance, by district. Plain rules over the city's own list, so every line on the page can be checked.
import { look } from './data.js';
export const KINDS = [['all', 'All'], ['food', 'Food and cafes'], ['sights', 'Sights'], ['outdoors', 'Outdoors'], ['nights', 'Nights'], ['shops', 'Shops'], ['less', 'Less obvious']];
const OF = { eat: 'food', see: 'sights', walk: 'outdoors', night: 'nights', shop: 'shops' };
/** A shopping street is a shop as well as a walk, and a food market is food. */
export const fits = (p, k) => k === 'all' || (k === 'less' ? p.tags.includes('lesser-known') : OF[look(p)] === k || (k === 'shops' && p.tags.includes('shopping')) || (k === 'food' && p.tags.includes('food')));
export const kindsOf = (list) => KINDS.filter(([k]) => list.some((p) => fits(p, k)));
/** Straight-line metres. Never told as walking time. */
export const metres = (a, b) => 111195 * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180));
export const far = (m, us) => { if (us) { const mi = m / 1609.34; return mi < 0.1 ? 'Next door' : `About ${mi < 10 ? mi.toFixed(1).replace('.0', '') : Math.round(mi)} mi`; } return m < 80 ? 'Next door' : m < 950 ? `About ${Math.max(1, Math.round(m / 100)) * 100} m` : `About ${m < 10000 ? (m / 1000).toFixed(1).replace('.0', '') : Math.round(m / 1000)} km`; };
/** Every word has to match; a plural finds its singular. */
export const finds = (p, q, more = '') => { const text = `${p.name} ${p.area} ${p.type} ${p.tags} ${p.note} ${more}`.toLowerCase(), words = q.toLowerCase().split(/[^\p{L}\d]+/u).filter((w) => w.length > 1 && !['the', 'an', 'and', 'or', 'in', 'near', 'for'].includes(w)); return words.every((w) => text.includes(w) || (w.length > 3 && text.includes(w.replace(/(?<=s|x|z|ch|sh)es$|s$/, '')))); };
export const closest = (at, list, k, not = []) => list.filter((p) => p.id !== at.id && !not.includes(p.id)).map((p) => ({ p, m: metres(at, p) })).sort((a, b) => a.m - b.m).slice(0, k);
export const districtOf = (p, districts) => districts.find((d) => d.areas.includes(p.area))?.name || '';
export const byDistrict = (list, districts) => districts.map((d) => ({ name: d.name, list: list.filter((p) => d.areas.includes(p.area)) })).filter((d) => d.list.length);
const full = (id) => (x) => `${id}:${x}`;
/** The stories to show. With a kind chosen, our own stories that still hold three such places, then the rest of them by district: nothing is left out. */
export function storiesFor(city, { kind = 'all', saved = [], after = null } = {}) {
  const get = new Map(city.list.map((p) => [p.id, p])), pool = city.list.filter((p) => fits(p, kind)), out = city.stories.map((s) => ({ ...s, list: s.places.map(full(city.id)).map((x) => get.get(x)).filter((p) => p && fits(p, kind)) })).filter((s) => s.list.length >= 3);
  if (kind !== 'all') { const told = new Set(out.flatMap((s) => s.list.map((p) => p.id))), rest = byDistrict(pool.filter((p) => !told.has(p.id)), city.districts), some = rest.filter((d) => d.list.length > 1), few = rest.filter((d) => d.list.length < 2).flatMap((d) => d.list); some.forEach((d) => out.push({ id: `in-${city.districts.findIndex((x) => x.name === d.name)}`, title: d.name, tail: d.name.split(' ').at(-1), list: d.list })); if (few.length) out.push({ id: 'more', title: `More in ${city.name}`, tail: city.name, list: few }); return out; }
  const mine = saved.filter((p) => String(p.id).startsWith('own:')), pack = city.list.filter((p) => !mine.some((o) => metres(o, p) < 80)), from = [...saved].reverse().find((p) => !mine.includes(p) && closest(p, city.list, 3, saved.map((x) => x.id)).at(-1)?.m < 2000); if (from) { const s = { id: 'near', near: true, title: `Close to ${from.name}`, tail: from.name, list: closest(from, pack, 5, saved.map((x) => x.id)).filter((x) => x.m < 2000).map((x) => x.p) }, i = out.findIndex((x) => x.id === after); out.splice(i >= 0 ? i + 1 : 1, 0, s); }
  return out;
}
const DULL = new Set(['the', 'a', 'los', 'new', 'york', 'museum', 'of', 'at', 'and', 'national', 'original', 'american']);
/** One word that still says which place: used where a photograph would be. */
export const wordOf = (p) => { const l = p.name.split(/\s+/).filter((w) => /\p{L}|\d/u.test(w)), i = l.findIndex((w) => !DULL.has(w.toLowerCase())); return i < 0 ? p.name : l[i].length < 5 && l[i + 1] ? `${l[i]} ${l[i + 1]}` : l[i]; };
