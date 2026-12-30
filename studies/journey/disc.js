// Discover, three ways to move through one city: by idea (issue), by distance (next), by neighbourhood (across). Same places, words, band and strip.
import { esc } from '../shared/core.js';
import { FIRST, ONE, small as size } from './data.js';
import { fits, storiesFor, closest, far, byDistrict, metres, wordOf } from './near.js';
import { small as mapOf } from './dmap.js';
import { calm, lift, settle, growFrom, cutNow, cutBy } from './fly.js';

export const SHAPES = ['issue', 'next', 'across'], SHAPE_NAMES = ['The Issue', 'Next Door', 'Across Town'];
const wide = () => innerWidth >= 1000, count = (k) => `${k} ${k === 1 ? 'place' : 'places'}`, img = (p, w, eager = true) => `<img src="${esc(size(p.photo.src, w))}" alt="" ${eager ? '' : 'loading="lazy"'} decoding="async" style="object-position:${p.photo.focus || '50% 50%'}">`;
/** A photograph, or our own sentence set as the picture. Never an empty frame, never an icon in a box. */
const shot = (p, w, { cls = '', eager = true, word = false, both = false } = {}) => `<span class="shot ${p.photo ? '' : 'shot--words'} ${cls}" data-shot="${esc(p.id)}">${p.photo ? img(p, w, eager) : both ? `<q class="q-word">${esc(p.name)}</q><q class="q-note">${esc(p.note || p.name)}</q>` : `<q>${esc(word ? wordOf(p) : p.note || p.name)}</q>`}</span>`;
const split = (s) => `${esc(s.title.slice(0, s.title.length - s.tail.length))}<em>${esc(s.tail)}</em>`;
const leadOf = (s) => s.list.find((p) => p.photo && p.photo.w >= 1200) || s.list.find((p) => p.photo) || s.list[0];
/** The lead first, then photographs and sentences in turn. */
const turns = (s) => { const a = leadOf(s), pics = s.list.filter((p) => p.photo && p !== a), words = s.list.filter((p) => !p.photo && p !== a), out = [a]; while (pics.length || words.length) { if (words.length) out.push(words.shift()); if (pics.length) out.push(pics.shift()); } return out; };
/** The lifted photograph waits for the larger copy, briefly, then settles into it. */
async function land(l, el) { const i = el?.querySelector('img'); if (i && !i.complete) await Promise.race([i.decode().catch(() => {}), new Promise((r) => setTimeout(r, 350))]); await settle(l, { photo: el, time: 0.42 }); }
/** Where this city was left, so coming back from Collect does not start again. */
const been = new Map();

export function disc(view, ctx) {
  const { city, shape, kind, story } = ctx, S = been.get(city.id) || {}; been.set(city.id, S); let maps = [], off = [], crossing = null;
  const map = (el, o) => { const m = mapOf(el, o); maps.push(m); return m; }, on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };
  const $ = (s, r = view) => r.querySelector(s), $$ = (s, r = view) => [...r.querySelectorAll(s)], saved = () => ctx.saved().map((id) => ctx.get(id)).filter(Boolean), us = city.country === 'United States';
  const next_ = () => '<div class="d-next" data-nextbox></div>', foot = () => { const i = SHAPES.indexOf(shape), n = (i + 1) % 3; return `${next_()}<div class="d-foot"><a class="text" href="#discover/all">Everything in ${esc(city.name)}</a>${ctx.review ? `<a class="text" href="?disc=${SHAPES[n]}#discover">See the next layout: ${SHAPE_NAMES[n]}</a>` : ''}<button class="text" data-credits>Photo and map credits</button></div>`; };
  const facts = (p, more = '') => `<small>${esc(ONE[p.type])}${p.area ? `, ${esc(p.area)}` : ''}${more ? `. ${more}` : ''}</small>`;
  const api = { stop() { maps.forEach((m) => m.remove()); maps = []; off.forEach((f) => f()); off = []; }, saved() {}, photo: () => $('.shot img')?.closest('.shot') || null };

  // ---------- A. The Issue ----------
  function issue() {
    const list = storiesFor(city, { kind, saved: saved(), after: S.story }), open = story && (list.find((s) => s.id === story) || storiesFor(city, { saved: saved() }).find((s) => s.id === story)); if (open) { S.story = open.id; storyPage(open, list); return; }
    // Words stand in for a picture once in a while, never beside each other.
    const quiet = city.list.filter((p) => !p.photo && p.note && fits(p, kind) && !ctx.saved().includes(p.id) && !list.some((s) => leadOf(s) === p)), blocks = []; let i = 1, q = 0;
    const tile = (s, cls, w) => { const p = leadOf(s); return `<a class="is-st ${cls}" href="#discover/${s.id}" data-story="${s.id}">${shot(p, w, { eager: cls.includes('cover') || cls.includes('early') })}<span class="is-t"><b>${cls.includes('cover') ? split(s) : esc(s.title)}</b><small>${count(s.list.length)}</small></span></a>`; };
    const say = () => { const p = quiet[(q++ * 3) % Math.max(1, quiet.length)]; if (!p || q > (city.list.filter((x) => x.photo).length > city.list.length * 0.6 ? 2 : 1)) return ''; return `<button class="is-say" data-open="${esc(p.id)}"><q>${esc(p.note)}</q><b>${esc(p.name)}</b>${facts(p)}</button>`; };
    if (list.length) blocks.push(tile(list[0], 'is-cover', wide() ? 1280 : 960));
    for (let turn = 0; i < list.length; turn++) { const two = list.slice(i, i + 2); i += 2; if (two.length < 2) { blocks.push(tile(two[0], 'is-full', 960)); break; } blocks.push(`<div class="is-pair ${turn % 2 ? 'is-pair--turn' : ''}">${two.map((s) => tile(s, turn ? '' : 'early', 960)).join('')}</div>`); if (list[i]) { const w = say(); blocks.push(`<div class="is-row ${w ? '' : 'is-row--one'}">${w}${tile(list[i], 'is-full', 960)}</div>`); i += 1; } }
    view.innerHTML = `<div class="d d--issue"><h1 class="sr">Discover ${esc(city.name)}</h1>${blocks.join('')}${foot()}</div>`;
  }
  function storyPage(s, all) {
    s = { ...s, list: turns(s) }; const next = all[(all.findIndex((x) => x.id === s.id) + 1) % all.length], many = s.list.length, big = wide(), near = s.near && ctx.saved().map((id) => ctx.get(id)).filter(Boolean).find((p) => s.title.endsWith(p.name));
    const page = (p, i) => `<article class="sp-one" data-i="${i}" data-id="${esc(p.id)}"><button class="sp-pic" data-open="${esc(p.id)}" aria-label="About ${esc(p.name)}">${shot(p, 960, { eager: i < 2 })}</button><div class="sp-in"><div><h2><i>${i + 1}</i>${esc(p.name)}</h2>${p.photo ? `<p>${esc(p.note)}</p>` : ''}${facts(p, near ? far(metres(near, p), us) : '')}</div>${ctx.saveBtn(p)}</div></article>`;
    view.innerHTML = `<div class="d d--story"><div class="sp-head"><a class="text" href="#discover" data-stories>All stories</a><h1 tabindex="-1">${esc(s.title)}</h1>${big && many > 3 ? '<div class="sp-turn"><button class="btn btn--line" data-turn="-1">Back</button><button class="btn btn--line" data-turn="1">More</button></div>' : ''}</div><div class="sp"><div class="sp-row" tabindex="0" role="group" aria-label="Places in this story">${s.list.map(page).join('')}</div><aside class="sp-side"><div class="sp-map"></div></aside></div>${next && next.id !== s.id ? `<a class="sp-next" href="#discover/${next.id}" data-story="${next.id}">${shot(leadOf(next), 500, { word: true })}<span><small>Next</small><b>${esc(next.title)}</b></span></a>` : ''}${next_()}</div>`;
    const row = $('.sp-row'), m = map($('.sp-map'), { onTap: (id) => go(s.list.findIndex((p) => p.id === id)) }), go = (i) => { const c = row.children[i]; row.scrollTo({ left: c.offsetLeft - row.offsetLeft, behavior: calm() ? 'instant' : 'smooth' }); };
    m.show(s.list.map((p, i) => ({ ...p, text: `${i + 1}`, label: `${i + 1}, ${p.name}`, on: i === 0 }))); let was = 0, q = false;
    on(row, 'scroll', () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; const w = row.children[0].offsetWidth || 1, i = Math.min(many - 1, Math.round(row.scrollLeft / w)); if (i !== was) { was = i; m.on(s.list[i].id); } }); }, { passive: true }); $$('[data-turn]').forEach((b) => { b.onclick = () => row.scrollBy({ left: Number(b.dataset.turn) * row.clientWidth * 0.67, behavior: calm() ? 'instant' : 'smooth' }); });
  }

  // ---------- B. Next Door ----------
  function next() {
    const seeds = [...new Set([...FIRST[city.id].split(' ').map((x) => city.list.find((p) => p.id === `${city.id}:${x}`)).filter(Boolean), ...city.list.filter((p) => p.photo && kind !== 'all')])].filter((p) => fits(p, kind)); if (!seeds.length) seeds.push(...city.list.filter((p) => fits(p, kind))); let trail = S.trail || [], here = city.list.find((p) => p.id === S.here); S.kind = kind; if (here && !fits(here, kind)) { trail = [...trail, here.id]; here = closest(here, city.list.filter((p) => fits(p, kind)), 1)[0]?.p || seeds[0]; }
    if (!here) { const last = saved().filter((p) => p.photo).at(-1); here = last && fits(last, kind) ? last : seeds[0]; }
    view.innerHTML = `<div class="d d--next"><h1 class="sr">Discover ${esc(city.name)}, place by place</h1><div class="nd"><div class="nd-here"></div><div class="nd-map"></div><div class="nd-by"></div></div><section class="nd-else"><h2>Start somewhere else</h2><div class="nd-seeds">${seeds.slice(0, 6).map((p) => `<button data-jump="${esc(p.id)}">${shot(p, 330, { eager: false })}<b>${esc(p.name)}</b></button>`).join('')}</div></section>${foot()}</div>`;
    const m = map($('.nd-map'), { pad: 40, max: 15.4, onTap: (id) => { const b = $(`[data-step="${CSS.escape(id)}"]`); if (b) step(id, b.querySelector('.shot')); } }), words = { all: 'Close by', food: 'Food and cafes close by', sights: 'Sights close by', outdoors: 'Outdoors close by', nights: 'Nights out close by', shops: 'Shops close by', less: 'Less obvious, close by' };
    function draw() {
      S.here = here.id; S.trail = trail; const back = trail.length ? ctx.get(trail.at(-1)) : null, pool = city.list.filter((p) => fits(p, kind)), k = wide() ? 4 : 3, all = closest(here, pool, 99, [...ctx.saved(), ...trail]), near = all.slice(0, k - 1), out = all.slice(k - 1), list = [...near, ...[out.find((x) => x.m > 1600 && x.p.photo) || out[0]].filter(Boolean)], away = list.length && list[0].m > 2000;
      $('.nd-here').innerHTML = `<button class="nd-pic" data-open="${esc(here.id)}" aria-label="About ${esc(here.name)}">${shot(here, wide() ? 1280 : 960)}<span class="nd-slab"><b>${esc(here.name)}</b></span></button><div class="nd-in"><div>${here.photo ? `<p>${esc(here.note)}</p>` : ''}${facts(here)}</div>${ctx.saveBtn(here)}</div>`;
      $('.nd-by').innerHTML = `<div class="nd-h"><h2>${away ? 'Further out' : words[kind]}</h2>${back ? `<button class="text" data-back>Back to ${esc(back.name)}</button>` : ''}</div><div class="nd-row">${list.map(({ p, m: d }, i) => `<button data-step="${esc(p.id)}">${shot(p, 500)}<span><b><i>${i + 1}</i>${esc(p.name)}</b><small>${p.type === 'area' && d < 900 ? 'Around you' : far(d, us)}</small></span></button>`).join('') || '<p>That is all of them. Start somewhere else below.</p>'}</div>`;
      m.show([{ ...here, text: '', label: here.name, on: true }, ...list.map(({ p }, i) => ({ ...p, text: `${i + 1}`, label: `${i + 1}, ${p.name}` }))]);
      $$('[data-step]').forEach((b) => { b.onclick = () => step(b.dataset.step, b.querySelector('.shot')); }); const b = $('[data-back]'); if (b) b.onclick = () => { here = back; trail = trail.slice(0, -1); swap(null); };
    }
    async function swap(l) { const y = $('.nd').getBoundingClientRect().top; if (y < 0) scrollTo({ top: 0, behavior: 'instant' }); draw(); ctx.tell(`${here.name}. ${$('.nd-h h2').textContent}`); const cells = $$('.nd-row > button'); if (!calm() && window.gsap) cells.forEach((c, i) => { const e = c.querySelector('.shot'); cutNow(e, [e.offsetHeight, 0, 0, 0]); cutBy(gsap, e, [0, 0, 0, 0], { duration: 0.3, delay: (l ? 0.24 : 0) + i * 0.05, ease: 'power3.out', onComplete: () => { e.style.clipPath = ''; } }); }); $('.nd-pic').focus({ preventScroll: true }); if (l) await land(l, $('.nd-pic .shot')); }
    function step(id, from) { const p = ctx.get(id); if (!p || p === here) return; const l = p.photo ? lift({ photo: from }) : null; trail = [...trail, here.id].slice(-12); here = p; swap(l); }
    draw(); $$('[data-jump]').forEach((b) => { b.onclick = () => step(b.dataset.jump, b.querySelector('.shot')); }); api.saved = () => {};
  }

  // ---------- C. Across Town ----------
  function across() {
    const mine = saved(), all = byDistrict(city.list, city.districts), some = all.map((d) => ({ ...d, list: d.list.filter((p) => fits(p, kind)).sort((a, b) => Boolean(b.photo) - Boolean(a.photo)) })).filter((d) => d.list.length), at = (d) => d.list.some((p) => mine.includes(p)); some.sort((a, b) => at(b) - at(a));
    const slice = (p, i) => `<button class="ac-s ${i === 0 ? 'is-wide' : ''}" data-slice="${esc(p.id)}" aria-pressed="${i === 0}" aria-label="${esc(p.name)}">${shot(p, wide() ? 960 : 500, { both: true })}</button>`;
    view.innerHTML = `<div class="d d--across"><h1 class="sr">Discover ${esc(city.name)}, neighbourhood by neighbourhood</h1><div class="ac-map"></div><div class="ac-list">${some.map((d, k) => `<section data-d="${esc(d.name)}"><div class="ac-band"><div class="ac-row">${d.list.map(slice).join('')}</div><div class="ac-slab"><h2><i>${k + 1}</i>${esc(d.name)}</h2><small>${at(d) ? 'Around your places' : count(d.list.length)}</small></div></div><div class="ac-in"></div></section>`).join('')}${foot()}</div></div>`;
    const mid = (l) => ({ lat: l.reduce((s, p) => s + p.lat, 0) / l.length, lng: l.reduce((s, p) => s + p.lng, 0) / l.length }), secs = $$('.ac-list section'), m = map($('.ac-map'), { pad: 26, points: !wide(), slip: 40, onTap: (id) => { const s = secs.find((x) => x.dataset.d === id); if (s) { scrollTo({ top: scrollY + s.getBoundingClientRect().top - headroom(), behavior: calm() ? 'instant' : 'smooth' }); } } }), headroom = () => document.querySelector('#top').offsetHeight + (wide() ? 24 : $('.ac-map').offsetHeight);
    const name = (d) => (wide() ? d.name : `${some.findIndex((x) => x.name === d.name) + 1 || ''}`); let cur = ''; m.show(all.map((d) => ({ id: d.name, ...mid(d.list), text: name(d), label: d.name, off: !some.some((x) => x.name === d.name) })));
    const tell = (sec, p) => { $('.ac-in', sec).innerHTML = `<button class="ac-t" data-open="${esc(p.id)}"><b>${esc(p.name)}</b><span>${esc(p.note)}</span>${facts(p)}</button>${ctx.saveBtn(p)}`; }; secs.forEach((s, i) => tell(s, some[i].list[0]));
    $$('.ac-s').forEach((b) => { b.onclick = () => { const sec = b.closest('section'), row = b.parentElement, p = ctx.get(b.dataset.slice); if (b.classList.contains('is-wide')) { ctx.open(p.id); return; } const kids = [...row.children], was = new Map(kids.map((k) => [k, k.getBoundingClientRect()])), left = row.scrollLeft; kids.forEach((k) => { k.classList.toggle('is-wide', k === b); k.setAttribute('aria-pressed', k === b); }); row.scrollLeft = left; const o = b.offsetLeft - row.offsetLeft; if (o < row.scrollLeft || o + b.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = Math.max(0, o + b.offsetWidth - row.clientWidth + 20); tell(sec, p); if (calm() || !window.gsap) return;
      kids.forEach((k) => { const a = was.get(k), z = k.getBoundingClientRect(); if (z.right < 0 || z.left > innerWidth) return; gsap.fromTo(k, { x: a.left - z.left }, { x: 0, duration: 0.32, ease: 'power3.inOut', overwrite: true, clearProps: 'transform' }); if (k === b) { cutNow(k, [0, z.width - a.width, 0, 0]); cutBy(gsap, k, [0, 0, 0, 0], { duration: 0.32, ease: 'power3.inOut', onComplete: () => { k.style.clipPath = ''; } }); } }); gsap.fromTo($('.ac-in', sec).children, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, delay: 0.14, clearProps: 'all' }); }; });
    let q = false; const read = () => { q = false; if (!view.isConnected || !secs[0]?.isConnected) return; const line = headroom() + 80, s = [...secs].reverse().find((x) => x.getBoundingClientRect().top <= line) || secs[0]; if (s.dataset.d !== cur) { cur = s.dataset.d; m.on(cur); } }; on(window, 'scroll', () => { if (!q) { q = true; requestAnimationFrame(read); } }, { passive: true }); read();
  }

  ({ issue, next, across })[shape](); if (ctx.arrive) crossing = ctx.arrive;
  if (crossing) land(crossing, $('.sp-one .shot'));
  return api;
}

/** A city we have no list for: six empty frames that say what a trip is made of, and fill with what you bring. */
const FRAMES = [['Eat', ['food']], ['Coffee', ['cafe']], ['Walk', ['area', 'park']], ['See', ['museum', 'gallery', 'sight', 'view', 'other']], ['Shop', ['shop']], ['Night', ['bar', 'show']]];
export function bare(view, { city, mine, shots, pic, asked = {} }) {
  const left = [...mine], frames = FRAMES.map(([t, k]) => { const i = left.findIndex((p) => asked[p.id] === t || (!asked[p.id] && k.includes(p.type))); return [t, i >= 0 ? left.splice(i, 1)[0] : null]; }); frames.forEach((f) => { if (!f[1] && left.length) f[1] = left.shift(); }); const more = left.length, us = city.country === 'United States';
  view.innerHTML = `<div class="d d--bare"><div class="ba-top">${city.cover ? `<span class="shot ba-pic">${pic}</span>` : ''}<h1>${mine.length ? `Your ${esc(city.name)} so far` : `What have you saved in <em>${esc(city.name)}?</em>`}</h1></div><div class="ba-body"><div class="ba-slots">${frames.map(([t, p]) => (p ? `<button class="ba-s is-full" data-open="${esc(p.id)}">${shot(p, 500, { word: true })}<b>${esc(p.name)}</b><small>${t}</small></button>` : `<button class="ba-s" data-name="${t}" aria-label="${t}: add a place"><span class="ba-e" aria-hidden="true">+</span><b>${t}</b></button>`)).join('')}</div>${more ? `<p>And ${count(more)} more in Collect.</p>` : ''}
    <div class="ba-acts">${shots}<button class="text" data-paste>Paste a list or link</button><a class="text" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`things to do in ${city.name}`)}" target="_blank" rel="noopener">Look around on Google Maps</a></div>${mine.length > 1 ? `<section class="ba-near"><h2>Your places on the map</h2><div class="ba-map"></div><p>${esc(mine[0].name)} to ${esc(mine[1].name)}: ${far(metres(mine[0], mine[1]), us).toLowerCase()}, in a straight line.</p></section>` : ''}<div class="d-next" data-nextbox></div><div class="d-foot"><button class="text" data-credits>Photo and map credits</button></div></div></div>`;
  if (mine.length < 2) return { stop() {}, saved() {} }; const m = mapOf(view.querySelector('.ba-map'), {}); m.show(mine.map((p, i) => ({ ...p, text: `${i + 1}`, label: p.name }))); return { stop: () => m.remove(), saved() {} };
}
