// Runs the real planner on the sample trips and keeps only what the landing page shows. node studies/journey/demo/build.mjs
import fs from 'node:fs';
import { arrange, mealtimes, tryOrders } from '../../next/balance.js';
import { createRouter } from '../../next/transit/router.js';
import { gapsOf, ideasFor } from '../../next/discover/ideas.js';
import { lineOf } from '../../next/ways.js';
import la_ from '../../../app/data/la.js';
import { tripOf, told, parts, backAt, five, sure, ride, up, FOOD } from '../days.js';
import { TRIPS } from './trips.js';
/** The front page is approved: its trips keep the place lists of the day they were made, however much the city files grow. */
const MADE = '2026-12-29';

const at = (f) => new URL(f, import.meta.url), START = '2027-01-15', DAY = 1;
export function build(key = 'la') {
  const T = TRIPS[key], la = key === 'la' ? la_ : null; // only Los Angeles has a timetable and station car parks
  const router = !la ? null : createRouter(JSON.parse(fs.readFileSync(at('../../next/transit/la.json')))), list = JSON.parse(fs.readFileSync(at(`../../places/data/${T.city}.json`))).places.filter((p) => !p.added || p.added <= MADE).map((p) => ({ ...p, zone: T.zone, verified: p.verified > MADE ? '' : p.verified })), S = T.state(START);
  const get = (id) => list.find((p) => p.id === id) || S.own.find((p) => p.id === id), make = (s) => mealtimes(tripOf(s, get, T.name, T.hotel, START)), order = (p) => Object.fromEntries(p.days.filter((d) => d.stops.length).map((d) => [d.day, d.stops.map((s) => s.place.id)]));
  let trip = make(S), base = arrange(trip, la, router); S.hold = order(base); trip = make(S); base = arrange(trip, la, router); // as in the app: once a place has its day, that day's own hours count
  const tell = (t, p, d) => { const v = told(t, p, d); return { back: v.home.told, out: v.stops[0].legView.depart, stops: v.stops.map((s) => ({ id: s.place.id, name: s.place.name, a: s.told, b: s.toldEnd, booked: s.place.fixedTime != null, lat: s.place.lat, lng: s.place.lng })), parts: parts(v, true).map((x) => ({ k: x.k, a: Math.round(x.ta ?? x.a), b: Math.round(x.tb ?? x.b), mode: x.l?.chosen.mode, min: x.l ? (sure(x.l.chosen) ? Math.round(x.l.chosen.door ?? x.l.chosen.minutes) : five(x.l.chosen)) : undefined, sure: x.l ? sure(x.l.chosen) : undefined, there: x.there ? true : undefined })) }; };
  const days = [0, 1, 2].map((d) => tell(trip, base, d)), first = told(trip, base, DAY).stops[0].legView;
  const ways = first.options.map((o) => { const s2 = { ...S, hold: order(base), legModes: { [first.key]: o.mode } }, t2 = make(s2), got = tryOrders(t2, { [DAY]: order(base)[DAY] }, null, la, router); const day = got.ok ? got.days[DAY] : null; return { mode: o.mode, min: sure(o) ? Math.round(o.door ?? o.minutes) : five(o), sure: sure(o), park: o.parkMinutes ? Math.round(o.parkMinutes / 5) * 5 : 0, lot: o.lot?.name || '', price: o.lot?.price || '', lines: ride(o)?.trip ? ride(o).trip.legs.filter((l) => l.kind === 'ride').map(lineOf) : [], back: day ? told(t2, { ...base, days: base.days.map((x, i) => (i === DAY ? day : x)) }, DAY).home.told : null, chosen: o.mode === first.chosen.mode, lotAt: o.lot ? [o.lot.lat, o.lot.lng] : null }; });
  const S2 = { ...S, hold: order(base), legModes: T.choose ? { [first.key]: T.choose } : {} }, t2 = make(S2), p2 = arrange(t2, la, router), parked = tell(t2, p2, DAY), carAt = told(t2, p2, DAY).stops.map((s) => s.legView.carAt?.label);
  const gap = gapsOf(p2, t2).find((g) => g.day === DAY && g.before), found = list.filter((p) => !S.saved.includes(p.id) && (!FOOD.includes(p.type) || p.verified)).map((p) => ({ ...p, known: true }));
  const ideas = gap ? ideasFor({ trip: t2, plan: p2, gap, found }, la, router) : [], pick = ideas.find((x) => (T.idea ? x.place.id === T.idea : true));
  const S3 = pick && { ...S2, saved: [...S.saved, pick.place.id], stay: { [pick.place.id]: pick.stay }, after: pick.after != null ? { [pick.place.id]: pick.after } : {}, hold: { ...order(p2), [DAY]: order(p2)[DAY].toSpliced(gap.index, 0, pick.place.id) } }, t3 = S3 && make(S3), p3 = S3 && arrange(t3, la, router);
  return { start: START, day: DAY, days, ways, parked, carAt, gap: gap && { a: up(gap.from), b: Math.round(gap.to), before: gap.before.name }, ideas: ideas.map((x) => ({ id: x.place.id, name: x.place.name, a: x.begin, stay: x.stay, mode: x.way.mode, min: Math.max(5, Math.round(x.way.minutes / 5) * 5) })), filled: p3 && tell(t3, p3, DAY), unplaced: base.unplaced.length };
}
if (process.argv[1]?.endsWith('build.mjs')) for (const key of process.argv[2] ? [process.argv[2]] : Object.keys(TRIPS)) { const d = build(key); fs.writeFileSync(at(`./${TRIPS[key].file}`), JSON.stringify(d)); const t = (m) => `${Math.floor(m / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`; console.log(`\n${key}`); for (const x of [...d.days, d.parked, d.filled]) x && console.log(t(x.out), x.stops.map((s) => `${t(s.a)}-${t(s.b)} ${s.name}`).join(' | '), 'back', t(x.back)); console.log(d.ways, d.carAt, d.gap, d.ideas, d.unplaced); }
