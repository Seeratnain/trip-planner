// The days in these drawings come from the real planner, run once over the 15 and the 50 saved places. Nothing is booked; travel times are estimates. node studies/hybrid/plan-build.mjs
import fs from 'node:fs';
import { arrange, mealtimes } from '../next/balance.js';
import { tripOf, told, up } from '../journey/days.js';
import { TRIPS } from '../journey/demo/trips.js';
import { PLACES } from '../calm/sample.js';
const START = '2027-01-15', N = Number(process.argv[2]), days = Number(process.argv[3]), T = TRIPS.ny, list = JSON.parse(fs.readFileSync(new URL('../places/data/new-york.json', import.meta.url))).places.map((p) => ({ ...p, zone: T.zone })), ids = PLACES.slice(0, N).map((p) => p.id), get = (id) => list.find((p) => p.id === id);
console.log('missing', ids.filter((i) => !get(i)));
const must = N === 15 ? ['katz-s-delicatessen', 'the-high-line', 'grand-central-terminal'] : ['katz-s-delicatessen', 'the-high-line', 'grand-central-terminal', 'central-park', 'village-vanguard'];
const S = { days, made: true, own: [], after: {}, stay: {}, hold: {}, legModes: {}, refused: [], asks: [], city: 'new-york', start: START, hotel: T.hotel, car: false, saved: ids, booked: {}, pin: {}, must: must.map((x) => `new-york:${x}`) };
const t0 = Date.now(), make = () => mealtimes(tripOf(S, get, T.name, T.hotel, START)); let trip = make(), p = arrange(trip, null, null); S.hold = Object.fromEntries(p.days.filter((d) => d.stops.length).map((d) => [d.day, d.stops.map((s) => s.place.id)])); trip = make(); p = arrange(trip, null, null);
const t = (m) => `${Math.floor(m / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`, out = { days: p.days.map((d, i) => { const v = told(trip, p, i); return { back: v.home.told, out: Math.round(v.stops[0]?.legView.depart || 0), stops: v.stops.map((s) => ({ id: s.place.id, name: s.place.name, a: s.told, b: s.toldEnd })) }; }), left: p.unplaced.map((u) => u.place.id) };
for (const d of out.days) console.log(t(d.out), d.stops.map((s) => `${t(s.a)}-${t(s.b)} ${s.name}`).join(' | '), 'back', t(d.back)); console.log('left', p.unplaced.map((u) => [u.place.name, u.reason || u.why]), Date.now() - t0, 'ms'); fs.writeFileSync(new URL(`./days-${N}.json`, import.meta.url), JSON.stringify(out));
