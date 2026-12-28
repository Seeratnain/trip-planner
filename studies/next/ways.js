// How each way of travelling is said and drawn. Exact times come only from a timetable; everything else says "about".
import { esc, time, span } from '../shared/core.js';
import { into } from '../shared/kit.js';
import { fareFor } from './transit/router.js';

const r = Math.round, svg = (d) => `<svg class="ico" viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
export const WAY_ICON = {
  walk: svg('<circle cx="11" cy="3.500" r="1.500"/><path d="M7 17l2.500-5L8 9.500l1-3 2.500.5 1.500 2.500 2 .5M9.500 12l2.500 1.500.5 3.500M7.500 7.500 5.500 10"/>'),
  car: svg('<path d="M3 11.500 4.700 6.600A1.600 1.600 0 0 1 6.200 5.500h7.600a1.600 1.600 0 0 1 1.500 1.100L17 11.500V15H3Z"/><path d="M3.500 11.500h13M5 15v1.500M15 15v1.500"/>'),
};
/** Adds the timetable back to the plain view of a day: lines, stops and exact times. */
export function enrich(v, raw) {
  if (!v?.home || !raw) return v;
  const fix = (view, option) => option.steps.forEach((s, i) => { const t = s.transit; if (t?.kind !== 'timetable' || !view.steps[i]) return; const rides = t.legs.filter((l) => l.kind === 'ride'); Object.assign(view.steps[i], { trip: t, rough: false, board: t.board, alight: t.alight, lines: rides.map(lineOf) }); view.guess = false; });
  // A timetabled journey starts when you leave for it, not when you are first free.
  const door = (view, option, asked) => { const t = option.startAt ?? asked, first = option.steps[0]?.transit; view.startAt = t; if (first?.kind === 'timetable') { const spare = Math.max(0, first.leave - t); view.door = option.minutes - spare; view.leave = first.leave; } };
  const leg = (l, src) => { fix(l.chosen, src.option); door(l.chosen, src.option, l.depart); for (const o of l.options) { const match = src.all.find((x) => x.mode === o.mode); if (match) { fix(o, match); door(o, match, l.depart); } } };
  v.stops.forEach((s, i) => leg(s.legView, raw.stops[i])); leg(v.home.legView, raw.home);
  const one = v.stops[0]?.legView; if (one?.chosen.leave > one?.depart) v.depart = one.depart = one.chosen.leave; return v;
}
export const lineOf = (l) => ({ id: l.line.replace(/^Metro\s+|\s+Line$/g, ''), color: l.color ? `#${l.color}` : '', bus: l.type === 3 });
const light = (hex) => { const n = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]; };
export const inkOn = (hex) => (hex && (1.05 / (light(hex) + 0.05)) >= 4.5 ? '#FFFFFF' : '#10312E');
export const badge = (l) => (l.bus || !l.color ? `<b class="ln ln--bus">${esc(l.id)}</b>` : `<b class="ln" style="--l:${l.color};--on:${inkOn(l.color)}">${esc(l.id)}</b>`);
const rideOf = (o) => o.steps.find((s) => s.kind === 'transit');
const names = (s) => (s?.lines?.length ? s.lines.map((l) => `${l.bus ? 'bus ' : ''}${l.id}${l.bus ? '' : ' Line'}`).join(', then ') : 'public transport');
/** For the narrow lane beside a visit. */
export const mins = (o) => r(o.door ?? o.minutes);
/** 48 min, but 4 h 55 min. */
export const long = (m) => (m < 100 ? `${r(m)} min` : span(r(m)));
const tight = (m) => (m < 100 ? r(m) : `${Math.floor(r(m) / 60)}h ${String(r(m) % 60).padStart(2, '0')}`);
/** Said wherever a bus or train time is only our guess, so it never reads like a departure we have looked up. */
export const UNSURE = '<b class="ln ln--unsure">Estimate</b>';
export const timetabled = (o) => o.steps.filter((s) => s.kind === 'transit').every((s) => s.trip || s.transit?.kind === 'timetable');
export function laneLabel(o) { const m = tight(mins(o)); const s = rideOf(o), b = s?.lines?.length ? (s.lines.length > 2 ? `${badge(s.lines[0])}<small>+${s.lines.length - 1}</small>` : s.lines.map(badge).join('')) : ''; return { walk: `Walk ${m}`, drive: `Drive ${m}`, transit: s?.trip ? `${b || 'Ride'} ${m}` : `${UNSURE}~${m}`, parkride: `${WAY_ICON.car}${b} ${m}`, fetch: `${WAY_ICON.car} ${m}` }[o.mode]; }
/** One line of words with its badge. l: the leg, for the exact leaving time. */
export function wayHtml(o, l) {
  const s = rideOf(o), b = (s?.lines || []).map(badge).join(' '), exact = s?.trip, m = long(mins(o));
  if (o.mode === 'walk') return `${WAY_ICON.walk}<span>Walk about ${m}</span>`; if (o.mode === 'drive') return `${WAY_ICON.car}<span>Drive about ${m}</span>`;
  if (o.mode === 'transit') return exact ? `${b}<span>${m}, leave ${time(o.leave ?? l.depart)}</span>` : `${UNSURE}<span>Public transport, roughly ${m}. No timetable</span>`;
  if (o.mode === 'parkride') return `${WAY_ICON.car}<span>Park at ${esc(shortLot(o.lot))}, then</span>${b || UNSURE}<span>about ${m}</span>`;
  const walk = o.steps.find((x) => x.kind === 'walk'); return s ? `${b || UNSURE}<span>${b ? '' : 'Ride '}to the car, then drive. About ${m}</span>` : r(walk?.minutes || 0) < 1 ? `${WAY_ICON.car}<span>Collect the car, drive about ${m}</span>` : `${WAY_ICON.walk}<span>Walk to the car, then drive. About ${m}</span>`;
}
export const shortLot = (lot) => lot.name.replace(/ station$/i, '');
export const wayPlain = (o, l) => wayHtml(o, l).replace(/<svg.*?<\/svg>/g, '').replace(/<b class="ln ln--bus">/g, ' Bus ').replace(/<b[^>]*>/g, ' ').replace(/<\/b>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
export function thenText(o, to) { const m = long(mins(o)), s = rideOf(o); return { walk: `Then walk about ${m} to ${to}.`, drive: `Then drive about ${m} to ${to}.`, transit: `Then take ${names(s)} to ${to}, ${s?.trip ? '' : 'roughly '}${m}${s?.trip ? '' : ' (estimate, no timetable)'}.`, parkride: `Then park at ${o.lot ? shortLot(o.lot) : 'a station'} and ride to ${to}, about ${m}.`, fetch: `Then go back to the car for ${to}, about ${m} in total.` }[o.mode]; }
export const wayName = (o) => ({ walk: 'Walk', drive: 'Drive', fetch: 'Go back for the car', parkride: 'Park and ride', transit: 'Public transport' })[o.mode];
/** Strokes down the side of a journey: dots walk, dashes drive, a double line is a bus, a solid coloured line is a train, and an open space is a wait. */
export function strokes(o) {
  const out = []; for (const s of o.steps) { if (s.kind === 'park') continue; if (!s.trip) { if (s.minutes >= 0.5) out.push([{ walk: 'walk', drive: 'drive', transit: 'guess' }[s.kind], s.minutes]); continue; }
    let t = s.trip.leave; for (const l of s.trip.legs) { if (l.kind === 'walk') { if (l.minutes) out.push(['walk', l.minutes]); t += l.minutes; } else { if (l.depart - t >= 1) out.push(['wait', l.depart - t]); out.push([l.type === 3 ? 'bus' : 'train', l.arrive - l.depart, l.color]); t = l.arrive; } } }
  return `<span class="strokes" aria-hidden="true">${out.map(([k, m, c]) => `<i class="st st--${k}" style="flex:${Math.max(1, m).toFixed(0)}${c && k === 'train' ? `;--l:#${c}` : ''}"></i>`).join('')}</span>`;
}
/** A timetabled journey, step by step, waits included. */
export function journey(o, l) {
  const rows = []; let t = o.startAt ?? l.depart; const put = (m, html, k = 'walk', c = '') => rows.push(`<li class="jr"><time>${time(m)}</time><i class="st st--${k}" ${c ? `style="--l:#${c}"` : ''}></i><span>${html}</span></li>`), hotel = (p) => (p.id === 'home' ? (p.stand ? 'the city centre' : 'the hotel') : into(p.name));
  for (const s of o.steps) {
    if (s.kind === 'drive') { put(t, `Drive about ${r(s.minutes)} min to ${esc(s.toName)}`, 'drive'); t += s.minutes; } else if (s.kind === 'park') { put(t, `Allow about ${r(s.minutes)} min to park`, 'wait'); t += s.minutes; } else if (s.kind === 'walk') { if (r(s.minutes) > 0) put(t, `Walk about ${r(s.minutes)} min to ${esc(s.toName)}`); t += s.minutes; }
    else if (!s.trip) { put(t, `${UNSURE} Public transport, roughly ${long(s.minutes)}. Check departures in Google Maps`, 'guess'); t += s.minutes; }
    else { t = Math.max(t, s.trip.leave); s.trip.legs.forEach((g, i, all) => { if (g.kind === 'walk') { if (g.minutes > 0) put(t, `Walk about ${g.minutes} min to ${esc(i === all.length - 1 ? hotel(s.to) : g.to)}`); t += g.minutes; return; } if (g.depart - t >= 1) put(t, `Wait ${r(g.depart - t)} min at ${esc(g.from)}`, 'wait'); put(g.depart, `Board ${badge(lineOf(g))} towards ${esc(g.towards)}. ${g.stops} ${g.stops === 1 ? 'stop' : 'stops'}`, g.type === 3 ? 'bus' : 'train', g.color); t = g.arrive; put(t, `Get off at ${esc(g.to)}`, 'wait'); }); }
  }
  put(t, `Arrive at ${esc(hotel(l.to))}`, 'end'); return `<ol class="journey">${rows.join('')}</ol>`;
}
const ridesIn = (v) => [...v.stops.map((s) => s.legView), v.home.legView].flatMap((l) => l.chosen.steps.flatMap((s) => (s.trip ? s.trip.legs.filter((g) => g.kind === 'ride').map((g) => g.depart) : s.kind === 'transit' ? [null] : [])));
/** Fares for one person: {total, all}. all is false when part of the travel has no known fare. */
export function dayFare(v, info) { const list = v?.home ? ridesIn(v) : [], known = list.filter((x) => x != null); if (!list.length) return null; if (!info?.policy || !known.length) return { total: null }; return { total: fareFor(known, info.policy), all: known.length === list.length }; }
export const legFare = (o, info) => { const s = rideOf(o); if (!s) return ''; const f = s.trip && info?.policy ? fareFor(s.trip.legs.filter((g) => g.kind === 'ride').map((g) => g.depart), info.policy) : null; return f == null ? 'Fare not known.' : `Fare $${f.toFixed(2)} each.`; };
export function sourceText(o, info, dayWord) { const s = rideOf(o); if (!s) return 'Walking and driving times are estimates, not live traffic.'; if (!s.trip) return 'No timetable for this stretch. The time is an estimate: check it in Google Maps.'; const by = info?.feeds[0]?.agency.split(' - ')[0] || 'operator', end = info?.feeds.map((f) => f.end).sort()[0]; return s.trip.assumed ? `From the usual ${dayWord} ${by} timetable. The timetable for this date is not published yet.` : `From the ${by} timetable${end ? `, valid to ${new Date(Date.UTC(+end.slice(0, 4), +end.slice(4, 6) - 1, +end.slice(6))).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}` : ''}. Not live.`; }
