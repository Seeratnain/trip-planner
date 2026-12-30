// Cities and their places. A city is a data file; adding one adds no code. Any other city still works with places you bring.
import { LIST } from '../places/cities.js';
import { COVERS } from './covers.js';
import { TRIP_PHOTOS } from './trip-photos.js';
import { CITIES as BASE, KIND, ONE, PHOTOS, small as remote } from '../signs/data.js';
import { OWN } from './pics/list.js';
import { PICKED } from '../signs/photos.js';
import { LA_PHOTOS } from './photos.js';
export { KIND, ONE, PHOTOS };
const HOME = new URL('./pics/', import.meta.url).href;
/** Our own copy at the width asked for, or the next one up. Only a photograph we have not copied is asked of Wikimedia. */
export const small = (src, w = 500) => { const [id, ...have] = OWN[src.split('/').pop().replace(/^\d+px-/, '').split('?')[0]] || []; return id ? `${HOME}${have.find((x) => x >= w) || have.at(-1)}px-${id}.webp` : remote(src, w); };

export const READY = LIST.filter((c) => c.pack).map((c) => c.id);
const cover = (c) => (c.id === 'los-angeles' ? PHOTOS.city : c.id === 'new-york' ? TRIP_PHOTOS.ny['new-york:dumbo'] : c.id === 'jaipur' ? TRIP_PHOTOS.jaipur['own:patrika'] : COVERS[c.id] || BASE.find((b) => b.id === c.id)?.cover);
export const CITIES = LIST.map((c) => ({ ...c, cover: cover(c), ready: Boolean(c.pack) }));
/** Our own first six for each city: a spread of kinds, never six museums. */
export const FIRST = Object.fromEntries(LIST.filter((c) => c.pack).map((c) => [c.id, c.first]));
export const LOOKS = [['see', 'See'], ['eat', 'Eat'], ['walk', 'Outdoors'], ['shop', 'Shop'], ['night', 'Night']];
export const look = (p) => KIND[p.type] || 'see';
/** Photographs chosen for the three sample trips serve the same places everywhere else. */
const TRIP = { ...TRIP_PHOTOS.la, ...TRIP_PHOTOS.ny, ...TRIP_PHOTOS.jaipur, 'jaipur:patrika-gate': TRIP_PHOTOS.jaipur['own:patrika'], 'jaipur:raj-mandir-cinema': TRIP_PHOTOS.jaipur['own:film'] };
const got = new Map();
export async function load(id) {
  if (got.has(id)) return got.get(id); let list = [];
  if (READY.includes(id)) { const d = await (await fetch(new URL(`../places/data/${id}.json`, import.meta.url))).json(); list = d.places.map((p) => ({ ...p, zone: d.zone, photo: TRIP[p.id] ? TRIP[p.id] : LA_PHOTOS[p.id] !== undefined ? LA_PHOTOS[p.id] : p.id in PICKED ? PICKED[p.id] : p.photo && p.photo.w >= 1200 ? p.photo : null })); }
  const told = READY.includes(id) ? await (await fetch(new URL(`../places/stories/${id}.json`, import.meta.url))).json() : { stories: [], districts: [] };
  const v = { list, by: new Map(list.map((p) => [p.id, p])), stories: told.stories, districts: told.districts }; got.set(id, v); return v;
}
/** Our stories and districts for a city already loaded. */
export const told = (id) => ({ stories: got.get(id)?.stories || [], districts: got.get(id)?.districts || [] });
/** Food, cafes, bars and shops come and go: only those confirmed on their own site are suggested. */
export const shown = (p) => !['food', 'cafe', 'bar', 'shop'].includes(p.type) || Boolean(p.verified);
