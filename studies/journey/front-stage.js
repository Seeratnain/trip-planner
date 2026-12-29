// The front page's one moving picture. The hero photograph and nine slices are the same ten elements from first paint to the invitation.
// Every time shown comes from the planner (demo/demo.json). Nothing here invents one.
import { esc, time, span } from '../shared/core.js';
import { badge as lineName } from '../next/ways.js';
import { small } from './data.js';
import { image, ICO, kindIcon } from './strip.js';
import { mapUnit } from './stage.js';

const COUNT = ['No', 'One', 'Two', 'Three'];
/** The journey to an idea, in words. */
const going = (x) => ({ walk: `${x.min} minute walk`, drive: `${x.min} minute drive`, fetch: `${x.min} minutes away by car`, transit: `${x.min} minutes by public transport` })[x.mode];
const chosenOf = (T, demo) => T.choose || demo.ways.find((w) => w.chosen).mode, ideaOf = (demo) => { const had = new Set(demo.parked.stops.map((s) => s.id)), s = demo.filled.stops.find((x) => !had.has(x.id)); return demo.ideas.find((x) => x.id === s.id); };
const DAYS = ['Friday', 'Saturday', 'Sunday'], A = 540, B = 1365, lerp = (a, b, p) => a + (b - a) * p, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2), hour = (m) => time(m).replace(':00', '');
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const badge = (l) => `${l.bus ? 'Bus ' : ''}${lineName(l)}`, lotName = (w) => w.lot.replace(/ station$/, '');
/** Heading and line for each step. Numbers are filled from the plan. */
export function captions(demo, T) {
  const drive = demo.ways.find((w) => w.mode === 'drive'), booked = demo.days[1].stops.find((s) => s.booked), idea = ideaOf(demo), quick = [...demo.ways].sort((a, b) => a.min - b.min), said = T.booked[0].toUpperCase() + T.booked.slice(1);
  const by = { drive: 'Driving', transit: 'Public transport', walk: 'Walking' }[quick[0].mode], more = drive?.park >= 10 && quick[0] === drive ? `You choose. Driving is quickest, but ${drive.park} of its ${drive.min} minutes is parking.` : `You choose. ${by} is quicker here, by about ${quick[1].min - quick[0].min} minutes.`;
  return [
    ['Start with what you’ve saved.', 'Screenshots, captions, lists or Google Maps links.'],
    ['Nearby places share a day.', 'So you cross the city less.'],
    ['Days cut to real hours.', `${said} stays at ${time(booked.a)}. Everything else fits around it.`],
    [`${COUNT[demo.ways.length]} ways there, side by side.`, more],
    [`Fill the gap before ${T.booked}.`, `${idea.name} is ${idea.mode === 'transit' || idea.mode === 'fetch' ? '' : 'a '}${going(idea)}, and it fits.`],
    ['Know what’s next.', T.state('2027-01-15').car ? 'Where to go, when to arrive and where the car is.' : 'Where to go, when to arrive and how to get there.'],
  ];
}

/** el is the pinned screen. hero is 'split' or 'photo'. words() gives the height the hero's words take, for phones. */
export function createShow(el, { demo, geo, get, T, hero, words = () => 0 }) {
  const HERO_ID = T.hero, MARKET = T.lead, MODE = chosenOf(T, demo);
  const ids = demo.days.flatMap((d) => d.stops.map((s) => s.id)), order = [HERO_ID, ...ids.filter((x) => x !== HERO_ID)], idea = ideaOf(demo), ideaPlace = get(idea.id);
  const spot = new Map(demo.days.flatMap((d) => d.stops).map((s) => [s.id, s])), way = (m) => demo.ways.find((w) => w.mode === m), broad = demo.filled.stops[demo.filled.stops.findIndex((s) => s.id === idea.id) - 1], longest = (l) => l.filter((p) => p.k === 'free').sort((a, b) => b.b - b.a - (a.b - a.a))[0], free = longest(demo.parked.parts), next = demo.filled.stops[demo.filled.stops.indexOf(broad) + 1], leave = Math.max(broad.b, next.a - idea.min), same = new Set(demo.ways.map((w) => w.back)).size === 1, topMin = Math.max(...demo.ways.map((w) => w.min));
  const BOX = (id) => (id === HERO_ID ? [1920, 1078] : id === MARKET ? [960, 640] : [480, 320]), big = innerWidth >= 1000;
  const pic = (id) => { const p = get(id), [w, h] = BOX(id); return `<i data-s="${esc(id)}" style="width:${w}px;height:${h}px"><img src="${esc(small(p.photo.src, id === HERO_ID ? (big ? 1920 : 1280) : id === MARKET ? 960 : big ? 960 : 500))}" alt="" style="object-position:${p.photo.focus || '50% 50%'}" ${id === HERO_ID ? 'fetchpriority="high"' : ''}></i>`; };
  el.innerHTML = `<div class="fr-map" aria-hidden="true"><svg><g><path class="sea" fill-rule="evenodd" d="${geo.sea || `${geo.coast.replace(/^M-?\d+ \d+/, (m) => `M-900 ${m.split(' ')[1]}`)}L${geo.w} ${geo.h + 900}L-900 ${geo.h + 900}Z`}"/><path class="roads" d="${geo.roads}"/></g></svg><svg class="fr-lines"></svg><div class="fr-tags"></div><small>Lines show order, not directions. © OpenStreetMap</small></div>
    <p class="fr-yours" aria-hidden="true">Your places go here</p><div class="fr-slots" data-import-slot aria-hidden="true">${order.map(() => '<i></i>').join('')}</div>
    <div class="fr-rows" aria-hidden="true">${DAYS.map((d) => `<div class="fr-row"><p><b>${d}</b><span></span></p><i class="fr-band"></i></div>`).join('')}<div class="fr-ticks"></div><div class="fr-gap"></div></div>
    <div class="fr-slices" aria-hidden="true">${[...order, idea.id].map(pic).join('')}</div><i class="fr-now" aria-hidden="true"></i><div class="fr-more"></div>`;
  const q = (s) => el.querySelector(s), slice = new Map([...el.querySelectorAll('[data-s]')].map((x) => [x.dataset.s, x])), more = q('.fr-more'), rows = [...el.querySelectorAll('.fr-row')], now = q('.fr-now');
  let W = 0, H = 0, L = 0, CW = 0, wide = true, L_ = null, state = null, shown = '', tl = null;

  // ----- measures -----
  const X = (m) => L + ((m - A) / (B - A)) * CW;
  function measure() {
    W = el.clientWidth; H = el.clientHeight; wide = W >= 900; const pad = wide ? 56 : W >= 600 ? 32 : 20; CW = Math.min(W - 2 * pad, 1600); L = (W - CW) / 2; el.style.setProperty('--l', `${L}px`);
    const caps = [...(el.parentElement.querySelectorAll('.fr-says li') || [])], foot = (i) => { const c = caps.find((x) => Number(x.dataset.i) === i) || caps[0]; return c ? c.offsetTop + c.offsetHeight : 150; }, all = caps.length === 6, under = (l) => Math.max(...(all ? l : [Number(caps[0]?.dataset.i ?? 0)]).map(foot));
    const label = wide ? 34 : 26, satTop = under([3, 4, 5]) + (wide ? 26 : 16) + label, satH = wide ? clamp(H * 0.2, 96, 200) : clamp(H * 0.115, 64, 130), dayTop = under([2]) + (wide ? 24 : 18), gap = wide ? 16 : 14, dayH = clamp((H - dayTop - 40 - 3 * label - 2 * gap) / 3, 56, wide || W >= 600 ? 170 : 104), used = 3 * (label + dayH) + 2 * gap, dayAt = dayTop + (wide ? Math.max(0, H - dayTop - 44 - used) : Math.max(0, (H - dayTop - 40 - used) / 3));
    L_ = { label, satTop, satH, dayH, days: [0, 1, 2].map((i) => dayAt + label + i * (label + dayH + gap)), more: satTop + satH + (wide ? 44 : 34), strip: wide ? clamp(H * 0.16, 90, 144) : 64, foot };
  }
  const equal = (y, h, gap = 3) => order.map((id, i) => [id, [i * (W / 10), y, W / 10 - gap, h, 1]]);
  function heroAt() {
    const t = new Map(), rest = order.slice(1);
    if (hero === 'split' && wide) { const w = Math.round(W * 0.52), h = clamp(H * 0.147, 84, 132), k = (W - w - 3) / 9; t.set(HERO_ID, [0, 0, w, H, 1, 0.22, 0.5]); rest.forEach((id, i) => t.set(id, [w + 3 + i * k, H - h, k - (i < 8 ? 3 : 0), h, 1])); }
    else if (wide) { const h = clamp(H * 0.107, 64, 96); t.set(HERO_ID, [0, 0, W, H - h, 1, 0.5, 0.42]); rest.forEach((id, i) => t.set(id, [i * (W / 9), H - h, W / 9 + 0.5, h, 1])); }
    else { const h = H < 600 ? 44 : 57, used = words(), y = hero === 'split' ? Math.min(used, H - h - 110) : 0, ph = Math.max(110, (hero === 'split' ? H - y : H - used) - h - (hero === 'split' ? 3 : 0)); t.set(HERO_ID, [0, y, W, ph, 1, hero === 'split' ? 0.3 : 0.28, 0.4]); rest.forEach((id, i) => t.set(id, [i * (W / 9), H - h, W / 9 - (hero === 'split' && i < 8 ? 3 : -0.5), h, 1])); }
    return t;
  }
  /** Photographs sit on their place; where they would pile up they step aside and a short line leads back to the point. */
  function mapAt() {
    const pts = ids.map((id) => [id, ...mapUnit(geo, spot.get(id))]), size = wide ? clamp(H * (geo.tight ? 0.078 : 0.098), geo.tight ? 56 : 68, geo.tight ? 72 : 88) : geo.tight ? 38 : 44, need = size + (wide ? 8 : 5); let s, ox, oy, box;
    if (wide) { s = Math.max(H / geo.h, (W * 0.84) / geo.w); ox = W - geo.w * s + (geo.w * s - W * 0.84) * 0.1; oy = (H - geo.h * s) / 2; box = [L, 40, W - 24, H - 60];
      if (geo.sea) { const xs = pts.map((p) => p[1]), ys = pts.map((p) => p[2]), mid = (l) => (Math.max(...l) + Math.min(...l)) / 2, tall = Math.max(...ys) - Math.min(...ys), broadly = Math.max(...xs) - Math.min(...xs); s = Math.max(H / geo.h, W / geo.w, Math.min((H * 0.66) / tall, (W * 0.5) / broadly)); ox = clamp(W * 0.63 - mid(xs) * s, W - geo.w * s, 0); oy = clamp(H * 0.5 - mid(ys) * s, H - geo.h * s, 0); } }
    else { const xs = pts.map((p) => p[1]), ys = pts.map((p) => p[2]), y0 = L_.foot(1) + 26, y1 = Math.max(y0 + 190, H - 214); s = Math.min((W - 100) / (Math.max(...xs) - Math.min(...xs)), (y1 - y0 - 70) / (Math.max(...ys) - Math.min(...ys))); ox = W / 2 - (s * (Math.max(...xs) + Math.min(...xs))) / 2; oy = (y0 + y1) / 2 - (s * (Math.max(...ys) + Math.min(...ys))) / 2; box = [6, y0 + 22, W - 6, y1]; }
    const list = pts.map(([id, x, y]) => ({ id, x: x * s + ox, y: y * s + oy, ax: x * s + ox, ay: y * s + oy })), cap = wide ? [L + 440, L_.foot(1) + 16 + size / 2 + 26] : null;
    for (let k = 0; k < 220; k++) {
      for (const a of list) { a.x += (a.ax - a.x) * 0.02; a.y += (a.ay - a.y) * 0.02; }
      for (const a of list) for (const b of list) { if (a.id >= b.id) continue; const ox_ = b.ax - a.ax, oy_ = b.ay - a.ay, dx = b.x - a.x, dy = b.y - a.y; if (Math.abs(dx) >= need || Math.abs(dy) >= need) continue; /* They part along the way they really lie, so no photograph changes sides with its neighbour. */ if (Math.abs(ox_) > Math.abs(oy_)) { const g = Math.sign(ox_) || 1, k = (need - dx * g) / 2; a.x -= g * k; b.x += g * k; } else { const g = Math.sign(oy_) || 1, k = (need - dy * g) / 2; a.y -= g * k; b.y += g * k; } }
      for (const a of list) { a.x = clamp(a.x, box[0] + size / 2, box[2] - size / 2); a.y = clamp(a.y, box[1] + size / 2, box[3] - size / 2); if (cap && a.x - size / 2 < cap[0] && a.y < cap[1]) a.y = cap[1]; }
    }
    return { s, ox, oy, size, by: new Map(list.map((a) => [a.id, a])) };
  }
  function shotAt() { const f = L_.foot(0), strip = L_.strip; if (wide) { const w = Math.min(CW * 0.56, 900), y = 72, h = Math.max(150, H - strip - y - 176); return [L + CW - w, y, w, h]; } const y = f + 18; return [0, y, W, Math.max(120, H - y - strip - 158)]; }
  /** Where each photograph is in a step: [x, y, width, height, opacity, crop x, crop y]. */
  function stepAt(b) {
    const t = new Map();
    if (b === 0) { for (const [id, v] of equal(H - L_.strip, L_.strip)) t.set(id, v); t.set(MARKET, [...shotAt(), 1]); }
    else if (b === 1) { const m = mapAt(); for (const [id, a] of m.by) t.set(id, [a.x - m.size / 2, a.y - m.size / 2, m.size, m.size, 1]); }
    else demo.days.forEach((d, i) => { const day = i === 1 && b >= 4 ? demo.filled : i === 1 && b === 3 ? demo.parked : d, y = b === 2 ? L_.days[i] : i === 1 ? L_.satTop : i ? H + 40 : -L_.satH - 80, h = b === 2 ? L_.dayH : L_.satH; for (const s of day.stops) t.set(s.id, [X(s.a), y, X(s.b) - X(s.a) - 2, h, b > 2 && i !== 1 ? 0 : b === 5 && s.b <= broad.b ? 0.55 : 1, s.id === idea.id ? 0.04 : 0.5]); });
    if (!t.has(idea.id)) { const s = demo.filled.stops.find((x) => x.id === idea.id); t.set(idea.id, [X(s.a), L_.satTop + L_.satH + 60, X(s.b) - X(s.a) - 2, L_.satH, 0, 0.04]); } return t;
  }
  function closeAt() {
    const c = el.parentElement.querySelector('.fr-close'), foot = c ? c.offsetTop + c.offsetHeight : H * 0.42, h = wide ? clamp(H * 0.15, 72, 132) : clamp(H * 0.1, 48, 90), link = wide ? 72 : 56, base = clamp(H - foot - h - link - (wide ? 110 : 60), 60, wide ? 190 : W >= 600 ? 260 : 190), y = foot + Math.max(wide ? 56 : 40, (H - foot - h - link - base) * 0.6); return { slots: [y, h], drop: [H - base, base] };
  }
  const place = (id, [x, y, w, h, on, fx = 0.5, fy = 0.5]) => { const [bw, bh] = BOX(id), s = Math.max(w / bw, h / bh), cw = bw - w / s, ch = bh - h / s, px = (n) => `${Math.max(0, n).toFixed(2)}px`; return { x: x - cw * fx * s, y: y - ch * fy * s, scale: s, clipPath: `inset(${px(ch * fy)} ${px(cw * (1 - fx))} ${px(ch * (1 - fy))} ${px(cw * fx)})`, autoAlpha: on }; };
  const mix = (a, b, p) => { const f = (v) => [...v, 0.5, 0.5].slice(0, 7), x = f(a), y = f(b); return x.map((n, i) => lerp(n, y[i], p)); };
  function put(id, v, instant) { const s = slice.get(id), p = place(id, v); if (window.gsap) { if (instant) { gsap.killTweensOf(s); gsap.set(s, p); } else gsap.to(s, { ...p, duration: 0.3, ease: 'power2.out', overwrite: true }); } else { s.style.transform = `translate(${p.x}px, ${p.y}px) scale(${p.scale})`; s.style.clipPath = p.clipPath; s.style.opacity = p.autoAlpha; s.style.visibility = p.autoAlpha ? 'visible' : 'hidden'; } }

  // ----- what stands around the photographs -----
  function drawMap() {
    const m = mapAt(), svg = q('.fr-map svg'), tags = []; svg.querySelector('g').setAttribute('transform', `translate(${m.ox} ${m.oy}) scale(${m.s})`); const far = [...m.by.values()].filter((a) => Math.hypot(a.x - a.ax, a.y - a.ay) > m.size * 0.5);
    q('.fr-lines').innerHTML = `${demo.days.map((d) => `<polyline points="${d.stops.map((s) => `${m.by.get(s.id).x},${m.by.get(s.id).y}`).join(' ')}"/>`).join('')}${far.map((a) => `<line x1="${a.x}" y1="${a.y}" x2="${a.ax}" y2="${a.ay}"/><circle cx="${a.ax}" cy="${a.ay}" r="${wide ? 4 : 3}"/>`).join('')}`;
    const tw = wide ? 92 : 72, th = wide ? 26 : 20, half = m.size / 2, taken = [...m.by.values()].map((a) => [a.x - half, a.y - half, a.x + half, a.y + half]), hits = (r, day) => [...m.by.values()].filter((a) => !demo.days[day].stops.some((s) => s.id === a.id)).map((a) => [a.x - half - 18, a.y - half - 18, a.x + half + 18, a.y + half + 18]).concat(taken, taken).reduce((n, t) => n + Math.max(0, Math.min(r[2], t[2]) - Math.max(r[0], t[0])) * Math.max(0, Math.min(r[3], t[3]) - Math.max(r[1], t[1])), 0);
    // A day's name stands above or below one of its photographs, wherever it covers nothing.
    demo.days.forEach((d, i) => { const at = d.stops.map((s) => m.by.get(s.id)).sort((x, y) => x.y - y.y), tries = [...at.map((p) => [p.x, p.y - half - th - 2]), ...at.map((p) => [p.x, p.y + half + 2])].map(([x, y]) => { const l = clamp(x - half, 6, W - tw - 6); return [l, y, l + tw, y + th]; }), r = tries.reduce((b, t) => (hits(t, i) < hits(b, i) - 1 ? t : b)); taken.push(r); tags.push(`<b style="left:${r[0]}px;top:${r[1]}px">${DAYS[i]}</b>`); }); q('.fr-tags').innerHTML = tags.join('');
  }
  const short = (s) => (s.booked ? T.booked : s.name.replace(' of Motion Pictures', ''));
  function drawRows(b) {
    demo.days.forEach((d, i) => { const day = i === 1 && b >= 4 ? demo.filled : i === 1 && b === 3 ? demo.parked : d, y = b === 2 ? L_.days[i] : L_.satTop, h = b === 2 ? L_.dayH : L_.satH, r = rows[i], band = r.lastElementChild; r.classList.toggle('off', b > 2 && i !== 1); r.style.transform = `translateY(${y - L_.label}px)`; r.style.setProperty('--label', `${L_.label}px`); band.style.height = `${h}px`; band.style.left = `${X(day.out)}px`; band.style.right = `${W - X(day.back)}px`; r.querySelector('span').textContent = b === 2 && wide ? `${day.stops.map(short).join(', ')}. Back ${time(day.back)}` : b === 5 ? 'On the day' : `Back ${b > 2 ? 'at the hotel ' : ''}about ${time(day.back)}`; });
    const y = b === 2 ? L_.days[2] + L_.dayH : L_.satTop + L_.satH, t = q('.fr-ticks'); t.style.transform = `translateY(${y + 5}px)`; t.innerHTML = [600, 840, 1080, 1320].map((m) => `<span style="left:${X(m)}px">${hour(m)}</span>`).join('');
    const g = q('.fr-gap'), f = b === 4 ? longest(demo.filled.parts) : free; g.style.left = `${X(f.a) + 10}px`; g.style.width = `${X(f.b) - X(f.a) - 20}px`; g.style.top = `${L_.satTop}px`; g.style.height = `${L_.satH}px`; g.innerHTML = b === 3 ? `${wide ? '' : `<span>${span(free.b - free.a)}<br>free</span>`}<span>${wide ? 'Free ' : ''}${wide ? `${time(free.a)} to ${time(free.b)}` : ''}</span>` : b === 4 && wide ? `<span>Still free ${span(f.b - f.a)}</span>` : '';
  }
  const bar = (w) => { const p = (n) => `${((n / Math.max(60, topMin + 1)) * 100).toFixed(2)}%`; return `<i class="bar-line" style="width:${p(w.min)}"><i style="flex:${w.min - w.park}"></i>${w.park ? `<i class="hatch" style="flex:${w.park}">${w.park >= 20 || wide ? `<span>${w.park} min${w.park >= 20 ? ' parking' : ''}</span>` : ''}</i>` : ''}</i>`; };
  const NAME = { drive: 'Drive', parkride: 'Park, then ride', transit: 'Public transport', walk: 'Walk' }, first = demo.parked.stops[0], leadName = T.leadName || first.name, car = demo.carAt[demo.parked.stops.findIndex((s) => s.id === broad.id)];
  const detail = (w) => (w.mode === 'drive' ? (T.city === 'los-angeles' ? 'Park downtown, near the market' : `Park near ${esc(first.name)}`) : w.mode === 'walk' ? 'On foot all the way' : !w.sure && w.mode === 'transit' ? 'An estimate. No timetable here yet' : w.mode === 'parkride' ? `${/^free/i.test(w.price) ? 'Free weekend parking' : esc(w.price)} at ${esc(lotName(w))}, then ${w.lines.map(badge).join('')} train` : `${w.lines.map(badge).join('')}, from the timetable`);
  const MORE = [
    () => `<div class="fr-shot"><p>${esc(T.saw[0])}<mark>${esc(T.saw[1])}</mark>${esc(T.saw[2])}</p><small>${ICO.check}Found in a sample screenshot</small></div>`,
    () => (`<ul class="fr-list">${demo.days.map((d, i) => `<li><b>${DAYS[i]}</b><span>${esc(d.stops.map(short).join(', '))}</span></li>`).join('')}<li class="note">Lines show order, not directions. © OpenStreetMap</li></ul>`),
    () => '',
    () => `<h3>From the hotel to ${esc(leadName)}</h3><ul class="fr-ways">${['drive', 'parkride', 'transit', 'walk'].map(way).filter(Boolean).map((w) => `<li class="${w.mode === MODE ? 'is-on' : ''}"><p><b>${NAME[w.mode]}${w.mode === MODE ? ' <em>Chosen here</em>' : ''}</b><small>${detail(w)}</small></p>${bar(w)}<strong>${w.sure ? '' : '<small>about </small>'}${w.min} min</strong>${same ? '' : `<small class="ends">Hotel by ${time(w.back)}</small>`}</li>`).join('')}</ul>`,
    () => `<div class="fr-idea"><span class="pic">${image(ideaPlace, 960, false)}</span><div><b>${esc(idea.name)}</b><p>${idea.mode === 'walk' ? `${idea.min} min walk` : `About ${going(idea)}`}. Stay ${span(idea.stay)}.</p><p>${((l) => `${esc(l.join(' and '))} also fit${l.length > 1 ? '' : 's'}`)(demo.ideas.filter((x) => x.id !== idea.id).slice(0, 2).map((x) => x.name))}.</p></div></div>`,
    () => { const n = next; return `<div class="fr-next"><time>${time(leave)}</time><div><b>Next, ${esc(n.name)}</b><p>${{ walk: 'Walk', drive: 'Drive', fetch: 'Drive', transit: 'Ride' }[idea.mode]} about ${idea.min} min. There ${time(n.a)}.</p></div>${car ? `<p class="fr-car">${ICO.car}<span>Car ${/station$/.test(car) ? 'at' : 'near'} ${esc(car.replace(/ station$/, ''))}</span></p>` : ''}</div>`; },
  ];
  function drawMore(b, go) { more.innerHTML = b < 0 ? '' : MORE[b](); if (b === 0) { const [x, y, w, h] = shotAt(); more.style.cssText = wide ? `left:${x}px;width:${w}px;top:${y + h + 16}px` : `left:${L}px;width:${CW}px;top:${y + h + 12}px`; } else if (b === 1 && wide) more.style.cssText = `right:${L}px;bottom:28px`; else more.style.cssText = `left:${L}px;width:${CW}px;top:${b === 1 ? H - 204 : L_.more}px;${b > 2 ? `height:${H - L_.more - (wide ? 32 : 14)}px` : ''}`; if (go && b >= 0) { const parts = more.querySelectorAll('.fr-shot > *, .fr-list li, .fr-ways li, .fr-idea > *, .fr-next > *'); if (parts.length) tl.from(parts, { autoAlpha: 0, y: 14, duration: 0.35, stagger: 0.07, ease: 'power2.out' }, 0.55); const bars = more.querySelectorAll('.bar-line'); if (bars.length) tl.from(bars, { scaleX: 0, duration: 0.6, stagger: 0.07, ease: 'power3.out' }, 0.6); } }
  const label = (s) => { if (s === shown) return; shown = s; el.parentElement.dataset.step = s; el.parentElement.classList.toggle('is-close', s === 'c1' || s === 'c2'); el.parentElement.querySelectorAll('.fr-says li').forEach((x) => x.classList.toggle('is-on', `s${x.dataset.i}` === s)); };

  function step(b, instant) {
    const go = window.gsap && !instant && !calm(), t = stepAt(b); label(`s${b}`); tl?.kill(); tl = go ? gsap.timeline() : null; if (b === 1) drawMap(); if (b >= 2) drawRows(b);
    if (go) [...t].forEach(([id, v], i) => tl.to(slice.get(id), { ...place(id, v), duration: 0.8, ease: 'power3.inOut', overwrite: 'auto' }, Math.min(0.05 * 4, i * 0.02))); else for (const [id, v] of t) put(id, v, true);
    drawMore(b, go); now.style.top = `${L_.satTop - 8}px`; now.style.height = `${L_.satH + 16}px`; if (window.gsap) { if (b === 5 && go) tl.fromTo(now, { x: X(demo.filled.out), autoAlpha: 1 }, { x: X(leave), duration: 1.2, ease: 'power3.inOut' }, 0); else gsap.set(now, { x: X(leave), autoAlpha: b === 5 ? 1 : 0 }); } else { now.style.transform = `translateX(${X(leave)}px)`; now.style.opacity = b === 5 ? 1 : 0; now.style.visibility = 'visible'; }
  }
  function scrub(kind, p, instant, fresh, by = 0) {
    tl?.kill(); tl = null; if (window.gsap) gsap.set(now, { autoAlpha: 0 }); else now.style.opacity = 0;
    if (kind === 'hero') { // The words leave first and the photograph takes their room; only then does it shrink into the strip.
      const from = wide ? 0.58 : hero === 'photo' ? 0.72 : clamp((p * words()) / H / (by || 1), 0.55, 0.75), e = ease(clamp((p - from) / (1 - from), 0, 1)), a = heroAt(), z = new Map(equal(H - L_.strip, L_.strip)), pic = a.get(HERO_ID); z.set(MARKET, [...shotAt(), 1]); const upper = lerp(0, H - L_.strip, e), gone = hero === 'split' ? e > 0 : wide ? H - clamp(H * 0.107, 64, 96) - by * H < 36 : H - 57 - by * H < 20; label(upper > L_.foot(0) + 12 && gone ? 's0' : e > 0 ? 'h1' : 'h0'); if (more.innerHTML) drawMore(-1);
      if (!wide) { if (hero === 'split') { const low = pic[1] + pic[3]; pic[1] = Math.max(0, pic[1] - by * H); pic[3] = low - pic[1]; } else pic[3] += (H - (H < 600 ? 44 : 57) - pic[3]) * clamp(by / 0.3, 0, 1); }
      for (const id of order) put(id, mix(a.get(id), z.get(id), e), instant || (!e && fresh)); put(idea.id, [W / 2, H + 80, 60, 60, 0], true); return; }
    const c = closeAt(), home = new Map(equal(...c.slots)), slots = q('.fr-slots'), join = ease(clamp(p / 0.5, 0, 1)), fall = ease(clamp((p - 0.5) / 0.5, 0, 1)), a = stepAt(5); for (const id of order) if (!a.get(id)[4]) a.set(id, [...home.get(id).slice(0, 4), 0]); label(p > 0.94 ? 'c2' : p > 0.3 ? 'c1' : 'c0'); if (more.innerHTML) drawMore(-1); slots.style.top = `${c.slots[0]}px`; q('.fr-yours').style.top = `${c.slots[0] - (wide ? 36 : 28)}px`; el.parentElement.style.setProperty('--photos', `${c.drop[1]}px`); slots.style.height = `${c.slots[1]}px`; el.parentElement.style.setProperty('--drop', `${c.drop[0]}px`);
    const s = home, d = new Map(equal(...c.drop)); for (const id of order) put(id, mix(mix(a.get(id), s.get(id), join), d.get(id), fall), instant); const v = a.get(idea.id); put(idea.id, [v[0], v[1], v[2], v[3], 1 - clamp(p * 5, 0, 1)], instant);
  }
  const api = {
    /** s: { hero: 0..1, by: screens scrolled } or { step: 0..5 } or { close: 0..1 } */
    go(s, instant = false) { if (!L_) measure(); if (s.step !== undefined) { if (state?.step === s.step && !instant) return; state = s; step(s.step, instant); return; } const k = 'hero' in s ? 'hero' : 'close'; if (state && state[k] === s[k] && !instant) return; const fresh = state && k in state; state = s; scrub(k, s[k], instant, fresh, s.by); },
    redraw() { measure(); if (state) api.go(state, true); },
  };
  new ResizeObserver(() => { if (el.clientWidth !== W || el.clientHeight !== H) api.redraw(); }).observe(el); measure(); return api;
}
