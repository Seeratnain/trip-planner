// Where are you going? One page, three layouts of the same words and cities. It asks for a city and nothing else.
import { esc } from '../shared/core.js';
import { CITIES, READY, load, shown, small } from './data.js';
import { TRIP_PHOTOS } from './trip-photos.js';
import { ICO, kindIcon } from './strip.js';
import { listed, exact, everywhere } from './find.js';
import { calm, cutNow, cutBy } from './fly.js';

export const LAYOUTS = ['slots', 'line', 'feature'], NAMES = ['Slots', 'Line', 'Feature'];
const FIRST = ['los-angeles', 'new-york', 'jaipur'], SET = { 'los-angeles': 'la', 'new-york': 'ny', jaipur: 'jaipur' }, LANDS = [['', 'All'], ['United States', 'United States'], ['India', 'India']];
const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`, big = () => innerWidth >= 900, pic = (p, w, cls = '') => (p ? `<img class="${cls}" src="${esc(small(p.src, w))}" alt="" decoding="async" style="object-position:${p.focus || '50% 50%'}">` : '');
/** Every listed city, with what we can truly offer there. */
export async function cityList(trips) {
  const lists = new Map(await Promise.all(READY.map(async (id) => [id, (await load(id)).list.filter(shown).length])));
  const rest = CITIES.filter((c) => !FIRST.includes(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  return [...FIRST.map((id) => CITIES.find((c) => c.id === id)), ...rest].map((c) => { const t = trips.find((x) => x.id === c.id), count = lists.get(c.id) || 0; return { ...c, count, trip: t, brief: t ? 'Trip started' : `${count} suggestions`, kind: t ? `Trip started, ${n(t.saved.length + (t.waiting?.length || 0), 'place')}` : count ? n(count, 'suggestion') : 'Bring your own places', act: t ? `Carry on with ${c.name}` : count ? `Start with ${c.name}` : `Bring places to ${c.name}`, more: Object.values(TRIP_PHOTOS[SET[c.id]] || {}).filter((p) => p.src !== c.cover?.src) }; });
}
const label = (c) => esc(`${c.name}, ${c.kind.toLowerCase()}`);

/** ctx: { layout, trips, tripName(t), photosOf(t), choose(id, place), title, lead, change }. Resolves to what a transition needs. */
export async function where(view, ctx) {
  const all = await cityList(ctx.trips); let land = '', shell = null, showAll = false; const Layout = { slots, line, feature, plain }[ctx.layout] || slots, still = () => calm() || !window.gsap;
  view.innerHTML = `<div class="wh wh--${ctx.layout}"><div class="wh-bar"><a class="text" href="${ctx.back || '#'}">Back</a>${ctx.lead ? '' : '<button class="text" data-import>Import my saved places</button>'}</div>${ctx.lead || '<section class="wh-again" hidden></section>'}
    <div class="wh-head"><h1 tabindex="-1">${esc(ctx.title || 'Where are you going?')}</h1><form class="wh-find" role="search"><label class="sr" for="cq">Search any city</label><input id="cq" type="search" enterkeyhint="search" placeholder="Search any city" autocomplete="off" autocapitalize="words" spellcheck="false"><button type="button" class="wh-clear" aria-label="Clear search" hidden>${ICO.close}</button></form>
    <div class="wh-lands" role="group" aria-label="Country">${LANDS.map(([v, t]) => `<button data-land="${v}" aria-pressed="${v === land}">${t}</button>`).join('')}</div></div><p class="sr" role="status" data-said></p>
    <div class="wh-found" hidden></div><div class="wh-body"></div><div class="wh-foot">${ctx.review ? `<p><a class="text" href="?first&pick=${LAYOUTS[(LAYOUTS.indexOf(ctx.layout) + 1) % 3]}#where">See the next layout: ${NAMES[(LAYOUTS.indexOf(ctx.layout) + 1) % 3]}</a></p>` : ''}<button class="text" data-credits>Photo and map credits</button></div></div>`;
  const root = view.firstElementChild, $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)], input = $('#cq'), found = $('.wh-found'), body = $('.wh-body'), tell = (t) => { $('[data-said]').textContent = t; };
  const pool = () => all.filter((c) => !land || c.country === land), draw = () => { shell?.stop?.(); shell = Layout(body, pool(), { choose: ctx.choose, search: () => { input.focus(); input.scrollIntoView({ block: 'center', behavior: 'instant' }); }, still, root }); };
  draw(); if (!ctx.lead) again();

  // ----- trips already started, above the question -----
  async function again() {
    const box = $('.wh-again'), t = ctx.trips; if (!t.length) return; const some = t.length > 3 && !showAll ? t.slice(0, 2) : t, facts = (x) => [n(x.saved.length + (x.waiting?.length || 0), 'place'), x.made && x.days ? n(x.days, 'day') : ''].filter(Boolean).join(', ');
    box.hidden = false; box.innerHTML = `${t.length > 1 ? '<h2>Carry on</h2>' : ''}<ul>${some.map((x) => `<li><button data-trip-id="${esc(x.id)}"><span><b>${t.length > 1 ? '' : 'Carry on with '}${esc(ctx.tripName(x))}</b><small>${facts(x)}</small></span><span class="wh-cuts" aria-hidden="true"></span></button></li>`).join('')}</ul>${some.length < t.length ? `<button class="text" data-all>Show all ${t.length} trips</button>` : ''}`;
    box.querySelectorAll('[data-trip-id]').forEach((b) => { b.onclick = () => ctx.choose(b.dataset.tripId); }); const m = box.querySelector('[data-all]'); if (m) m.onclick = () => { showAll = true; again(); };
    const ps = await Promise.all(some.map(ctx.photosOf)); box.querySelectorAll('.wh-cuts').forEach((s, i) => { s.innerHTML = ps[i].slice(0, 4).map((p) => `<i>${p.photo ? pic(p.photo, 330) : kindIcon(p)}</i>`).join(''); });
  }

  // ----- country -----
  $$('[data-land]').forEach((b) => { b.onclick = () => { if (land === b.dataset.land) return; land = b.dataset.land; $$('[data-land]').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); if (!still()) gsap.fromTo(body, { autoAlpha: 0.2 }, { autoAlpha: 1, duration: 0.18, clearProps: 'all' }); tell(`${pool().length} cities`); }; });

  // ----- search: listed cities as you type, the world when asked -----
  let turn = 0, cameFrom = 0; const row = (attr, name, sub) => `<button ${attr}><b>${esc(name)}</b><small>${esc(sub)}</small></button>`, go = (x) => ctx.choose(x.id, { id: x.id, name: x.name, lat: x.lat, lng: x.lng });
  const close = () => { turn++; input.value = ''; show(); input.focus(); scrollTo({ top: cameFrom, behavior: 'instant' }); };
  function show() {
    const q = input.value.trim(), on = Boolean(q); if (on && found.hidden) cameFrom = scrollY; $('.wh-clear').hidden = !on; found.hidden = !on; body.hidden = on; root.classList.toggle('is-finding', on); if (!on) { shell.wake?.(); return; } const l = listed(q);
    found.innerHTML = `${l.map((c) => row(`data-hit="${c.id}"`, c.name, all.find((x) => x.id === c.id).kind)).join('')}<button class="wh-world" data-world>Search everywhere for “${esc(q)}”</button>`; tell(l.length ? n(l.length, 'listed match').replace('matchs', 'matches') : '');
    found.querySelectorAll('[data-hit]').forEach((b) => { b.onclick = () => ctx.choose(b.dataset.hit); }); found.querySelector('[data-world]').onclick = world;
  }
  async function world() {
    const q = input.value.trim(), mine = ++turn; if (!q) return; const near = listed(q).map((c) => row(`data-hit="${c.id}"`, c.name, all.find((x) => x.id === c.id).kind)).join(''), wire = () => found.querySelectorAll('[data-hit]').forEach((b) => { b.onclick = () => ctx.choose(b.dataset.hit); }); found.innerHTML = `${near}<p>Looking for “${esc(q)}”</p>`; wire(); tell(`Looking for ${q}`);
    try { const r = await everywhere(q); if (mine !== turn) return; if (!r.length) { found.innerHTML = `${near}<p>No ${near ? 'other ' : ''}city called “${esc(q)}”. Check the spelling or add the country.</p>`; wire(); tell('No city found'); return; }
      found.innerHTML = `${near}${r.map((x, i) => row(`data-far="${i}"`, x.name, x.where)).join('')}<p class="wh-note">City search by OpenStreetMap</p>`; wire(); tell(`${r.length} found`); found.querySelectorAll('[data-far]').forEach((b) => { b.onclick = () => go(r[b.dataset.far]); });
    } catch { if (mine === turn) { found.innerHTML = `${near}<p>City search did not answer. Try again in a moment.</p><button class="wh-world" data-world>Try again</button>`; wire(); found.querySelector('[data-world]').onclick = world; tell('City search did not answer'); } }
  }
  input.oninput = () => { turn++; show(); }; input.onkeydown = (e) => { if (e.key === 'Escape' && input.value) { e.preventDefault(); close(); } }; $('.wh-clear').onclick = close;
  $('.wh-find').onsubmit = (e) => { e.preventDefault(); const q = input.value.trim(); if (!q) return; const hit = exact(q); if (hit) ctx.choose(hit.id); else world(); };

  return { root, stop: () => shell?.stop?.(), parts: () => ({ photo: found.hidden ? shell.photo() : null, pink: found.hidden ? shell.pink() : null, slices: found.hidden ? shell.slices?.() || [] : [], heads: [...$$('.wh-bar, .wh-again:not([hidden]), h1, .wh-find, .wh-lands'), ...(shell.heads?.() || [])] }) };
}

// ---------- Asked in the middle of an import: just the names, one tap ----------
function plain(el, list, { choose }) {
  el.innerHTML = `<div class="sl sl--plain"><div class="sl-cells">${list.map((c) => `<button data-c="${c.id}" aria-label="${esc(c.name)}"><b>${esc(c.name)}</b></button>`).join('')}</div></div>`; el.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => choose(b.dataset.c); });
  return { photo: () => null, pink: () => null };
}

// ---------- A. The feature: each city we know has the homepage's own composition ----------
function feature(el, list, { choose, still }) {
  const known = list.filter((c) => c.count), rest = list.filter((c) => !c.count);
  el.innerHTML = `<div class="fe">${known.map((c, i) => `<button class="fe-city ${i === 0 ? 'is-mid' : ''}" data-c="${c.id}" aria-label="${label(c)}"><span class="fe-pic">${pic(c.cover, big() ? 1920 : 1280)}<span class="fe-slab"><i></i><b>${esc(c.name)}</b><small>${c.kind}</small></span></span><span class="fe-strip">${c.more.slice(0, 9).map((p) => `<i>${pic(p, 330)}</i>`).join('')}</span></button>`).join('')}</div>${rest.length ? `<h2>Bring your own places</h2><div class="fe-rest">${rest.map((c) => `<button data-c="${c.id}" aria-label="${label(c)}"><span class="fe-small">${pic(c.cover, 960)}</span><b>${esc(c.name)}</b>${c.trip ? `<small>${c.kind}</small>` : ''}</button>`).join('')}</div>` : ''}`;
  el.querySelectorAll('.fe-rest img').forEach((i) => { i.loading = 'lazy'; }); el.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => choose(b.dataset.c, null, b.querySelector('.fe-pic, .fe-small'), b.querySelector('b')); });
  const cities = [...el.querySelectorAll('.fe-city')], mark = (b) => cities.forEach((x) => x.classList.toggle('is-mid', x === b)); let queued = false;
  const read = () => { queued = false; if (!el.isConnected || big()) return; const mid = innerHeight * 0.55, b = [...cities].sort((a, z) => Math.abs(gap(a, mid)) - Math.abs(gap(z, mid)))[0]; if (scrollY > 10) mark(b); else mark(cities[0]); }, gap = (e, m) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2 - m; }, on = () => { if (!queued) { queued = true; requestAnimationFrame(read); } };
  addEventListener('scroll', on, { passive: true }); cities.forEach((b) => { b.onpointerenter = () => big() && mark(b); b.onfocus = () => mark(b); });
  const once = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; once.unobserve(e.target); if (!still() && e.target !== cities[0].querySelector('.fe-strip')) [...e.target.children].forEach((x, i) => { cutNow(x, [0, x.offsetWidth, 0, 0]); cutBy(gsap, x, [0, 0, 0, 0], { duration: 0.45, delay: i * 0.025, ease: 'power3.out' }); }); }), { threshold: 0.4 }); cities.forEach((b) => once.observe(b.querySelector('.fe-strip')));
  return { photo: () => el.querySelector('.is-mid .fe-pic') || el.querySelector('.fe-small'), pink: () => el.querySelector('.is-mid .fe-slab'), slices: () => [...el.querySelectorAll('.is-mid .fe-strip i')], stop: () => { removeEventListener('scroll', on); once.disconnect(); } };
}

// ---------- B. The line: names pass under one pink line, and the name on it owns the photograph ----------
function line(el, list, { choose, still }) {
  const known = list.filter((c) => c.count), rest = list.filter((c) => !c.count);
  const row = (c) => `<li><button data-c="${c.id}" aria-label="${label(c)}"><b>${esc(c.name)}</b>${c.kind === 'Bring your own places' ? '' : `<small>${c.kind}</small>`}</button></li>`;
  el.innerHTML = `<div class="li"><div class="li-top"><div class="li-pic"></div><button class="li-line" tabindex="-1" aria-hidden="true"><b></b><small></small></button></div><ul class="li-rows">${known.map(row).join('')}${known.length && rest.length ? '<li class="li-own"><h2>Bring your own places</h2></li>' : ''}${rest.map(row).join('')}</ul></div>`;
  const $ = (s) => el.querySelector(s), box = $('.li-pic'), bar = $('.li-line'), rows = $('.li-rows'), btns = [...rows.querySelectorAll('[data-c]')], by = new Map(list.map((c) => [c.id, c])); let on = null, wait = 0, dir = 1, queued = false, turn = 0;
  const fitName = (b, c) => { const max = big() ? 340 : Math.min(240, bar.clientWidth - 150); b.style.fontSize = ''; b.style.fontStretch = '100%'; const w = b.scrollWidth; const st = Math.max(62, Math.min(100, (max / w) * 100)); b.style.fontStretch = `${st}%`; if (b.scrollWidth > max) b.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(b).fontSize) * (max / b.scrollWidth))}px`; return st; };
  function photo(c, now) {
    clearTimeout(wait); const mine = ++turn, put = async () => { const i = new Image(); i.src = small(c.cover.src, big() ? 1920 : 960); i.alt = ''; i.style.objectPosition = c.cover.focus || '50% 50%'; if (now) { turn++; box.replaceChildren(i); return; } try { await i.decode(); } catch { return; } if (mine !== turn || !box.isConnected) return; const old = [...box.children]; box.append(i); if (still()) { old.forEach((x) => x.remove()); return; } const h = box.clientHeight; cutNow(i, dir > 0 ? [h, 0, 0, 0] : [0, 0, h, 0]); cutBy(gsap, i, [0, 0, 0, 0], { duration: 0.3, ease: 'power3.out', onComplete: () => old.forEach((x) => x.remove()) }); };
    if (!c.cover) return; if (now) put(); else wait = setTimeout(put, 120); const at = list.indexOf(c); [1, 2].forEach((k) => { const p = list[at + k]?.cover; if (p) new Image().src = small(p.src, big() ? 1920 : 960); });
  }
  function set(id, now = false) {
    if (on === id) return; const c = by.get(id), was = on; on = id; dir = was ? Math.sign(list.indexOf(c) - list.indexOf(by.get(was))) : 1; btns.forEach((b) => b.classList.toggle('is-on', b.dataset.c === id)); const b = bar.querySelector('b'), s = bar.querySelector('small'); b.textContent = c.name; s.textContent = c.kind; const st = fitName(b, c);
    if (!still() && !now) { gsap.fromTo(b, { fontStretch: '62%', autoAlpha: 0 }, { fontStretch: `${st}%`, autoAlpha: 1, duration: 0.24, ease: 'power2.out', overwrite: true }); gsap.fromTo(s, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.16, overwrite: true }); } photo(c, now); place(now);
  }
  const place = (now) => { if (!big()) { bar.style.transform = ''; return; } const b = btns.find((x) => x.dataset.c === on), y = b.offsetTop + b.offsetHeight / 2 - bar.offsetHeight / 2; if (still() || now) bar.style.transform = `translateY(${y}px)`; else gsap.to(bar, { y, duration: 0.2, ease: 'power2.out', overwrite: 'auto' }); };
  const read = () => { queued = false; if (!el.isConnected || el.hidden) return; if (big()) { const y = bar.getBoundingClientRect(); if (y.top >= 64 && y.bottom <= innerHeight) return; const seen = btns.filter((b) => { const q = b.getBoundingClientRect(); return q.top >= 70 && q.bottom <= innerHeight; }); if (seen.length) set((y.top < 64 ? seen[0] : seen.at(-1)).dataset.c); return; } const r = bar.getBoundingClientRect(), m = r.top + r.height / 2; set(btns.map((b) => { const q = b.getBoundingClientRect(); return [Math.abs(q.top + q.height / 2 - m), b.dataset.c]; }).sort((a, z) => a[0] - z[0])[0][1]); }, move = () => { if (!queued) { queued = true; requestAnimationFrame(read); } };
  addEventListener('scroll', move, { passive: true }); const sized = () => { const id = on; on = null; set(id, true); }; addEventListener('resize', sized);
  btns.forEach((b) => { b.onpointerenter = (e) => big() && e.pointerType === 'mouse' && set(b.dataset.c); b.onfocus = () => { if (b.matches(':focus-visible')) set(b.dataset.c); }; b.onclick = () => { set(b.dataset.c, true); choose(b.dataset.c, null, box, b.querySelector('b')); }; }); bar.onclick = () => choose(on, null, box, bar.querySelector('b')); set(list[0].id, true); document.fonts.ready.then(() => el.isConnected && sized());
  return { photo: () => box, pink: () => bar, wake: move, heads: () => [rows], stop: () => { clearTimeout(wait); turn++; removeEventListener('scroll', move); removeEventListener('resize', sized); } };
}

// ---------- C. Filled and empty slots: the homepage ends on empty slots, and this page is those slots ----------
function slots(el, list, { choose, search, still }) {
  const known = list.filter((c) => c.count), rest = list.filter((c) => !c.count), GAP = 3; let open = known[0].id, W = 0, H = 0;
  const piece = (id, k, p) => `<i class="sl-pc" data-of="${id}" data-k="${k}">${pic(p, k ? 500 : 1280)}</i>`;
  el.innerHTML = `<div class="sl"><div class="sl-band">${known.map((c) => piece(c.id, 0, c.cover) + c.more.slice(0, 9).map((p, i) => piece(c.id, i + 1, p)).join('')).join('')}${known.map((c) => `<button class="sl-city" data-open="${c.id}" aria-label="${label(c)}"><span><b>${esc(c.name)}</b><small>${c.kind}</small><small class="sl-brief">${c.brief}</small></span></button>`).join('')}<div class="sl-guest" hidden><span><b></b><small></small></span></div></div>
    ${rest.length ? `<h2>Bring your own places</h2><div class="sl-cells">${rest.map((c) => `<button data-cell="${c.id}" aria-pressed="false" aria-label="${label(c)}"><b>${esc(c.name)}</b>${c.trip ? '<small>Trip started</small>' : ''}${ICO.check}</button>`).join('')}<button data-any><b>Any other city</b></button></div>` : ''}<div class="sl-go"><button class="btn btn--pink" data-go><span></span></button></div></div>`;
  const $ = (s) => el.querySelector(s), $$ = (s) => [...el.querySelectorAll(s)], band = $('.sl-band'), go = $('[data-go]'), guest = $('.sl-guest'), by = new Map(list.map((c) => [c.id, c])); let guestPics = [];
  const boxW = (k) => (k ? Math.max(big() ? 140 : 96, W / 10 + 8) : big() ? W * 0.5 : W * 0.62);
  /** Which widths each city takes: [id, x, w, open]. */
  function cutUp() {
    const mine = known.some((c) => c.id === open), k = known.length - (mine ? 1 : 0), shut = big() ? W * (k > 2 ? 0.157 : 0.196) : k > 2 ? 62 : W < 350 ? 60 : 66, wide = W - k * (shut + GAP), out = []; let x = 0;
    for (const c of mine ? known : [by.get(open), ...known]) { const w = c.id === open ? wide : shut; out.push([c.id, x, w, c.id === open]); x += w + GAP; } return out;
  }
  function pieces(id, x, w, isOpen) {
    const c = by.get(id), more = known.includes(c) ? Math.min(c.more.length, known.length === 1 ? 9 : 4) : 3; if (!isOpen) return [[id, 0, x, w]]; const cover = big() ? w * (more > 4 ? 0.34 : 0.57) : more > 4 ? w * 0.3 : w * 0.48, each = (w - cover - more * GAP) / more, out = [[id, 0, x, cover]]; for (let i = 0; i < more; i++) out.push([id, i + 1, x + cover + GAP + i * (each + GAP), each]); return out;
  }
  function draw(now = false) {
    W = band.clientWidth; H = band.clientHeight; if (!W) return; const plan = cutUp(), want = new Map(plan.flatMap((p) => pieces(...p)).map((p) => [`${p[0]}/${p[1]}`, p])); now ||= still();
    $$('.sl-pc').forEach((e) => { const k = Number(e.dataset.k), t = want.get(`${e.dataset.of}/${k}`), bw = boxW(k); e.style.width = `${bw}px`; const c = by.get(e.dataset.of), base = plan.find((p) => p[0] === e.dataset.of), x = t ? t[2] : base ? base[1] + base[2] : W, w = t ? Math.min(t[3], bw) : 0, fx = (parseFloat((k ? c?.more[k - 1] : c?.cover)?.focus) || 50) / 100, cut = Math.min(bw - w, Math.max(0, fx * bw - w / 2)), to = { x: x - cut }, hole = [0, bw - cut - w, 0, cut], move = { duration: 0.42, ease: 'power3.inOut', delay: k * 0.015 };
      if (!window.gsap) { e.style.transform = `translateX(${to.x}px)`; cutNow(e, hole); } else if (now) { gsap.killTweensOf(e); gsap.set(e, to); cutNow(e, hole); } else { gsap.to(e, { ...to, ...move, overwrite: 'auto' }); cutBy(gsap, e, hole, move); } });
    const label_ = (b, [, x, w, isOpen]) => { const s = b.firstElementChild; b.style.left = `${x}px`; b.style.width = `${w}px`; b.classList.toggle('is-open', isOpen); if (b.dataset.open) b.setAttribute('aria-pressed', isOpen); if (!now) gsap.fromTo(s, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.18, delay: 0.26, overwrite: true }); };
    plan.forEach((p) => { const b = $(`[data-open="${p[0]}"]`); if (b) label_(b, p); }); const g = plan.find((p) => !known.some((c) => c.id === p[0])); guest.hidden = !g; if (g) { const c = by.get(open); guest.querySelector('b').textContent = c.name; guest.querySelector('small').textContent = c.kind; label_(guest, g); }
    const words = go.firstElementChild, t = by.get(open).act; if (words.textContent !== t) { words.textContent = t; if (!now) gsap.fromTo(words, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.12 }); } const slot = pieces(...plan.find((p) => p[3])); if (big()) { go.parentElement.style.left = `${slot[1][2]}px`; go.parentElement.style.width = `${slot.at(-1)[2] + slot.at(-1)[3] - slot[1][2]}px`; } else go.parentElement.style.cssText = '';
  }
  function pick(id) {
    if (id === open) return; const was = open; open = id; $$('[data-cell]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cell === id));
    if (!known.some((c) => c.id === id)) { $$('.sl-pc.is-guest').forEach((e) => { window.gsap?.killTweensOf(e); e.remove(); }); band.insertAdjacentHTML('afterbegin', [0, 1, 2, 3].map((k) => `<i class="sl-pc is-guest ${k ? 'is-empty' : ''}" data-of="${id}" data-k="${k}">${k ? '' : pic(by.get(id).cover, big() ? 1280 : 960)}</i>`).join('')); if (window.gsap) $$('.is-guest').forEach((e) => { e.style.width = `${boxW(Number(e.dataset.k))}px`; gsap.set(e, { x: 0 }); cutNow(e, [0, boxW(Number(e.dataset.k)), 0, 0]); }); } else if (!known.some((c) => c.id === was)) $$('.is-guest').forEach((e) => setTimeout(() => e.dataset.of !== open && e.remove(), 460));
    draw();
  }
  $$('[data-open]').forEach((b) => { b.onclick = () => (b.dataset.open === open ? enter() : pick(b.dataset.open)); }); $$('[data-cell]').forEach((b) => { b.onclick = () => pick(b.dataset.cell); }); const any = $('[data-any]'); if (any) any.onclick = search;
  const cover = () => $(`.sl-pc[data-of="${open}"][data-k="0"]`), enter = () => choose(open, null, cover(), $('.is-open b')); go.onclick = enter; const sized = () => draw(true); addEventListener('resize', sized); draw(true);
  return { photo: cover, pink: () => go, slices: () => $$('.sl-pc').filter((e) => e.dataset.k !== '0' && e.dataset.of === open), heads: () => $$('.sl-city > span, .sl h2, .sl-cells'), wake: sized, stop: () => removeEventListener('resize', sized) };
}
