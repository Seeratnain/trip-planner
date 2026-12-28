// Cities, their places, and how each kind looks. A city is a data file: adding one adds no code.
import example from '../../app/data/example.js';
import { PHOTOS, photoFor } from '../shared/photos.js';
import { kindOf } from '../next/discover/types.js';
import { hoursFor, readHours } from '../next/discover/hours.js';
import { PICKED, COVERS } from './photos.js';

export const KIND = { museum: 'see', gallery: 'see', sight: 'see', view: 'see', show: 'night', food: 'eat', cafe: 'eat', area: 'walk', park: 'walk', shop: 'shop', bar: 'night', other: 'see' };
export const LOOKS = [['see', 'See'], ['eat', 'Eat'], ['walk', 'Walk'], ['shop', 'Shop'], ['night', 'Night']];
export const ONE = { museum: 'Museum', gallery: 'Gallery', sight: 'Sight', view: 'View', show: 'Show', food: 'Restaurant', cafe: 'Cafe', area: 'Neighbourhood', park: 'Outdoors', shop: 'Shop', bar: 'Bar', other: 'Place' };
export const CITIES = [['new-york', 'New York', 40.7484, -73.9857], ['jaipur', 'Jaipur', 26.9196, 75.788], ['los-angeles', 'Los Angeles', 34.0537, -118.2428], ['goa', 'Goa'], ['san-francisco', 'San Francisco'], ['mumbai', 'Mumbai'], ['chicago', 'Chicago'], ['delhi', 'Delhi'], ['miami', 'Miami'], ['kolkata', 'Kolkata'], ['seattle', 'Seattle'], ['bengaluru', 'Bengaluru'], ['las-vegas', 'Las Vegas'], ['hyderabad', 'Hyderabad'], ['boston', 'Boston'], ['chennai', 'Chennai'], ['phoenix', 'Phoenix'], ['ahmedabad', 'Ahmedabad'], ['washington-dc', 'Washington DC'], ['chandigarh', 'Chandigarh']].map(([id, name, lat, lng]) => ({ id, name, lat, lng, cover: COVERS[id] || null }));
const READY = new Set(['new-york', 'jaipur']);
export const SECTIONS = {
  'new-york': [
    ['Start here', 'grand-central-terminal katz-s-delicatessen village-vanguard central-park the-metropolitan-museum-of-art the-high-line'],
    ['Lower East Side and Chinatown', 'museum-at-eldridge-street russ-daughters-cafe attaboy tenement-museum chinatown dhamaka essex-market'],
    ['The Village and Chelsea', 'joe-s-pizza greenwich-village smalls-jazz-club whitney-museum-of-american-art little-island caffe-reggio via-carota chelsea-market'],
    ['Over the water', 'statue-of-liberty lucali devocion brooklyn-bridge brooklyn-bridge-park domino-park dumbo green-wood-cemetery'],
    ['Midtown', 'moma new-york-public-library joe-s-pizza'], ['Less obvious', 'the-morgan-library-and-museum levain-bakery roosevelt-island-tramway the-met-cloisters new-york-transit-museum the-noguchi-museum jackson-heights governors-island'],
  ],
  jaipur: [['Start here', 'hawa-mahal laxmi-misthan-bhandar johari-bazaar city-palace amber-fort bar-palladio'], ['Forts and views', 'nahargarh-fort rawat-mishthan-bhandar jal-mahal jaigarh-fort jantar-mantar'], ['Less obvious', 'albert-hall-museum birla-mandir central-park galta-ji panna-meena-ka-kund anokhi-museum-of-hand-printing']],
  'los-angeles': [['Start here', 'ex1 ex4 ex5 ex2 ex7 ex6'], ['More of the city', 'ex3 ex8 ex9 ex10']],
};
const got = new Map();
export async function load(id) {
  if (got.has(id)) return got.get(id); let list = [], built = '';
  if (READY.has(id)) { const d = await (await fetch(new URL(`../places/data/${id}.json`, import.meta.url))).json(); built = d.built; list = d.places.map((p) => ({ ...p, photo: p.id in PICKED ? PICKED[p.id] : p.photo && p.photo.w >= 1200 ? p.photo : null })); }
  else if (id === 'los-angeles') list = example('2027-01-08').places.filter((p) => p.fixedTime == null).map((p) => ({ ...p, type: kindOf(p), area: '', stay: p.duration, tags: [], note: '', hours: '', given: { open: p.open, close: p.close, closedDays: p.closedDays }, photo: photoFor(p) || null, sources: [], verified: '' }));
  got.set(id, { built, list, by: new Map(list.map((p) => [p.id, p])) }); return got.get(id);
}
export const inWall = (city, id) => id.replace(`${city}:`, '');
/** Food, cafes, bars and shops come and go: only those confirmed on their own site are shown. */
export const shown = (p) => !['food', 'cafe', 'bar', 'shop'].includes(p.type) || Boolean(p.verified) || !p.id.includes(':');
export const hoursOn = (p, weekday) => (p.given ? { known: p.given.open != null, ...p.given } : hoursFor(p.hours, weekday));
export const week = (p) => readHours(p.hours);
export { PHOTOS };
export const small = (src, w = 500) => src.replace(/\/960px-/, `/${w}px-`);
