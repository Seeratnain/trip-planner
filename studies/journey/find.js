// Any city in the world, by name. Listed cities answer at once; the map search runs only when asked (OpenStreetMap allows one a second and no search as you type).
import { CITIES } from './data.js';
import { SEARCH } from '../../app/js/places.js';
const plain = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ALSO = { 'new-york': 'nyc', 'los-angeles': 'la', 'san-francisco': 'sf', 'las-vegas': 'vegas', 'washington-dc': 'dc,washington', phoenix: 'phoenix,tempe', bengaluru: 'bangalore', mumbai: 'bombay', kolkata: 'calcutta', chennai: 'madras', delhi: 'new delhi' };
const names = (c) => [plain(c.name), ...(ALSO[c.id] || '').split(',').filter(Boolean)];
/** Listed cities where any word begins with what was typed. */
export const listed = (q) => { const w = plain(q); return w ? CITIES.filter((c) => names(c).some((n) => n.startsWith(w) || n.split(' ').some((x) => x.startsWith(w)))).slice(0, 6) : []; };
export const exact = (q) => { const w = plain(q); return CITIES.find((c) => names(c).includes(w)) || null; };
const kept = new Map(); let last = 0;
export async function everywhere(q) {
  const w = plain(q) || q.trim(); if (kept.has(w)) return kept.get(w); const wait = last + SEARCH.gapMs - Date.now(); last = Math.max(Date.now(), last + SEARCH.gapMs); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const r = await fetch(`${SEARCH.url}?${new URLSearchParams({ q, format: 'jsonv2', addressdetails: 1, limit: 12, featureType: 'settlement', 'accept-language': 'en' })}`); if (!r.ok) throw new Error('search'); const got = tidy(await r.json()); kept.set(w, got); return got;
}
/** Towns only, each once, with the region that tells them apart. */
export function tidy(rows) {
  const out = []; for (const r of rows) { if (!/^(city|town|village|municipality|borough|city_district|state|island)$/.test(r.addresstype || r.type)) continue; const lat = Number(r.lat), lng = Number(r.lon), a = r.address || {}, name = r.name || r.display_name.split(',')[0]; if (out.some((x) => x.name === name && Math.hypot(x.lat - lat, x.lng - lng) < 0.4)) continue; out.push({ id: `at-${lat.toFixed(2)}-${lng.toFixed(2)}`, name, lat, lng, where: [...new Set([a.state || a.region || a.county, a.country].filter((x) => x && x !== name))].join(', ') }); }
  return out.slice(0, 6);
}
