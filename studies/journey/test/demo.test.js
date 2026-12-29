// The front page's demo must be what the planner really does, not a story about it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
const at = (p) => new URL(p, import.meta.url), demo = JSON.parse(readFileSync(at('../demo/demo.json')));
test('the demo matches the planner', { skip: existsSync(at('../../next/transit/la.json')) ? false : 'needs the LA timetable' }, async () => {
  const { build } = await import('../demo/build.mjs'); assert.deepEqual(JSON.parse(JSON.stringify(await build())), demo);
});
test('the three palettes change colours and nothing else', () => {
  const css = readFileSync(at('../style.css'), 'utf8'), pick = (re) => [...css.match(re)[1].matchAll(/(--[a-z-]+):/g)].map((m) => m[1]), root = pick(/:root \{([^}]+)\}/), blue = pick(/\[data-colours="blue"\] \{([^}]+)\}/), green = pick(/\[data-colours="green"\] \{([^}]+)\}/);
  assert.deepEqual(blue, green); assert.ok(blue.every((t) => root.includes(t)));
});
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('text is readable in all three palettes', () => {
  const css = readFileSync(at('../style.css'), 'utf8'), read = (re) => Object.fromEntries([...css.match(re)[1].matchAll(/--([a-z-]+): (#[0-9A-F]{6})/g)].map((m) => [m[1], m[2]])), base = read(/:root \{([^}]+)\}/);
  for (const re of [/:root \{([^}]+)\}/, /\[data-colours="blue"\] \{([^}]+)\}/, /\[data-colours="green"\] \{([^}]+)\}/]) { const t = { ...base, ...read(re) }; for (const [a, b] of [['ink', 'bg'], ['muted', 'bg'], ['muted', 'surface'], ['ink', 'free'], ['on-brand', 'brand'], ['on-saved', 'saved'], ['brand-muted', 'brand'], ['on-act-b', 'act-b'], ['on-act', 'act']]) assert.ok(ratio(t[a], t[b]) >= 4.5, `${a} on ${b}: ${ratio(t[a], t[b]).toFixed(2)}`); }
});
test('the clock never runs backwards and agrees with the plan', { skip: !existsSync(at('../../next/transit/la.json')) }, async () => {
  const { parts, clock } = await import('../days.js'), leg = (m) => ({ chosen: { mode: 'drive', minutes: m, door: m, steps: [] }, depart: 600, arrive: 600 + m });
  const v = { stops: [{ legView: leg(23), begin: 623, end: 683, told: 625, toldEnd: 685, place: { id: 'a' } }], home: { legView: { ...leg(17), depart: 683 }, arrive: 700, told: 705 } }, ps = parts(v, true); let last = 0;
  for (const p of ps) for (const m of [p.a, (p.a + p.b) / 2, p.b]) { const c = clock(p, m); assert.ok(c >= last, `${p.k} ${c} after ${last}`); last = c; } assert.equal(clock(ps[1], ps[1].a), 625); assert.equal(last, 705);
});

test('sunset is right to a few minutes', async () => {
  const { sunset } = await import('../days.js'); for (const [zone, lat, lng, date, want] of [['America/Los_Angeles', 34.05, -118.24, '2027-01-15', 17 * 60 + 8], ['America/New_York', 40.71, -74, '2027-06-21', 20 * 60 + 31], ['Asia/Kolkata', 26.92, 75.8, '2027-01-15', 17 * 60 + 54]]) assert.ok(Math.abs(sunset({ zone, lat, lng }, date) - want) <= 8, `${zone} ${sunset({ zone, lat, lng }, date)}`);
});
test('a place with a settled day uses the hours of that day', async () => {
  const { hoursAcross } = await import('../days.js'), p = { hours: 'Th 11:00-20:00; Fr 11:00-17:00; Sa 10:00-18:00' }; // Friday to Sunday
  assert.equal(hoursAcross(p, '2027-01-15', 3).close, 17 * 60); assert.equal(hoursAcross(p, '2027-01-15', 3, 1).close, 18 * 60); assert.equal(hoursAcross(p, '2027-01-15', 3, 0).close, 17 * 60);
});
test('a car left at the hotel is not fetched in the middle of the day at any price', async () => {
  const { timedTravel } = await import('../../next/transit/travel.js'), at = (id, lat, lng) => ({ id, name: id, lat, lng, parking: 'normal' }), a = at('a', 34.0545, -118.2505), b = at('b', 34.0555, -118.2495), home = { id: 'home', name: 'Hotel', lat: 33.987, lng: -118.4725 };
  const trip = { places: [a, b], hotel: home, style: 'fastest', startDate: '2027-01-15', lots: [] }, modes = (more) => timedTravel({ ...trip, ...more }, null, null)(0).options(a, b, home, 900, 5).map((o) => o.mode);
  assert.ok(!modes({ leaveCar: true }).includes('fetch')); assert.ok(modes({ leaveCar: true }).includes('walk')); assert.deepEqual(modes({ leaveCar: true }), modes({}).filter((m) => m !== 'fetch'));
});
test('every checked place stands in the neighbourhood it names', () => {
  for (const c of ['new-york', 'los-angeles', 'jaipur']) { const list = JSON.parse(readFileSync(at(`../../places/data/${c}.json`))).places, by = Map.groupBy(list, (p) => p.area), mid = (l, k) => l.map((p) => p[k]).sort((x, y) => x - y)[l.length >> 1];
    for (const [area, l] of by) if (l.length > 2) for (const p of l) { const d = 111 * Math.hypot(p.lat - mid(l, 'lat'), (p.lng - mid(l, 'lng')) * Math.cos((p.lat * Math.PI) / 180)); assert.ok(d < 2.5, `${p.name} is ${d.toFixed(1)} km from ${area}`); } }
});
test('the front page says only what the plan says', async () => {
  const src = readFileSync(at('../front-stage.js'), 'utf8'), body = src.slice(src.indexOf('export function captions'), src.indexOf('export function createShow')).replace('export ', ''), { time } = await import('../../shared/core.js');
  const says = new Function('time', `${body.replace(/\/\*\*[^]*$/, '')}; return captions;`)(time)(demo), drive = demo.ways.find((w) => w.mode === 'drive');
  assert.equal(says.length, 6); assert.ok(says[2][1].includes(time(demo.days[1].stops.find((s) => s.booked).a))); assert.ok(says[3][1].includes(`${drive.park} of its ${drive.min} minutes`)); assert.ok(demo.ways.every((w) => w.min >= drive.min), 'driving really is quickest');
  assert.doesNotMatch(src.replace(/^\/\/.*$/gm, ''), /\d{1,2}:\d{2} ?(am|pm)/, 'no time is typed by hand');
});
test('front page text is readable on every step', () => {
  const css = readFileSync(at('../front.css'), 'utf8'), t = Object.fromEntries([...css.match(/:root \{([^}]+)\}/)[1].matchAll(/--([a-z-]+): (#[0-9A-F]{6})/g)].map((m) => [m[1], m[2]]));
  for (const s of ['st-save', 'st-map', 'st-days', 'st-ways', 'st-gap', 'st-next', 'st-you']) for (const ink of ['#171711', t.quiet]) assert.ok(ratio(ink, t[s]) >= 4.5, `${ink} on ${s}`); assert.ok(ratio('#F5C94B', t.slab) >= 4.5); assert.ok(ratio(t['on-slab'], t.slab) >= 4.5);
});
