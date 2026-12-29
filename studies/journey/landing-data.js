// What the front page needs: the kept planner result, a small drawn map, and the places in both.
import { load as city } from './data.js';
import { CONCERT } from './sample.js';
import { LA_PHOTOS } from './photos.js';
import { TRIPS, PANNA, PATRIKA, FILM } from './demo/trips.js';
import { TRIP_PHOTOS } from './trip-photos.js';
const trips = new Map(); let kept = null; const json = async (f) => (await fetch(new URL(f, import.meta.url))).json();
export const load = () => (kept ||= Promise.all([json('demo/demo.json'), json('demo/la-map.json'), city('los-angeles')]).then(([demo, geo, la]) => ({ demo, geo, get: (id) => la.by.get(id) || { ...CONCERT, photo: LA_PHOTOS[CONCERT.id] } })));
/** One of the three sample trips, with its own map and photographs. fresh: the new photographs; otherwise the ones the page had before. */
export function loadTrip(key, fresh = true) {
  const T = TRIPS[key] || TRIPS.la, name = `${T.city}${fresh}`; if (trips.has(name)) return trips.get(name); const new_ = fresh ? TRIP_PHOTOS[key] || {} : {};
  const p = Promise.all([json(`demo/${T.file}`), json(`demo/${T.map}`), city(T.city)]).then(([demo, geo, c]) => ({ T, demo, geo, get: (id) => { const x = c.by.get(id) || (id === CONCERT.id ? { ...CONCERT, photo: LA_PHOTOS[CONCERT.id] } : [PANNA, PATRIKA, FILM].find((p) => p.id === id) || null); const ph = new_[id] || (!x?.photo && TRIP_PHOTOS[key]?.[id]); return ph ? { ...x, photo: ph } : x; } })); trips.set(name, p); return p;
}
