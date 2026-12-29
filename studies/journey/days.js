// A trip as the planner wants it, and a planned day as every screen tells it. No page, no storage: the tests and the sample use this too.
import { time, dayView } from '../shared/core.js';
import { enrich } from '../next/ways.js';
import { readHours } from '../next/discover/hours.js';

export const FOOD = ['food', 'cafe', 'bar', 'shop'];
/** Areas where finding a space takes longest. */
const TIGHT = new Set(['Downtown', 'Little Tokyo', 'Hollywood', 'Santa Monica', 'Griffith Park', 'Venice']);
export const ride = (o) => o.steps.find((s) => s.kind === 'transit');
/** True only for a journey read from a timetable. */
export const sure = (o) => o.mode === 'transit' && Boolean(ride(o)?.trip);
export const five = (o) => Math.max(5, Math.round((o.door ?? o.minutes) / 5) * 5);
export const up = (m) => Math.ceil((Math.round(m) - 0.001) / 5) * 5;

/** Sunset on that date in the place's own clock, to a few minutes. */
export function sunset(p, date) {
  const d = new Date(`${date}T12:00:00Z`), n = Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1, B = (2 * Math.PI * (n - 81)) / 364, R = Math.PI / 180, off = /GMT([+-])(\d+)(?::(\d+))?/.exec(new Intl.DateTimeFormat('en-US', { timeZone: p.zone, timeZoneName: 'longOffset' }).format(d)), hours = off ? Number(`${off[1]}1`) * (Number(off[2]) + Number(off[3] || 0) / 60) : 0;
  const half = Math.acos(Math.min(1, Math.max(-1, -Math.tan(p.lat * R) * Math.tan(23.44 * R * Math.sin(B))))) / R; return Math.round(720 - 4 * (p.lng - 15 * hours) - (9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)) + half * 4);
}

/** Hours that hold on every day of the trip the place is open, so moving a visit cannot land it before the doors do. */
export function hoursAcross(p, start, days, only = null) {
  if (p.given) return { known: p.given.open != null, open: p.given.open ?? null, close: p.given.close ?? null, closedDays: p.given.closedDays || [] };
  const week = readHours(p.hours); if (!week) return { known: false, open: null, close: null, closedDays: [] };
  const first = start ? new Date(`${start}T12:00:00`).getDay() : 0, n = start ? Math.min(7, days) : 7;
  if (start && only != null && week[(first + only) % 7] !== 'closed') { const x = week[(first + only) % 7]; return { known: true, open: x.open, close: x.close, closedDays: week.flatMap((y, i) => (y === 'closed' ? [i] : [])) }; } // its day is settled, so that day's own hours count
  const on = Array.from({ length: n }, (_, i) => week[(first + i) % 7]).filter((d) => d && d !== 'closed'), use = on.length ? on : week.filter((d) => d !== 'closed');
  const open = Math.max(...use.map((d) => d.open)), close = Math.min(...use.map((d) => d.close));
  return { known: true, ...(open < close - 30 ? { open, close } : { open: use[0].open, close: use[0].close }), closedDays: week.flatMap((d, i) => (d === 'closed' ? [i] : [])) };
}
/** S: what the traveller chose. get: id to place. */
export function tripOf(S, get, name, home, start) {
  const days = S.days || 3, on = (id) => { const d = Object.entries(S.hold || {}).find(([, l]) => l.includes(id))?.[0] ?? S.pin[id]; return d == null ? null : Number(d); }, places = S.saved.map(get).filter(Boolean).map((p) => {
    const h = hoursAcross(p, S.start, days, on(p.id)), dusk = p.tags?.includes('sunset') && p.zone && S.sunset !== false ? up(sunset(p, S.start || start) - 60) : null, booked = S.booked[p.id] ?? null, after = S.after[p.id] ?? (booked != null ? null : p.type === 'food' ? 690 : dusk != null && (h.close == null || h.close - (S.stay[p.id] || p.stay || 60) >= dusk) ? dusk : null);
    return { id: p.id, name: p.name, address: p.address || '', lat: p.lat, lng: p.lng, type: p.type, priority: p.priority || 'want', duration: S.stay[p.id] || p.stay || 60, open: h.open, close: h.close, closedDays: S.start ? h.closedDays : [], fixedTime: booked, day: S.pin[p.id] ?? null, parking: p.parking || (TIGHT.has(p.area) ? 'hard' : 'normal'), link: '', ...(after != null ? { after } : {}) };
  });
  return { leaveCar: true, lots: [], byHand: {}, placed: {}, dismissed: [], dayStart: 540, dayEnd: 1350, style: 'fastest', pace: 'steady', name, hotel: home, startDate: S.start || start, days, hasCar: S.car, places, hold: S.hold, legModes: S.legModes, refused: S.refused };
}
/** One day with its timetable, on one clock: estimates are told in fives, and a visit plus the journey after it always reaches the next arrival. Bookings and timetables keep their own minutes. */
export function told(trip, plan, d) {
  const v = enrich(dayView({ trip, plan }, d), plan?.days[d]); if (!v?.home) return v;
  for (const s of v.stops) { const l = s.legView, wait = s.begin - l.arrive; if (wait >= 15 && !l.chosen.steps.some((x) => x.kind === 'drive' || x.trip)) { l.depart += wait; l.arrive += wait; } }
  let end = null; for (const s of v.stops) { const c = s.legView.chosen, by = end == null || sure(c) ? 0 : end + five(c); s.told = s.place.fixedTime != null ? s.begin : Math.max(up(s.begin), by); s.toldEnd = end = s.told + Math.round(s.end - s.begin); }
  const h = v.home.legView.chosen; v.home.told = Math.max(up(v.home.arrive), sure(h) ? 0 : up(end + five(h))); return v;
}
/** What fills a day, in order: {k: 'leg' | 'stop' | 'free', a, b}. Without a hotel the day starts and ends at a place. */
export function parts(v, hotel) {
  const out = []; let at = null;
  v.stops.forEach((s, i) => { const l = s.legView;
    if (i || hotel) { const from = l.chosen.leave ?? l.depart; if (at != null && from - at >= 45) out.push({ k: 'free', a: at, b: from, ta: v.stops[i - 1].toldEnd, i }); out.push({ k: 'leg', a: Math.max(from, at ?? 0), b: l.arrive, l, i }); if (s.begin - l.arrive >= 45) out.push({ k: 'free', a: l.arrive, b: s.begin, ta: up(l.arrive), tb: s.told, i, there: s }); }
    out.push({ k: 'stop', a: s.begin, b: s.end, ta: s.told, tb: s.toldEnd, s, i }); at = s.end; });
  if (hotel) { const l = v.home.legView; out.push({ k: 'leg', a: l.chosen.leave ?? l.depart, b: v.home.arrive, l, i: v.stops.length }); }
  out.forEach((x, i) => { if (x.k !== 'leg') return; if (sure(x.l.chosen)) x.off = time(ride(x.l.chosen).trip.leave); else if (out[i - 1]?.k !== 'stop') { const next = out[i + 1], to = next?.k === 'stop' ? next.ta : up(x.b); x.off = time(to - five(x.l.chosen)); } if (out[i - 1]?.k === 'free') out[i - 1].off = x.off; });
  // What the clock says at each end: the same rounded times the plan shows.
  out.forEach((x, i) => { if (x.k === 'stop') { x.t0 = x.ta; x.t1 = x.tb; } else if (x.k === 'leg') { const next = out[i + 1]; x.t1 = next ? next.ta : v.home.told; x.t0 = sure(x.l.chosen) ? x.a : out[i - 1]?.k === 'stop' ? out[i - 1].tb : x.t1 - five(x.l.chosen); } });
  out.forEach((x, i) => { if (x.k === 'free') { x.t0 = x.ta; x.t1 = x.tb ?? out[i + 1].t0; } });
  return out;
}
export const clock = (x, m) => Math.round(x.t0 + Math.min(1, Math.max(0, (m - x.a) / Math.max(1, x.b - x.a))) * (x.t1 - x.t0));
export const backAt = (v, hotel) => (hotel ? v.home.told : v.stops.at(-1).toldEnd);
