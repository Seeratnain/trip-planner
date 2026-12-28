// Finding places and building Google Maps links.
//
// Search uses OpenStreetMap's free Nominatim server. Its policy limits an app to one request a
// second across ALL users, bans search-as-you-type, and expects you to have read it:
// https://operations.osmfoundation.org/policies/nominatim/
// Before real users arrive, point SEARCH.url at a paid or self-hosted service, or set it to null.
export const SEARCH = { url: 'https://nominatim.openstreetmap.org/search', gapMs: 1100 };

const cache = new Map();
let nextSlot = 0;

export async function search(query, near, limit = 5) {
  if (!SEARCH.url) throw new Error('Search is switched off.');
  const q = query.trim();
  const key = `${q.toLowerCase()}|${near ? `${near.lat.toFixed(1)},${near.lng.toFixed(1)}` : ''}|${limit}`;
  if (cache.has(key)) return cache.get(key);
  const wait = Math.max(0, nextSlot - Date.now());
  nextSlot = Date.now() + wait + SEARCH.gapMs;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const params = new URLSearchParams({ q, format: 'jsonv2', limit: String(limit) });
  if (near) {
    params.set('viewbox', [near.lng - 0.7, near.lat + 0.5, near.lng + 0.7, near.lat - 0.5].join(','));
    params.set('bounded', '1');
  }
  const response = await fetch(`${SEARCH.url}?${params}`);
  if (!response.ok) throw new Error(`Search failed (${response.status}).`);
  const found = (await response.json()).map((r) => ({
    name: r.name || r.display_name.split(',')[0],
    address: r.display_name,
    lat: Number(r.lat), lng: Number(r.lon),
  }));
  cache.set(key, found);
  return found;
}

const valid = (lat, lng) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** One pasted line: a Google Maps link, "Name, lat, lng", or a plain name to search for. */
export function parseLine(line) {
  const text = line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '');
  if (!text) return null;
  if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl)\//i.test(text)) return { kind: 'short', text };
  if (/^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.)/i.test(text)) {
    const at = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || text.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const raw = text.match(/\/place\/([^/@?]+)/)?.[1];
    let name = 'Saved place';
    try { if (raw) name = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch { /* keep the fallback */ }
    if (at && valid(+at[1], +at[2])) return { kind: 'point', name, lat: +at[1], lng: +at[2], link: text };
    return raw ? { kind: 'name', name, link: text } : { kind: 'short', text };
  }
  if (/^https?:\/\//i.test(text)) return { kind: 'link', text };
  const point = text.match(/^(.+?)[,\s]+(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (point && valid(+point[2], +point[3])) return { kind: 'point', name: point[1], lat: +point[2], lng: +point[3] };
  return { kind: 'name', name: text };
}

const at = (p) => `${p.lat},${p.lng}`;
const TRAVEL = { drive: 'driving', walk: 'walking', transit: 'transit' };

export function directionsUrl(from, to, kind) {
  const q = new URLSearchParams({ api: '1', origin: at(from), destination: at(to), travelmode: TRAVEL[kind] });
  return `https://www.google.com/maps/dir/?${q}`;
}

export const placeUrl = (p) => `https://www.google.com/maps/search/?${new URLSearchParams({
  api: '1', query: p.address ? `${p.name}, ${p.address.replace(`${p.name}, `, '')}` : at(p) })}`;
