// Places near a point from OpenStreetMap, through the free Overpass service. Asked only when someone has time to fill, then kept for a day.
import { km } from '../../../app/js/travel.js';
import { typeOf } from './types.js';
import { goneTags, checkedOn, shut } from './closed.js';
/** When Overpass is busy, the place search answers a few plain questions instead: one a second, as its policy asks. */
async function bySearch(lat, lng, metres) {
  const h = metres / 111000, w = h / Math.cos((lat * Math.PI) / 180), out = []; let answered = false;
  for (const q of ['museum', 'gallery', 'restaurant', 'cafe', 'attraction']) { if (out.length || answered) await new Promise((r) => setTimeout(r, 1100));
    try { const r = await fetch(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ format: 'jsonv2', q, limit: 40, bounded: 1, viewbox: [lng - w, lat + h, lng + w, lat - h].join(), extratags: 1, addressdetails: 1, 'accept-language': 'en' })}`, { signal: AbortSignal.timeout(8000) }); if (!r.ok) continue; answered = true;
      for (const x of await r.json()) { const t = x.extratags || {}; if (!x.name || goneTags(t) || t.brand || t['brand:wikidata'] || !/^(tourism|amenity|leisure|shop|historic)$/.test(x.category)) continue; out.push({ id: `osm:${x.osm_type[0]}${x.osm_id}`, name: x.name, lat: Number(x.lat), lng: Number(x.lon), type: typeOf(x.category, x.type), hours: t.opening_hours || '', known: Boolean(t.wikidata || t.wikipedia), cuisine: t.cuisine || '', checked: checkedOn(t), address: [x.address?.house_number, x.address?.road].filter(Boolean).join(' ') }); } } catch { /* next question */ } }
  return answered ? out : null;
}
export const NEARBY = { urls: ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'] };
function keep(key, list) {
  const out = []; for (const p of list.filter((x) => !shut(x)).sort((x, y) => y.known - x.known || Boolean(y.hours) - Boolean(x.hours))) if (!out.some((o) => o.name === p.name && km(o, p) < 0.3)) out.push(p);
  try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), list: out })); } catch { /* full */ } return out;
}
const inFlight = new Map();
export function nearby(point, metres = 1100) {
  const lat = point.lat.toFixed(3), lng = point.lng.toFixed(3), key = `near3:${lat},${lng}`; if (inFlight.has(key)) return inFlight.get(key);
  try { const c = JSON.parse(localStorage.getItem(key)); if (c && Date.now() - c.at < 864e5) return Promise.resolve(c.list); } catch { /* ask again */ }
  const a = `(around:${metres},${lat},${lng})`, q = `[out:json][timeout:15];(nwr${a}[name][tourism~"^(museum|gallery|attraction|viewpoint)$"];nwr${a}[name][amenity~"^(cafe|bar|restaurant|ice_cream|arts_centre|marketplace)$"][opening_hours];nwr${a}[name][leisure~"^(park|garden)$"];nwr${a}[name][shop=books];);out center tags 300;`;
  const run = (async () => {
    for (const url of NEARBY.urls) try {
      const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(9000) }); if (!r.ok) continue;
      const list = (await r.json()).elements.filter((x) => !goneTags(x.tags) && !x.tags.brand && !x.tags['brand:wikidata'] && x.tags.access !== 'private').map((x) => { const t = x.tags, [category, kind] = ['tourism', 'amenity', 'leisure', 'shop'].filter((k) => t[k]).map((k) => [k, t[k]])[0], at = x.center || x; return { id: `osm:${x.type[0]}${x.id}`, name: t['name:en'] || t.name, lat: at.lat, lng: at.lon, type: typeOf(category, kind), hours: t.opening_hours || '', known: Boolean(t.wikidata || t.wikipedia), cuisine: t.cuisine || '', checked: checkedOn(t), address: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ') }; });
      return keep(key, list);
    } catch { /* next server */ }
    const list = await bySearch(Number(lat), Number(lng), metres); if (list) return keep(key, list); inFlight.delete(key); return null;
  })(); inFlight.set(key, run); return run;
}
