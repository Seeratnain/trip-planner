// The strip: every saved place is a slice of photograph. Before there are days the slices are equal; afterwards each is cut to the time it takes.
import { esc, time } from '../shared/core.js';
import { small, look } from './data.js';

const svg = (d) => `<svg class="ico" viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
export const ICO = {
  car: svg('<path d="M3 11.500 4.700 6.600A1.600 1.600 0 0 1 6.200 5.500h7.600a1.600 1.600 0 0 1 1.500 1.100L17 11.500V15H3Zm.5 0h13M5 15v1.500M15 15v1.500"/>'),
  walk: svg('<path d="M11 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM7 17l2.500-5L8 9.500l1-3 2.500.5 1.500 2.500 2 .5M9.500 12l2.500 1.500.5 3.500M7.500 7.500 5.500 10"/>'),
  ride: svg('<path d="M5.500 4h9v9.500h-9ZM5.500 9.500h9M7 16.500l1.500-3M13 16.500l-1.500-3"/>'), lock: svg('<path d="M4.500 9h11v7.500h-11ZM7 9V6.500a3 3 0 0 1 6 0V9"/>'),
  see: svg('<path d="M3 16.500h14M4.500 16.500V8.500M8.200 16.500V8.500M11.800 16.500V8.500M15.500 16.500V8.500M3 8.500l7-5 7 5Z"/>'), eat: svg('<path d="M6 3v5a2 2 0 0 0 2 2v7M10 3v5a2 2 0 0 1-2 2M8 3v5M14 17V3c-2 1-2.500 4-2.500 8H14"/>'),
  outdoors: svg('<path d="M10 17v-5M10 3 5 12h10ZM4 17h12"/>'), shop: svg('<path d="M4 7h12l-1 10H5ZM7 7a3 3 0 0 1 6 0"/>'), night: svg('<path d="M15.500 12.500A6.500 6.500 0 0 1 7.500 4.500a6.500 6.500 0 1 0 8 8Z"/>'), close: svg('<path d="M5 5l10 10M15 5 5 15"/>'), check: svg('<path d="M4 10.500 8 14.500 16 6"/>'),
};
export const kindIcon = (p) => ICO[{ walk: 'outdoors' }[look(p)] || look(p)];
export const image = (p, w, lazy = true) => `<img src="${esc(small(p.photo.src, w))}" alt="" ${lazy ? 'loading="lazy"' : ''} style="object-position:${p.photo.focus || '50% 50%'}">`;
export const cut = (p, style = '', w = 330) => `<i class="cut ${p.photo ? '' : 'cut--plain'}" data-cut="${esc(p.id)}" style="${style}">${p.photo ? image(p, w, false) : kindIcon(p)}</i>`;
/** Places waiting for days: one equal slice each. */
export const equal = (list) => list.map((p) => cut(p, 'flex:1')).join('');
/** One day, true to the clock between a and b. parts come from days.js. */
export function timed(ps, get, a, b, { w = 330 } = {}) {
  if (!ps.length) return `<i class="open" style="flex:1"></i>`; const out = [], gap = (m, cls = 'open') => m > 0.5 && out.push(`<i class="${cls}" style="flex:${m.toFixed(1)}"></i>`); let at = a;
  for (const x of ps) { const from = Math.max(at, x.a); gap(from - at); if (x.k === 'stop') out.push(cut(get(x.s.place.id) || x.s.place, `flex:${Math.max(1, x.b - from).toFixed(1)}`, w)); else gap(x.b - from, x.k === 'leg' ? 'go' : 'open'); at = Math.max(at, x.b); }
  gap(b - at); return out.join('');
}
/** The hours all days share, so the same width always means the same time. */
export function hoursOf(all) { const ps = all.flat(); return ps.length ? [Math.floor(Math.min(...ps.map((x) => x.a)) / 60) * 60, Math.ceil(Math.max(...ps.map((x) => x.b)) / 60) * 60] : [540, 1320]; }
export const ticks = (a, b, step = 180) => { const out = []; for (let m = Math.ceil(a / step) * step; m < b; m += step) out.push(`<span style="left:${(((m - a) / (b - a)) * 100).toFixed(2)}%">${time(m).replace(':00', '')}</span>`); return `<div class="ticks" aria-hidden="true">${out.join('')}</div>`; };

/** Slices travel from where they were to where they now belong. Only position and scale move. */
export const where = (root) => new Map([...root.querySelectorAll('[data-cut]')].map((e) => [e.dataset.cut, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.bottom > 0 && r.top < innerHeight));
export function carry(from, root, { duration = 0.9, stagger = 0.03 } = {}) {
  if (!window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches || !from.size) return; let k = 0;
  for (const e of root.querySelectorAll('[data-cut]')) { const a = from.get(e.dataset.cut), b = e.getBoundingClientRect(); if (!a || !b.width || b.top > innerHeight || b.bottom < 0) continue; gsap.fromTo(e, { x: a.left - b.left, y: a.top - b.top, scaleX: a.width / b.width, scaleY: a.height / b.height, transformOrigin: '0 0', zIndex: 5 }, { x: 0, y: 0, scaleX: 1, scaleY: 1, duration, delay: Math.min(0.3, k++ * stagger), ease: 'power3.inOut', clearProps: 'transform,zIndex,transformOrigin' }); }
}
