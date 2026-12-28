// Small pieces every screen uses: words, the day bar, pictures, the sheet, messages, and painting without flicker.
import { store } from './store.js';
import { esc, time, span, dateText, photoFor } from '../shared/core.js';
import { $, $$, calm, img, nameOf, refocus } from '../shared/kit.js';
export { $, $$, esc, time, span, calm };
export const { state } = store;
export const phone = () => innerWidth < 768;

const svg = (d) => `<svg class="ico" viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
export const ICON = {
  car: svg('<path d="M3 11.500 4.700 6.600A1.600 1.600 0 0 1 6.200 5.500h7.600a1.600 1.600 0 0 1 1.500 1.100L17 11.500V15H3Z"/><path d="M3.500 11.500h13M5 15v1.500M15 15v1.500"/>'),
  bed: svg('<path d="M2.500 4.500v11M2.500 13h15v2.500M17.500 13v-1.500a3 3 0 0 0-3-3H8.500V13"/>'),
  play: svg('<path d="M6 4.200v11.600L15.500 10Z"/>'), pause: svg('<path d="M7 4.500v11M13 4.500v11"/>'),
  close: svg('<path d="m5 5 10 10M15 5 5 15"/>'), grip: svg('<path d="M4 7.500h12M4 12.500h12"/>'), up: svg('<path d="m5 12.500 5-5 5 5"/>'),
};

// ---------- words ----------
export const dayName = (d) => dateText(state.trip, d, { weekday: 'long' });
export const dayDate = (d) => dateText(state.trip, d, { month: 'long', day: 'numeric' });
export const dayShort = (d) => `${dateText(state.trip, d, { weekday: 'short' })} ${dateText(state.trip, d, { day: 'numeric' })}`;
export const dayLong = (d) => `${dayName(d)} ${dateText(state.trip, d, { day: 'numeric' })}`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const r = Math.round;
/** Going back for the car is a ride or a walk first, so its minutes are never called driving. */
const toCar = (o) => { const ride = o.steps.find((s) => s.kind === 'transit'), walk = o.steps.find((s) => s.kind === 'walk'); return ride ? `${ride.lines?.length ? `${list(ride.lines.map((x) => x.id))} ${ride.lines.length > 1 ? 'Lines' : 'Line'}` : 'Transit'} to the car` : r(walk?.minutes || 0) < 1 ? 'Collect the car' : 'Walk to the car'; };
export const wayText = (o, short = false) => (o.mode === 'fetch' ? (short ? `Via the car, ${r(o.minutes)} min` : `${toCar(o)}, then drive. ${r(o.minutes)} min in total`) : `${{ walk: 'Walk', drive: 'Drive', parkride: 'Park and ride' }[o.mode] || nameOf(o)} ${r(o.minutes)} min`);
export const thenText = (o, to) => (o.mode === 'fetch' ? `Then go back to the car for ${to}, ${r(o.minutes)} min in total.` : o.mode === 'transit' ? `Then take ${/^Transit/.test(nameOf(o)) ? 'transit' : `the ${nameOf(o)}`} to ${to}, ${r(o.minutes)} min.` : `Then ${{ walk: 'walk', drive: 'drive', parkride: 'park and ride' }[o.mode]} ${r(o.minutes)} min to ${to}.`);
export const PACE = { easy: 'Easy', steady: 'Steady', full: 'Full' };
export function whyNot(got, id, day) {
  const name = store.wants(id)?.name || 'That place', on = dayName(day), other = got.name !== name;
  return {
    pinned: `${name} is set to ${dayName(store.wants(id)?.day ?? day)}. Change its day to move it.`,
    'closed-day': `${name} is closed on ${on}s.`, 'too-many': `${on} already has ${got.limit} stops, the most a day can hold.`,
    booking: other ? `That would make you late for ${got.name} at ${got.at}.` : `${name} is booked for ${got.at}, so it cannot go there.`,
    closes: other ? `${got.name} would be closed by then. It closes at ${got.at}.` : `${name} closes at ${got.at}, too early for that spot.`,
    'too-long': `${on} would run past ${got.at}.`, error: 'The times could not be worked out. Try again.',
  }[got.reason] || `That does not fit on ${on}.`;
}

// ---------- pictures ----------
/** A photograph that will not load gives way to the place's name, as if there had never been one. */
const broken = new Set(); let missing = 0;
const shot = (p, w) => (broken.has(p.id) ? '' : img(p, w).replace(/^<img/, `<img data-of="${esc(p.id)}"`));
document.addEventListener('error', (e) => { const id = e.target.dataset?.of; if (!id) return; broken.add(id); e.target.closest('.big-photo')?.remove(); clearTimeout(missing); missing = setTimeout(() => dispatchEvent(new Event('photos-missing')), 60); }, true);
export const thumb = (p, n, cls = '') => `<span class="thumb ${cls} ${p.fixedTime != null ? 'thumb--booked' : ''}">${shot(p, 96) || `<b>${n || esc(p.name[0])}</b>`}</span>`;
export const picture = shot;
export const hasPhoto = (p) => Boolean(photoFor(p)) && !broken.has(p.id);

// ---------- the day bar: every segment is a real time ----------
export function bar(d, { cls = '', view = null, ghost = 0, numbers = false } = {}) {
  const t = state.trip, v = view || store.dayView(d), all = t.dayEnd - t.dayStart, x = (m) => (((m - t.dayStart) / all) * 100).toFixed(2);
  const stops = v?.stops || [];
  const seg = stops.map((s, i) => `<i class="${s.place.fixedTime != null ? 'is-booked' : ''}" style="left:${x(s.begin)}%;width:${(((s.end - s.begin) / all) * 100).toFixed(2)}%">${numbers ? i + 1 : ''}</i>`).join('');
  const last = stops.at(-1);
  return `<span class="bar ${cls}" data-bar="${d}">${seg}${ghost ? `<i class="is-ghost" style="left:${Math.min(x(last?.end ?? t.dayStart), 100 - (ghost / all) * 100)}%;width:${((ghost / all) * 100).toFixed(2)}%"></i>` : ''}</span>`;
}

// ---------- painting: only what changed is touched, so scroll, focus and photographs hold still ----------
export function paint(el, html) { if (!el || el.painted === html) return false; const back = refocus(el); el.innerHTML = html; el.painted = html; back(); return true; }

// ---------- one sheet: from the bottom on a phone, from the right on a desk ----------
const sheet = () => $('#sheet');
let after = null, from = null;
export function openSheet(title, html, { cls = '', onClose = null } = {}) {
  const el = sheet(); if (el.open) { const f = after; after = null; f?.(); } else from = document.activeElement;
  el.className = cls; el.innerHTML = `<div class="sheet-head"><h2 id="sheet-title" tabindex="-1">${esc(title)}</h2><button class="icon" data-shut aria-label="Close">${ICON.close}</button></div><div class="sheet-body">${html}</div>`;
  after = onClose; if (!el.open) el.showModal(); $('#sheet-title').focus({ preventScroll: true }); el.scrollTop = 0; return el;
}
export const closeSheet = () => sheet().open && sheet().close();
export function wireSheet() {
  const el = sheet();
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-shut]')) el.close(); });
  el.addEventListener('close', () => { if (el.open) return; const f = after; after = null; f?.(); el.innerHTML = ''; if (from?.isConnected) from.focus({ preventScroll: true }); from = null; });
}

/** When a change leaves the days uneven and the suggestion is out of sight, the message leads to it. */
export function offerTip() {
  const el = $('#toast'); if (el.hidden || !$('[data-run]', el) || $('[data-see]', el)) return; const b = document.createElement('button'); b.dataset.see = ''; b.textContent = 'See suggestion'; el.insertBefore(b, $('[data-run]', el));
  b.onclick = () => { hush(); if (route.name !== 'days') go('#days'); setTimeout(() => $('#tip')?.scrollIntoView({ block: 'center' }), 60); };
}
// ---------- messages, and undo after every change ----------
let gone = 0, undoLast = null;
export function toast(text, { action = '', run = null, stay = false } = {}) {
  const el = $('#toast'); clearTimeout(gone); el.hidden = false; el.innerHTML = `<p>${esc(text)}</p>${action ? `<button data-run>${esc(action)}</button>` : ''}${stay ? `<button class="icon" data-hush aria-label="Dismiss">${ICON.close}</button>` : ''}`;
  $('[data-run]', el)?.addEventListener('click', () => { el.hidden = true; run(); }); $('[data-hush]', el)?.addEventListener('click', () => { el.hidden = true; });
  if (!stay) gone = setTimeout(() => { el.hidden = true; }, 10000);
}
export const hush = () => { $('#toast').hidden = true; };
/** Runs a change; when it holds, says what happened and offers Undo. */
export async function change(run, said) {
  const undo = store.undoPoint(), got = await run(); if (got?.stale || got?.error) return got;
  if (got?.ok !== false) { undoLast = () => { undoLast = null; undo(); hush(); }; toast(typeof said === 'function' ? said() : said, { action: 'Undo', run: () => undoLast?.() }); }
  return got;
}
addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === 'z' && undoLast && !e.target.closest('input, textarea')) { e.preventDefault(); undoLast(); } });

// ---------- where we are ----------
export const route = { name: 'days', day: 0, map: false };
export const go = (hash) => { if (location.hash === hash) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };
export function readRoute() {
  const [name, d, m] = location.hash.replace(/^#/, '').split('/');
  if (name === 'day') Object.assign(route, { name, day: Math.min(Math.max(Number(d) - 1 || 0, 0), (state.trip?.days || 1) - 1), map: m === 'map' });
  else if (name === 'places' || name === 'days') Object.assign(route, { name, map: false }); else return false;
  return true;
}
