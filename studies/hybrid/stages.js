// The planned days, and three sketches so Collect can be judged beside its neighbours. Every time here was worked out by the real planner (plan-build.mjs).
import { PLACES } from '../calm/sample.js';
import p15 from './days-15.json' with { type: 'json' };
import p50 from './days-50.json' with { type: 'json' };
export const planOf = (n) => (n > 24 ? p50 : p15), byId = new Map(PLACES.map((p) => [p.id, p]));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), NAMES = ['Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const clock = (m, short) => `${((Math.floor(m / 60) + 11) % 12) + 1}${short ? '' : `:${String(Math.round(m % 60)).padStart(2, '0')}`} ${m < 720 ? 'am' : 'pm'}`;
export const headline = (pl) => (pl.left.length ? [`${pl.days.length} days.`, `${pl.left.length} place${pl.left.length > 1 ? 's' : ''} left over.`] : [`${pl.days.length} days`, 'that work.']);
/** One day: its name, its hours cut out of the strip, then every place by name. */
export function dayRows(pl, pic) { const a = Math.floor(Math.min(...pl.days.map((d) => d.stops[0].a)) / 60) * 60, z = Math.ceil(Math.max(...pl.days.map((d) => d.stops.at(-1).b)) / 60) * 60, x = (m) => ((m - a) / (z - a)) * 100, ticks = [0, 1, 2, 3].map((i) => a + Math.round(((z - a) / 3) * i / 60) * 60);
  return pl.days.map((d, i) => `<section class="day"><h2>${NAMES[i]}<small>Back about ${clock(d.back)}</small></h2><div class="hours"><b class="track"></b>${d.stops.map((s) => { const p = byId.get(s.id); return `<i data-id="${s.id}" style="left:${x(s.a)}%;width:calc(${x(s.b) - x(s.a)}% - 3px)">${p?.pic ? pic(p, 330) : `<span>${esc(s.name)}</span>`}</i>`; }).join('')}</div><div class="ticks" aria-hidden="true">${ticks.map((t) => `<span>${clock(t, true)}</span>`).join('')}</div><p>${d.stops.map((s, j) => `<span class="nm">${esc(s.name)}${j < d.stops.length - 1 ? ',' : ''}</span>`).join(' ')}</p></section>`).join('') + (pl.left.length ? `<section class="day"><h2>Left over</h2><p>${pl.left.map((id) => esc(byId.get(id).name)).join(', ')}. The days it could go on are already full.</p></section>` : ''); }
export const other = {
  discover: ({ named, pic }) => `<div class="dis">${pic(named('Village Vanguard'), 960)}<div class="lead"><h1>A night in <em>the Village.</em></h1><p>Village Vanguard, Smalls Jazz Club, Comedy Cellar</p></div></div><div data-band="Save all 3"></div>`,
  plan: ({ pic }) => { const [a, b] = headline(p15); return `<div class="lead"><h1>${a} <em>${b}</em></h1></div>${dayRows(p15, pic)}`; },
  explore: ({ pic }) => { const d = p15.days[2], k = d.stops.findIndex((s) => s.name === 'Brooklyn Bridge Park'), s = d.stops[k], was = d.stops[k - 1]; return `<div class="lead now"><p class="clock">${clock(was.b)}</p><h1>Next, <em>${esc(s.name)}.</em></h1><p>Leave now. There about ${clock(s.a)}.</p></div><div class="now-pic">${pic(byId.get(s.id), 960)}</div><div data-band="Open in Google Maps"></div>`; },
};
