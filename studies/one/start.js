// Making a trip: six short questions. The first day bars appear as soon as the days are chosen.
import { store } from './store.js';
import { $, $$, esc, phone, plural, go } from './ui.js';
import { findPlaces, cityOf, soon, dateText } from '../shared/core.js';
import { searchBox } from '../shared/kit.js';
import { createMap } from './map.js';
import { choices, importer, paceRows } from './sheets.js';
import { shortAddress, PHOTOS } from '../shared/core.js';

export function startScreen(view) {
  const d = { step: 0, city: null, text: '', found: [], startDate: soon(), days: 3, hotel: null, hasCar: 'yes', pace: 'steady' }; let map = null, stop = null, shown = 0;
  view.innerHTML = '<div class="start"><div class="ask"></div><div class="start-map"></div></div>';
  const ask = $('.ask', view), pier = PHOTOS.pier;
  $('.start-map', view).innerHTML = `<img src="${esc(pier.src.replace('/960px-', '/1920px-'))}" alt="" width="${pier.w}" height="${pier.h}"><p class="start-credit">Santa Monica Pier. Photo: <a href="${esc(pier.page)}">${esc(pier.by)}</a>, ${esc(pier.license)}</p>`;
  const show = (fit = true) => { if (!d.city) return; const el = $('.start-map', view); if (!el) return; el.classList.add('is-on'); el.setAttribute('aria-hidden', 'true'); map ||= createMap(el, { pad: () => (phone() ? 40 : 100) }); map.show({ hotel: d.hotel && { ...d.hotel, id: 'home' }, points: [...d.found.map((x, i) => ({ ...x, id: `n${i}` })), ...(d.found.length || d.hotel ? [] : [{ ...d.city, id: 'city' }])] }, fit); };
  const foot = (label, disabled = false) => `<div class="start-foot">${d.step ? '<button type="button" class="text" data-back>Back</button>' : '<span></span>'}${label ? `<button class="btn" ${disabled ? 'disabled' : ''}>${label}</button>` : ''}</div>`;
  const next = () => { d.step += 1; draw(); };
  const frame = (title, html, label, onSubmit, disabled) => {
    stop?.(); stop = null; ask.innerHTML = `<h1 tabindex="-1">${title}</h1><form class="form">${html}${foot(label, disabled)}</form>`; const f = $('form', ask); f.onsubmit = (e) => { e.preventDefault(); onSubmit(f); };
    $('[data-back]', ask)?.addEventListener('click', () => { d.step -= 1; draw(); }); scrollTo(0, 0); return f;
  };
  const search = (title, label, note, onPick, extra = '') => {
    stop?.(); stop = null; ask.innerHTML = `<h1 tabindex="-1">${title}</h1>${note ? `<p class="quiet">${note}</p>` : ''}<form class="search" role="search"><input type="search" aria-label="${label}" placeholder="${label}" autocomplete="off" enterkeyhint="search"><button class="btn">Find</button></form><div class="hits"></div>${extra}<form class="form">${foot('')}</form>`;
    $('[data-back]', ask)?.addEventListener('click', () => { d.step -= 1; draw(); });
    searchBox($('.search', ask), $('.hits', ask), { near: () => d.city, row: (x) => `<strong>${esc(x.name)}</strong><span>${esc(shortAddress(x))}</span>`, onPick });
  };
  const steps = [
    () => { ask.innerHTML = '<h1 tabindex="-1">Where are you going?</h1><form class="search" id="city"><input type="search" name="q" aria-label="City" placeholder="City" autocomplete="off" enterkeyhint="search" required><button class="btn">Next</button></form><p class="err" role="alert"></p><button class="text" data-example>Open the Los Angeles example</button>';
      const f = $('#city', ask); if (d.city) f.q.value = d.city.name; f.onsubmit = async (e) => { e.preventDefault(); const q = f.q.value.trim(); if (d.city?.name === q) { next(); return; } const b = $('button', f); b.disabled = true; b.textContent = 'Finding it'; try { const [c] = await findPlaces(q, null); if (!c) throw new Error('none'); d.city = c; d.found = []; d.hotel = null; show(); next(); } catch (x) { b.disabled = false; b.textContent = 'Next'; $('.err', ask).textContent = x.message === 'none' ? 'That city was not found. Check the spelling.' : 'Search did not answer. Try again.'; } };
      $('[data-example]', ask).onclick = () => { map?.remove(); go('#days'); store.loadExample(); }; },
    () => { const f = frame('Add your saved places', `<div class="paste stack"><textarea name="t" aria-label="Places, one per line" placeholder="Paste names or Google Maps links, one per line">${esc(d.text)}</textarea><div><button type="button" class="btn" data-find>Find these places</button></div></div><ul class="found" aria-live="polite"></ul>`, d.found.length ? 'Continue' : 'Add them later', () => next());
      const im = importer($('.found', ask), { near: () => d.city, onChange: (good, busy) => { d.found = good; const b = $('.start-foot .btn', ask); b.textContent = busy ? 'Looking up' : good.length ? `Continue with ${good.length}` : 'Add them later'; b.disabled = busy; b.classList.toggle('btn--line', !good.length); if (!busy || good.length !== shown) show(); shown = good.length; } }); stop = im.stop; $('.start-foot .btn', ask).classList.toggle('btn--line', !d.found.length);
      $('[data-find]', ask).onclick = () => { d.text = f.t.value; if (d.text.trim()) im.run(d.text); }; if (d.text && d.found.length) im.run(d.text); },
    () => { const f = frame('When are you going?', `<label class="line"><span>First day</span><input type="date" name="s" value="${d.startDate}" required></label><div class="line"><span id="len">How many days?</span><div class="step" role="group" aria-labelledby="len"><button type="button" data-n="-1" aria-label="One day less">−</button><output>${d.days}</output><button type="button" data-n="1" aria-label="One day more">+</button></div></div><div class="new-bars"></div>`, 'Continue', () => { d.startDate = f.s.value; next(); });
      const bars = () => { $('.new-bars', f).innerHTML = Array.from({ length: d.days }, (_, i) => `<div><span>${esc(dateText({ startDate: f.s.value || d.startDate }, i, { weekday: 'short', day: 'numeric' }))}</span><span class="bar"></span></div>`).join(''); }; bars(); f.s.onchange = bars;
      $$('[data-n]', f).forEach((b) => { b.onclick = () => { d.days = Math.min(10, Math.max(1, d.days + Number(b.dataset.n))); $('output', f).textContent = d.days; bars(); }; }); },
    () => search('Where are you staying?', 'Hotel or address', d.hotel ? `Now: ${esc(d.hotel.name)}` : '', (x) => { d.hotel = x; show(); next(); }, d.hotel ? '<div><button class="btn btn--line" data-same>Keep it</button></div>' : ''),
    () => { const f = frame('Will you have a car?', choices('c', [['yes', 'Yes', 'The plan keeps track of where it is parked'], ['no', 'No', 'Walks and transit only']], d.hasCar), 'Continue', () => { d.hasCar = f.c.value; next(); }); },
    () => { const f = frame('How full should the days be?', choices('p', paceRows, d.pace), 'Plan the trip', async () => { d.pace = f.p.value; $('.start-foot .btn', ask).disabled = true; const name = (await cityOf(d.hotel)) || d.city.name; map?.remove(); go(d.found.length ? '#days' : '#places');
      store.create({ name, hotel: { name: d.hotel.name, lat: d.hotel.lat, lng: d.hotel.lng, address: d.hotel.address }, startDate: d.startDate, days: d.days, hasCar: d.hasCar === 'yes', pace: d.pace,
        places: d.found.map((x, i) => ({ id: `n${Date.now().toString(36)}${i}`, name: x.name, address: x.address || '', lat: x.lat, lng: x.lng, link: x.link || '', priority: 'want', duration: 60, open: null, close: null, closedDays: [], fixedTime: null, day: null, parking: 'normal' })) }); }); },
  ];
  const draw = () => { $('.start', view).classList.toggle('is-first', !d.step); steps[d.step](); $('[data-same]', ask)?.addEventListener('click', next); if (d.step) $('h1', ask).focus({ preventScroll: true }); };
  draw();
}
