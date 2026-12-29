// What the front page needs: the kept planner result, a small drawn map, and the places in both.
import { load as city } from './data.js';
import { CONCERT } from './sample.js';
import { LA_PHOTOS } from './photos.js';
let kept = null; const json = async (f) => (await fetch(new URL(f, import.meta.url))).json();
export const load = () => (kept ||= Promise.all([json('demo/demo.json'), json('demo/la-map.json'), city('los-angeles')]).then(([demo, geo, la]) => ({ demo, geo, get: (id) => la.by.get(id) || { ...CONCERT, photo: LA_PHOTOS[CONCERT.id] } })));
