// The sample trip coming together, in six steps. Every time on it comes from the planner (demo/build.mjs), never from this file.
import { esc, time, span, directionsUrl } from '../shared/core.js';
import { badge as mark_ } from '../next/ways.js';
import { image, ICO, kindIcon } from './strip.js';

const badge = (l) => `${l.bus ? 'Bus ' : ''}${mark_(l)}`;
export const CAPTIONS = [
  ['Start with what you saved.', 'A screenshot, a caption, a list or a Google Maps link. We read the name and find the place.'],
  ['See what belongs together.', 'Places near each other share a day, so you stop crossing the city twice.'],
  ['Days with real hours in them.', 'Every place takes the time it takes. Your concert stays at 7:30.'],
  ['Every way there, side by side.', null],
  ['A gap, filled.', 'Only places that are open, close by and leave you on time for the concert.'],
  ['Then follow the day.', 'What is next, how to get there, and where you left the car.'],
];
const NAMES = { drive: 'Drive', transit: 'Public transport', parkride: 'Park, then ride' }, BOX = [240, 160], calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const mapUnit = (g, p) => [((p.lng - g.box[1]) / (g.box[3] - g.box[1])) * g.w, ((g.box[2] - p.lat) / (g.box[2] - g.box[0])) * g.h];
/** What choosing park and ride costs, said plainly. */
export function costText(demo) { const d = demo.ways.find((w) => w.mode === 'drive'), p = demo.ways.find((w) => w.mode === 'parkride'), t = demo.ways.find((w) => w.mode === 'transit'); return `Driving is quickest, but ${d.park} minutes of it is parking downtown. Leave the car at ${p.lot.replace(/ station$/, '')}, ${/^free/i.test(p.price) ? 'free at weekends' : p.price}, and you are still home ${span(t.back - p.back)} before the bus.`; }

export function createStage(el, demo, geo, get) {
  const days = ['Friday', 'Saturday', 'Sunday'], ids = demo.days.flatMap((d) => d.stops.map((s) => s.id)), idea = demo.ideas[0], everyone = [...ids, idea.id], dayOf = (id) => demo.days.findIndex((d) => d.stops.some((s) => s.id === id)), first = 'los-angeles:grand-central-market';
  const A = 540, B = 1380, all = new Map(demo.days.flatMap((d) => d.stops).concat(demo.filled.stops).map((s) => [s.id, s]));
  el.innerHTML = `<div class="st-map"><svg viewBox="0 0 ${geo.w} ${geo.h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="sea" d="${geo.coast.replace(/^M-?\d+ \d+/, (m) => `M-40 ${m.split(' ')[1]}`)}L${geo.w} ${geo.h + 40}L-40 ${geo.h + 40}Z"/><path class="roads" d="${geo.roads}"/></svg><svg class="st-lines" aria-hidden="true"></svg></div>
    <div class="st-shot" aria-hidden="true"><b>Sample screenshot</b><span class="shot-pic">${image(get(first), 500)}</span><p>saturday plans: come hungry, share everything<br><mark>Grand Central Market</mark>, downtown LA</p></div>
    <div class="st-found" aria-hidden="true"><b>Grand Central Market</b><span>317 South Broadway, Downtown</span><small>${ICO.check}Saved from your screenshot</small></div>
    <div class="st-rows" aria-hidden="true">${days.map((d, i) => `<div class="st-row" data-row="${i}"><b>${d}</b><span></span><i class="st-band"></i></div>`).join('')}<div class="st-ticks"></div></div><i class="st-head"></i>
    <div class="st-slices" aria-hidden="true">${everyone.map((id) => { const p = get(id); return `<i data-s="${esc(id)}">${p.photo ? image(p, 500, false) : kindIcon(p)}</i>`; }).join('')}</div><div class="st-names" aria-hidden="true"></div><div class="st-panel"></div>`;
  const q = (s) => el.querySelector(s), slice = new Map([...el.querySelectorAll('[data-s]')].map((x) => [x.dataset.s, x])), panel = q('.st-panel'), rowEls = [...el.querySelectorAll('.st-row')], bands = rowEls.map((r) => r.querySelector('.st-band')); let beat = -1, W = 0, H = 0, tl = null;

  // ----- where everything stands in each step -----
  const X = (m) => ((m - A) / (B - A)) * (W - 32) + 16;
  const rowsAt = (b) => { const small = W < 560, h = small ? 44 : 64, top = small ? 38 : 56, gap = small ? 46 : 74; if (b === 2) { const free = Math.max(0, (H - 30 - top - 3 * h - 2 * gap) / 2); return [0, 1, 2].map((i) => [top + free + i * (h + gap), h]); } return [[-140, h], [top, small ? 48 : 72], [-140, h]]; };
  function mapSpots() {
    const s = Math.max(W / geo.w, H / geo.h), ox = (W - geo.w * s) / 2, oy = (H - geo.h * s) / 2, size = W < 560 ? 42 : 60, need = size + 6;
    const q_ = ids.map((id) => { const [x, y] = mapUnit(geo, all.get(id)); return { id, x: x * s + ox, y: y * s + oy, ax: x * s + ox, ay: y * s + oy }; });
    for (let k = 0; k < 160; k++) { for (const a of q_) { a.x += (a.ax - a.x) * 0.02; a.y += (a.ay - a.y) * 0.02; a.x = Math.min(W - size / 2 - 10, Math.max(size / 2 + 10, a.x)); a.y = Math.min(H - size / 2 - 40, Math.max(size / 2 + 40, a.y)); } for (const a of q_) for (const b of q_) { if (a.id >= b.id) continue; const dx = b.x - a.x || 0.1, dy = b.y - a.y || 0.1, px = need - Math.abs(dx), py = need - Math.abs(dy); if (px <= 0 || py <= 0) continue; if (px < py) { a.x -= (Math.sign(dx) * px) / 2; b.x += (Math.sign(dx) * px) / 2; } else { a.y -= (Math.sign(dy) * py) / 2; b.y += (Math.sign(dy) * py) / 2; } } } return { size, list: new Map(q_.map((x) => [x.id, x])) };
  }
  /** id to [x, y, width, height, shown]. */
  function targets(b) {
    const t = new Map(), rest = ids.filter((x) => x !== first); if (b === 0) { const small = W < 560, h = small ? 48 : 72, y = H - h - 16, w = (W - 32) / rest.length; rest.forEach((id, i) => t.set(id, [16 + i * w, y, w - 3, h, 1])); const f = q('.st-found'), box = [f.offsetLeft, f.offsetTop, f.offsetWidth]; const ph = small ? 74 : 150; t.set(first, [box[0], box[1] - ph - 10, Math.min(box[2], ph * 1.5), ph, 1]); }
    else if (b === 1) { const { size, list } = mapSpots(); for (const id of ids) { const p = list.get(id); t.set(id, [p.x - size / 2, p.y - size / 2, size, size, 1]); } }
    else { const rows = rowsAt(b), sat = b >= 4 ? demo.filled : b === 3 ? demo.parked : demo.days[1]; demo.days.forEach((d, i) => { const [y, h] = rows[i]; for (const s of (i === 1 ? sat : d).stops) t.set(s.id, [X(s.a), y, X(s.b) - X(s.a) - 2, h, b === 2 || i === 1 ? 1 : 0]); }); }
    if (!t.has(idea.id)) { const s = demo.filled.stops.find((x) => x.id === idea.id), [y, h] = rowsAt(3)[1]; t.set(idea.id, [X(s.a), y + h + 60, X(s.b) - X(s.a) - 2, h, 0]); } return t;
  }
  const pose = ([x, y, w, h, on]) => { const s = Math.max(w / BOX[0], h / BOX[1]), cw = (BOX[0] - w / s) / 2, ch = (BOX[1] - h / s) / 2; return { x: x - cw * s, y: y - ch * s, scale: s, clipPath: `inset(${ch.toFixed(2)}px ${cw.toFixed(2)}px ${ch.toFixed(2)}px ${cw.toFixed(2)}px)`, autoAlpha: on }; };

  // ----- the words and panels that go with each step -----
  const lines = () => { const svg = q('.st-lines'), { list } = mapSpots(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = demo.days.map((d) => `<polyline points="${d.stops.map((s) => `${list.get(s.id).x},${list.get(s.id).y}`).join(' ')}"/>`).join(''); };
  function names(b) {
    const box = q('.st-names'); if (b === 1) { const { size, list } = mapSpots(); box.innerHTML = `${demo.days.map((d, i) => { const p = d.stops.map((s) => list.get(s.id)).sort((x, y) => x.y - y.y)[0]; return `<b style="left:${Math.min(W - 86, Math.max(10, p.x - size / 2))}px;top:${p.y - size / 2 - 25}px">${days[i]}</b>`; }).join('')}<small>Lines show order, not directions. © OpenStreetMap</small>`; return; }
    box.innerHTML = '';
  }
  function band(i, d) { bands[i].style.background = `linear-gradient(to right, transparent ${X(d.out)}px, var(--free) ${X(d.out)}px, var(--free) ${X(d.back)}px, transparent ${X(d.back)}px)`; }
  function rows(b) {
    const r = rowsAt(b); demo.days.forEach((d, i) => { const now = i === 1 && b >= 4 ? demo.filled : i === 1 && b === 3 ? demo.parked : d, [y, h] = r[i], n = now.stops.length; rowEls[i].querySelector('span').textContent = b >= 3 && b < 5 ? `Back about ${time(now.back)}` : b === 5 ? 'Now 3:20 pm' : W < 560 ? `${n} places, back ${time(now.back)}` : now.stops.map((s) => (s.booked ? 'the concert' : s.name.replace(' of Motion Pictures', ''))).join(', '); rowEls[i].style.transform = `translateY(${y - (W < 560 ? 24 : 32)}px)`; rowEls[i].style.setProperty('--h', `${h}px`); band(i, now); });
    const t = q('.st-ticks'), last = r[b === 2 ? 2 : 1]; t.style.transform = `translateY(${last[0] + last[1] + 4}px)`; t.innerHTML = [600, 840, 1080, 1320].map((m) => `<span style="left:${X(m)}px">${time(m).replace(':00', '')}</span>`).join('');
  }
  const wayRow = (w) => `<li class="${w.mode === 'parkride' ? 'is-on' : ''}"><i class="ln-mark ln-mark--${w.sure ? 'sure' : w.mode === 'drive' ? 'drive' : 'mix'}"></i><span><b>${NAMES[w.mode]}</b><small>${w.mode === 'drive' ? `About ${w.park} min of it to park` : w.mode === 'transit' ? `${w.lines.map(badge).join('')} From the timetable` : `${ICO.car}${esc(w.lot.replace(/ station$/, ''))}, then ${w.lines.map(badge).join('')}`}</small></span><strong>${w.sure ? '' : 'about '}${w.min} min<small>back ${time(w.back)}</small></strong></li>`;
  const broad = demo.filled.stops.find((s) => s.id.endsWith('the-broad')), next = demo.filled.stops[demo.filled.stops.indexOf(broad) + 1];
  const PANEL = [null, null, null,
    () => `<h3>Hotel to Grand Central Market</h3><ul class="st-ways">${demo.ways.map(wayRow).join('')}</ul>`,
    () => `<h3>Free until the concert</h3><ul class="st-ideas">${demo.ideas.slice(0, H < 380 ? 2 : 3).map((x, i) => { const p = get(x.id); return `<li class="${i ? '' : 'is-on'}">${p.photo ? image(p, 330) : `<i class="noph">${kindIcon(p)}</i>`}<span><b>${esc(x.name)}</b><small>${x.mode === 'walk' ? 'Walk' : 'Ride'} about ${x.min} min. Stay ${span(x.stay)}</small></span><strong>${i ? 'Fits' : 'Added'}</strong></li>`; }).join('')}</ul>`,
    () => `<h3>Next, ${esc(next.name)}</h3><p>Walk about 5 min. There ${time(next.a)}.</p><p class="st-car">${ICO.car}Car at ${esc(demo.ways.find((w) => w.mode === 'parkride').lot.replace(/ station$/, ''))}</p><a class="btn btn--line" href="${esc(directionsUrl(broad, next, 'walk'))}" target="_blank" rel="noopener">Open in Google Maps</a>`,
  ];
  function draw(b, instant) {
    W = el.clientWidth; H = el.clientHeight; if (!W) return; el.dataset.beat = b; const t = targets(b), go = window.gsap && !instant && !calm(); names(b); if (b === 1) lines(); if (b >= 2) rows(b); const top = rowsAt(3)[1]; panel.style.top = `${top[0] + top[1] + 34}px`; panel.innerHTML = PANEL[b]?.() || '';
    const head = q('.st-head'); head.style.top = `${top[0] - 6}px`; head.style.height = `${top[1] + 12}px`;
    tl?.kill(); if (go) { tl = gsap.timeline({ defaults: { ease: 'power3.inOut', duration: b === 0 ? 0.7 : 0.85 } }); [...t].forEach(([id, v], i) => tl.to(slice.get(id), pose(v), Math.min(0.24, i * 0.025))); if (b === 5) tl.fromTo(head, { x: X(demo.filled.out), autoAlpha: 1 }, { x: X(broad.b), duration: 1.2 }, 0); else tl.set(head, { autoAlpha: 0 }, 0); if (panel.innerHTML) tl.from(panel.querySelectorAll('h3, li, p, a'), { autoAlpha: 0, y: 10, duration: 0.35, stagger: 0.06, ease: 'power2.out' }, 0.35); }
    else { for (const [id, v] of t) { const p = pose(v), s = slice.get(id).style; s.transform = `translate(${p.x}px, ${p.y}px) scale(${p.scale})`; s.clipPath = p.clipPath; s.opacity = p.autoAlpha; s.visibility = p.autoAlpha ? 'visible' : 'hidden'; if (window.gsap) gsap.set(slice.get(id), p); } const on = b === 5; head.style.transform = `translateX(${X(broad.b)}px)`; if (window.gsap) gsap.set(head, { x: X(broad.b), autoAlpha: on ? 1 : 0 }); else { head.style.opacity = on ? 1 : 0; } }
  }
  const api = { go(b, instant = false) { if (b === beat && !instant) return; beat = b; draw(b, instant); }, redraw: () => beat >= 0 && draw(beat, true) }; new ResizeObserver(() => { if (el.clientWidth !== W || el.clientHeight !== H) api.redraw(); }).observe(el); return api;
}
