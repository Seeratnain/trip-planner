import la from '../data/la.js';
export { la };
export const EPS = 1e-6;
export function rng(seed) { seed = Math.imul(seed ^ 0x9e3779b9, 2654435761) >>> 0; return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
export function randomTrip(seed, n, days, over = {}) {
  const r = rng(seed); const pick = (a) => a[Math.floor(r() * a.length)];
  return { hotel: { name: 'Hotel', lat: 33.95 + r() * 0.15, lng: -118.45 + r() * 0.2 }, startDate: '2027-03-0' + (1 + Math.floor(r() * 7)),
    days, hasCar: r() < 0.8, dayStart: 540, dayEnd: 1320, legModes: {}, lots: [], style: r() < 0.5 ? 'less' : 'fastest',
    places: Array.from({ length: n }, (_, i) => {
      const open = r() < 0.4 ? pick([540, 600, 660]) : null;
      // Half the places sit near a rail station, so train and park-and-ride logic is exercised.
      const st = r() < 0.5 ? pick(Object.values(la.stations)) : null;
      return { id: 'p' + i, name: 'P' + i, lat: st ? st[0] + r() * 0.008 - 0.004 : 33.93 + r() * 0.2, lng: st ? st[1] + r() * 0.008 - 0.004 : -118.5 + r() * 0.3, priority: pick(['must', 'want', 'maybe']), duration: pick([30, 45, 60, 90]),
        open, close: open ? pick([1020, 1080, 1260]) : null, closedDays: r() < 0.2 ? [Math.floor(r() * 7)] : [], fixedTime: null, day: null, parking: pick(['easy', 'normal', 'hard']) };
    }), ...over };
}
// Replays a day from scratch and returns every broken rule.
export function audit(trip, d) {
  const bad = []; if (!d.stops.length) return bad;
  let at = 'home', car = trip.hasCar ? 'home' : null, t = trip.dayStart;
  for (const leg of [...d.stops, d.home]) {
    if (leg.from.id !== at) bad.push('starts from wrong place');
    if (leg.depart < t - EPS) bad.push('leaves before previous visit ends');
    let pos = at;
    for (const s of leg.option.steps) {
      if (s.kind === 'park') continue;
      if (s.from.id !== pos) bad.push(`step jumps from ${pos} to ${s.from.id}`);
      if (s.kind === 'drive') { if (car !== pos) bad.push(`drives from ${pos} but car is at ${car}`); car = s.to.id; }
      pos = s.to.id;
    }
    const target = leg.place ? leg.place.id : 'home';
    if (pos !== target) bad.push('does not reach destination');
    if ((leg.option.car?.id ?? null) !== car) bad.push('car label is wrong');
    if (Math.abs(leg.depart + leg.option.minutes - leg.arrive) > 1e-3) bad.push('arrival time does not add up');
    if (leg.place) {
      const p = leg.place;
      if (leg.begin < leg.arrive - 1e-3) bad.push('visit begins before arrival');
      if (p.open != null && leg.begin < p.open) bad.push('before opening');
      if (p.close != null && leg.end > p.close) bad.push('after closing');
      if (p.fixedTime != null && leg.begin !== p.fixedTime) bad.push('missed fixed time');
      if (p.closedDays.includes(d.weekday)) bad.push('closed that day');
      if (p.day != null && p.day !== d.day) bad.push('wrong pinned day');
      t = leg.end;
    } else if (leg.arrive > trip.dayEnd + EPS) bad.push('back too late');
    at = target;
  }
  if (car !== null && car !== 'home') bad.push('car left out overnight');
  return bad;
}
