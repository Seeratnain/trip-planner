// A new trip starts from what was saved: pictures first, then one short form. Nothing asks for a hotel before it has shown something back.
import { store } from './store.js';
import { $, $$, esc, plural, go, paint, toast } from './ui.js';
import { findPlaces, soon, shortAddress, PHOTOS } from '../shared/core.js';
import { searchBox } from '../shared/kit.js';
import { imports, items } from './collect/imports.js';
import { locate } from './collect/match.js';
import { collectPanel, importTile, openCheck, countLine } from './collect.js';
import { choices, paceRows } from './sheets.js';

const CUTS = [['getty', 26], ['pier', 14], ['canals', 11], ['griffith', 12], ['broad', 9]], CUTS2 = [['broad', 12], ['bookstore', 8], ['market', 8], ['disney', 20], ['pier', 10]], CUTS3 = [['griffith', 16], ['market', 10], ['lacma', 24], ['canals', 11], ['getty', 12]];
export function startScreen(view) {
  const d = { step: 0, city: null, found: [], startDate: soon(), days: 3, hotel: null, around: 'car', pace: 'steady', tried: new Set(), looking: false, asking: false };
  imports.connect({ near: () => d.city, saved: () => d.found, onFound: ({ add, again }) => { add.forEach((x, i) => d.found.push({ id: `n${Date.now().toString(36)}${d.found.length}${i}`, ...x })); again.forEach(([id, s]) => d.found.find((x) => x.id === id)?.sources.push(s)); } });
  const off = imports.subscribe(() => { if (!view.querySelector('.start')) { off(); return; } if (!d.step && items.length) { d.step = 1; draw(); } else if (d.step === 1) fill(); });
  const strip = (cuts) => `<span class="start-strip">${cuts.filter(([k]) => PHOTOS[k]).map(([k, w]) => `<i style="flex:${w}"><img src="${esc(PHOTOS[k].src)}" alt="" style="object-position:${PHOTOS[k].focus}"></i>`).join('')}</span>`;
  const useCity = (c) => { const moved = d.city; d.city = { ...c, name: c.name }; if (moved || d.found.length) { d.found = []; imports.relocate(); } else imports.retry(); return c; };
  const setCity = async (q) => { const [c] = await findPlaces(q, null); if (!c) throw new Error('none'); return useCity(c); };
  const flat = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const hintCity = async () => { if (d.city || d.looking || imports.counts().left > items.filter((i) => i.status === 'named').length || !imports.cityHints.some((x) => !d.tried.has(x))) return; d.looking = true;
    try { for (const h of imports.cityHints.filter((x) => !d.tried.has(x)).slice(0, 3)) { d.tried.add(h); const c = (await locate(h, null, 5)).filter((x) => x.importance >= 0.55 && ['administrative', 'city', 'town'].includes(x.kind) && flat(x.name).includes(flat(h))).sort((a, b) => b.importance - a.importance)[0]; if (c) { if (!d.city) useCity(c); break; } } } catch { /* asked for in words instead */ } d.looking = false; fill(); };

  const first = () => {
    const used = [...new Set([...CUTS, ...CUTS2, ...CUTS3].map(([k]) => k))].filter((k) => PHOTOS[k]);
    view.innerHTML = `<div class="start start--first"><div class="start-strips" aria-hidden="true">${strip(CUTS)}${strip(CUTS2)}${strip(CUTS3)}</div><div class="start-words"><h1>Start with your screenshots</h1><p>Reels, TikToks, maps, menus. Add them all at once.</p><label class="btn btn--paper"><input type="file" accept="image/*" multiple class="sr" data-files>Choose screenshots</label><div class="start-else"><button class="text" data-paste>Paste a link or list</button><button class="text" data-city>Start with a city</button><button class="text" data-example>Open the Los Angeles example</button></div></div><details class="start-credit"><summary>Photo credits</summary><p>${used.map((k) => `<a href="${esc(PHOTOS[k].page)}" target="_blank" rel="noopener">${esc(PHOTOS[k].by)}${PHOTOS[k].license ? `, ${esc(PHOTOS[k].license)}` : ''}</a>`).join(' ')}</p></details></div>`;
    $('[data-files]', view).onchange = (e) => imports.addShots(e.target.files); $('[data-paste]', view).onclick = () => { d.step = 1; draw(); $('textarea', view)?.focus(); }; $('[data-city]', view).onclick = () => { d.step = 2; draw(); }; $('[data-example]', view).onclick = () => { imports.clear(); go('#days'); store.loadExample(); };
  };
  const collect = () => {
    view.innerHTML = '<div class="start start--in"><div class="start-main"><h1 tabindex="-1">What you saved</h1><div id="s-city"></div><div id="s-in"></div></div><aside class="start-side"></aside><div class="start-foot"><button class="text" data-back>Back</button><p role="status"></p><div class="acts"><button class="btn btn--line" data-check hidden></button><button class="btn" data-on></button></div></div></div>';
    collectPanel($('.start-side', view), { pick: false }); $('[data-back]', view).onclick = () => { d.step = 0; draw(); }; $('[data-on]', view).onclick = () => { d.step = 2; draw(); }; $('[data-check]', view).onclick = () => openCheck(); $('#s-in', view).onclick = (e) => { const b = e.target.closest('[data-import]'); if (b) openCheck(b.dataset.import); }; fill();
  };
  const fill = () => {
    if (d.step !== 1) return; hintCity(); const c = imports.counts();
    paint($('#s-in', view), items.length ? `<div class="tiles">${items.map(importTile).join('')}</div>` : ''); $('.start-foot p', view).textContent = countLine();
    paint($('#s-city', view), !items.length || (d.looking && !d.city) ? '' : d.city && !d.asking ? `<p class="s-where">Looking in ${esc([d.city.name, ...shortAddress(d.city).split(', ').filter((x) => x !== d.city.name).slice(-1)].join(', '))} <button class="text" data-where>Change</button></p>` : '<form class="stack s-city"><label for="s-c">Which city are these in?</label><div class="search"><input id="s-c" name="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="City"><button class="btn">Find them</button></div><p class="err" role="alert"></p></form>');
    const w = $('[data-where]', view); if (w) w.onclick = () => { d.asking = true; fill(); $('#s-c', view).focus(); };
    const f = $('#s-city form', view); if (f) f.onsubmit = async (e) => { e.preventDefault(); const q = f.q.value.trim(); if (!q) return; try { d.asking = false; await setCity(q); fill(); } catch (x) { d.asking = true; $('.err', f).textContent = x.message === 'none' ? 'That city was not found. Check the spelling.' : 'Search did not answer. Try again.'; } };
    const k = $('[data-check]', view); k.hidden = !c.ask; k.textContent = `Check ${c.ask}`; const b = $('[data-on]', view); b.textContent = d.found.length ? `Plan ${plural(d.found.length, 'place')}` : 'Continue'; b.disabled = !items.length;
  };
  const form = () => {
    const opt = (name, rows, cur) => `<div class="three">${rows.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${v === cur ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`, tiles = d.found.slice(0, 15);
    view.innerHTML = `<div class="start start--form"><div class="start-main"><h1 tabindex="-1">When and where?</h1><form class="form" id="s-form"><label class="stack">City<input name="city" value="${esc(d.city?.name || '')}" required autocomplete="off" placeholder="City"></label>
      <div class="two"><label class="stack">First day<input type="date" name="s" value="${d.startDate}" required></label><div class="stack"><span id="len">Days</span><div class="step" role="group" aria-labelledby="len"><button type="button" data-n="-1" aria-label="One day less">−</button><output>${d.days}</output><button type="button" data-n="1" aria-label="One day more">+</button></div></div></div>
      <div class="stack"><span id="ht">Hotel</span><p id="s-hotel">${d.hotel ? esc(d.hotel.name) : 'Not booked yet. Days start from the city centre.'}</p><div class="search"><input type="search" name="hotel" aria-labelledby="ht" autocomplete="off" placeholder="Hotel or address"><button type="button" class="btn btn--line" data-hotel>Find</button></div><div class="hits"></div></div>
      <fieldset><legend>Getting around</legend>${opt('around', [['car', 'Car'], ['transit', 'Public transport'], ['both', 'Both']], d.around)}</fieldset>
      <details><summary>More</summary><fieldset><legend>How full should the days be?</legend>${choices('p', paceRows, d.pace)}</fieldset></details><p class="err" role="alert"></p><div class="acts"><button class="btn">Make my days</button><button type="button" class="text" data-back>Back</button></div></form></div><div class="start-pile" aria-hidden="true">${tiles.length ? tiles.map((p) => `<span data-fly="${p.id}">${pic(p)}</span>`).join('') : strip(CUTS)}</div></div>`;
    const f = $('#s-form', view); $('[data-back]', f).onclick = () => { d.step = items.length ? 1 : 0; draw(); }; $$('[data-n]', f).forEach((b) => { b.onclick = () => { d.days = Math.min(10, Math.max(1, d.days + Number(b.dataset.n))); $('output', f).textContent = d.days; }; });
    const look = async () => { const q = f.hotel.value.trim(), box = $('.hits', f); if (q.length < 2) return; box.innerHTML = '<p class="quiet" role="status">Looking</p>'; try { if (!d.city && f.city.value.trim()) await setCity(f.city.value.trim()); const r = await findPlaces(q, d.city); box.innerHTML = r.length ? r.map((x, i) => `<button type="button" class="hit" data-h="${i}"><strong>${esc(x.name)}</strong><span>${esc(shortAddress(x))}</span></button>`).join('') : '<p class="quiet" role="status">Not found. Try the street address.</p>'; $$('[data-h]', box).forEach((b) => { b.onclick = () => { d.hotel = r[b.dataset.h]; $('#s-hotel', f).textContent = d.hotel.name; box.innerHTML = ''; f.hotel.value = ''; }; }); } catch { box.innerHTML = '<p class="quiet" role="status">Search did not answer. Try again.</p>'; } };
    $('[data-hotel]', f).onclick = look; f.hotel.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); look(); } };
    f.onsubmit = async (e) => {
      e.preventDefault(); const b = $('.acts .btn', f), err = $('.acts', f).previousElementSibling; b.disabled = true; b.textContent = 'Making your days'; d.around = f.around.value; d.pace = f.p.value; d.startDate = f.s.value;
      try { if (d.city?.name !== f.city.value.trim()) await setCity(f.city.value.trim()); } catch (x) { err.textContent = x.message === 'none' ? 'That city was not found. Check the spelling.' : 'Search did not answer. Try again.'; b.disabled = false; b.textContent = 'Make my days'; return; }
      const h = d.hotel || { ...d.city, name: `Central ${d.city.name}`}, name = d.city.name, fly = $$('[data-fly]', view).map((x) => [x.dataset.fly, x.getBoundingClientRect(), x.innerHTML]).filter(([, r]) => r.width && r.top < innerHeight);
      if (fly.length) dispatchEvent(new CustomEvent('fly', { detail: fly })); go(d.found.length ? '#days' : '#places');
      store.create({ name, hotel: { name: h.name, lat: h.lat, lng: h.lng, address: h.address || '', ...(d.hotel ? {} : { stand: true }) }, startDate: d.startDate, days: d.days, hasCar: d.around !== 'transit', style: d.around === 'both' ? 'less' : 'fastest', pace: d.pace, places: d.found.map((x) => ({ priority: 'want', fixedTime: null, day: null, parking: 'normal', ...x })) });
    };
  };
  const pic = (p) => { const s = items.find((i) => i.url && i.id === p.sources?.[0]?.shot); return s ? `<img src="${s.url}" alt="">` : `<b>${esc(p.name)}</b>`; };
  const draw = () => { [first, collect, form][d.step](); scrollTo(0, 0); if (d.step) $('h1', view)?.focus({ preventScroll: true }); };
  draw();
}
