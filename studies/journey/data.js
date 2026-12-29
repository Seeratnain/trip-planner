// Cities and their places. A city is a data file; adding one adds no code. Any other city still works with places you bring.
import { COVERS } from './covers.js';
import { TRIP_PHOTOS } from './trip-photos.js';
import { CITIES as BASE, KIND, ONE, PHOTOS, small } from '../signs/data.js';
import { PICKED } from '../signs/photos.js';
import { LA_PHOTOS } from './photos.js';
export { KIND, ONE, PHOTOS, small };

const MIDDLE = { goa: [15.4909, 73.8278], 'san-francisco': [37.7793, -122.4193], mumbai: [18.9582, 72.8321], chicago: [41.8756, -87.6244], delhi: [28.6139, 77.209], miami: [25.7743, -80.1937], kolkata: [22.5726, 88.3639], seattle: [47.6038, -122.3301], bengaluru: [12.9767, 77.5901], 'las-vegas': [36.1147, -115.1728], hyderabad: [17.3606, 78.4741], boston: [42.3554, -71.0605], chennai: [13.0837, 80.2702], phoenix: [33.4484, -112.0741], ahmedabad: [23.0216, 72.5797], 'washington-dc': [38.895, -77.0365], chandigarh: [30.7334, 76.7797] };
const INDIA = new Set(['jaipur', 'goa', 'mumbai', 'delhi', 'kolkata', 'bengaluru', 'hyderabad', 'chennai', 'ahmedabad', 'chandigarh']);
export const READY = ['new-york', 'los-angeles', 'jaipur'];
export const CITIES = BASE.map((c) => ({ ...c, name: c.id === 'phoenix' ? 'Phoenix and Tempe' : c.name, lat: c.lat ?? MIDDLE[c.id][0], lng: c.lng ?? MIDDLE[c.id][1], cover: c.id === 'los-angeles' ? PHOTOS.city : c.id === 'new-york' ? TRIP_PHOTOS.ny['new-york:dumbo'] : c.id === 'jaipur' ? TRIP_PHOTOS.jaipur['own:patrika'] : COVERS[c.id] || c.cover, country: INDIA.has(c.id) ? 'India' : 'United States', ready: READY.includes(c.id) }));
/** Our own first six for each city: a spread of kinds, never six museums. */
export const FIRST = {
  'new-york': 'grand-central-terminal central-park katz-s-delicatessen the-high-line tenement-museum village-vanguard',
  jaipur: 'hawa-mahal amber-fort laxmi-misthan-bhandar johari-bazaar nahargarh-fort jantar-mantar',
  'los-angeles': 'griffith-observatory grand-central-market venice-canals the-last-bookstore the-getty-center echo-park-lake',
};
export const LOOKS = [['see', 'See'], ['eat', 'Eat'], ['walk', 'Outdoors'], ['shop', 'Shop'], ['night', 'Night']];
export const look = (p) => KIND[p.type] || 'see';
const got = new Map();
export async function load(id) {
  if (got.has(id)) return got.get(id); let list = [];
  if (READY.includes(id)) { const d = await (await fetch(new URL(`../places/data/${id}.json`, import.meta.url))).json(); list = d.places.map((p) => ({ ...p, zone: d.zone, photo: LA_PHOTOS[p.id] !== undefined ? LA_PHOTOS[p.id] : p.id in PICKED ? PICKED[p.id] : p.photo && p.photo.w >= 1200 ? p.photo : null })); }
  const v = { list, by: new Map(list.map((p) => [p.id, p])) }; got.set(id, v); return v;
}
/** Food, cafes, bars and shops come and go: only those confirmed on their own site are suggested. */
export const shown = (p) => !['food', 'cafe', 'bar', 'shop'].includes(p.type) || Boolean(p.verified);
