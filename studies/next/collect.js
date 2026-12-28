// Collect: pictures of everywhere worth going, and the one place things are brought in.
import { store } from './store.js';
import { $, $$, esc, time, state, calm, plural, thumb, picture, hasPhoto, shotOf, dayShort, paint, openSheet, closeSheet, change, toast, phone, ICON } from './ui.js';
import { searchBox } from '../shared/kit.js';
import { shortAddress } from '../shared/core.js';
import { km } from '../../app/js/travel.js';
import { imports, items } from './collect/imports.js';
import { TYPES, kindOf, typeOf } from './discover/types.js';

const WANT = [['must', 'Must visit'], ['want', 'Would like to'], ['maybe', 'If there is time']]; let filter = 'all', day = null;
const settle = () => new Promise((ok) => { const f = store.subscribe((w) => { if (w === 'plan') { f(); ok(); } }); });
/** Brings finds into the trip, planned once for the whole batch. */
export function wireImports() {
  imports.connect({ near: () => (state.trip ? state.trip.hotel : null), saved: () => state.trip?.places || [], onFound: ({ add, again }) => {
    if (!state.trip) return; const names = add.map((x) => x.name), twice = again.length, d = day; day = null;
    change(() => store.addMany(d == null ? add : add.map((x) => ({ ...x, day: d })), again), () => { const lost = store.unplaced().filter((u) => names.includes(u.place.name)).length; return [add.length ? (add.length === 1 ? `${names[0]} added.` : `${plural(add.length, 'place')} added.`) : '', twice ? `${twice} already saved, ${twice === 1 ? 'source' : 'sources'} added.` : '', lost ? `${lost === add.length ? (lost === 1 ? 'It does' : 'They do') : `${lost} ${lost === 1 ? 'does' : 'do'}`} not fit in a day yet.` : ''].filter(Boolean).join(' '); });
  } });
}
export const countLine = () => { const c = imports.counts(); return [c.left ? (items.some((i) => i.status !== 'named' && ['waiting', 'reading', 'matching'].includes(i.status)) || imports.busy ? `${c.left} still reading` : `${c.left} waiting for a city`) : '', c.found ? `${c.found} found` : '', c.ask ? `${c.ask} to check` : '', c.none ? `${c.none} not found` : ''].filter(Boolean).join(', '); };

const WAIT = { waiting: 'Waiting', reading: 'Reading', named: 'Needs a city', matching: 'Finding it' };
export function importTile(i) {
  const p0 = i.places?.[0], lit = !i.url && p0 && hasPhoto(p0), named = !i.url && !lit, face = i.url ? `<img src="${i.url}" alt="">` : lit ? picture(p0, 260) : p0 ? `<b>${esc(i.places[0].name)}</b>` : `<b>${esc((i.asking?.name || i.text || '').slice(0, 60))}</b>`, name = i.status === 'found' ? i.places.map((p) => p.name).join(', ') : i.status === 'ask' ? i.asking.name : i.status === 'none' ? (i.names?.[0]?.name || 'No place found') : WAIT[i.status];
  return `<button class="tile tile--in is-${i.status}" data-import="${i.id}" ${['ask', 'none'].includes(i.status) ? '' : 'disabled'}><span class="pic ${i.url ? 'pic--shot' : lit ? '' : 'pic--name'}">${face}${i.status === 'reading' ? `<i class="read" style="transform:scaleX(${(i.progress || 0).toFixed(2)})"></i>` : ''}${i.status === 'ask' ? '<em>Which one?</em>' : ''}</span><span class="tile-words"><strong class="${named && ['found', 'ask', 'none'].includes(i.status) ? 'sr' : ''}">${esc(name)}</strong><span>${i.status === 'ask' ? 'Choose the right one' : i.status === 'none' ? (i.names?.[0] ? 'Not found. Type the name' : 'Type the name') : i.status === 'found' ? 'Found' : '&nbsp;'}</span></span></button>`;
}
const status = (p) => { const at = store.whereIs(p.id); return at ? `${dayShort(at.day).split(' ')[0]} ${time(at.begin)}` : state.planning ? 'Finding a day' : 'Not in a day'; };
export function tile(p) {
  const photo = hasPhoto(p), shot = shotOf(p), face = photo ? picture(p, 260) : shot ? `<img src="${shot}" alt="">` : `<b>${esc(p.name)}</b>`;
  return `<button class="tile" data-place="${p.id}"><span class="pic ${photo ? '' : shot ? 'pic--shot' : 'pic--name'}">${face}${photo && shot ? `<img class="corner" src="${shot}" alt="From your screenshot">` : ''}</span><span class="tile-words"><strong class="${photo || shot ? '' : 'sr'}">${esc(p.name)}</strong><span>${p.fixedTime != null ? 'Booked, ' : ''}${esc(status(p))}</span></span></button>`;
}
export function collectScreen(view, fresh) {
  const all = state.trip.places, kinds = [...new Set(all.map(kindOf))].sort((a, b) => all.filter((p) => kindOf(p) === b).length - all.filter((p) => kindOf(p) === a).length); if (filter !== 'all' && !kinds.includes(filter)) filter = 'all';
  if (fresh) { view.innerHTML = `<div class="collect"><div class="page"><div id="c-head"></div><div id="c-in"></div><div id="c-all"></div></div><aside class="side" aria-label="Add places"><div id="side-add"></div></aside></div>`; }
  const side = $('#side-add', view); if (side && innerWidth >= 1101 && !side.childElementCount) collectPanel(side, {});
  const open = items.filter((i) => !i.given), asks = open.filter((i) => i.status === 'ask'), shown = all.filter((p) => filter === 'all' || kindOf(p) === filter);
  paint($('#c-head', view), `<div class="page-head"><h1>${all.length ? plural(all.length, 'place') : 'Start your collection'}</h1><button class="btn ${innerWidth >= 1101 ? 'off-wide' : ''}" data-do="add">Add</button></div>${all.length > 3 ? `<div class="filters" role="group" aria-label="Show">${[['all', 'All', all.length], ...kinds.map((k) => [k, TYPES[k].label, all.filter((p) => kindOf(p) === k).length])].map(([k, t, n]) => `<button data-filter="${k}" aria-pressed="${k === filter}">${t} <small>${n}</small></button>`).join('')}</div>` : ''}`);
  paint($('#c-in', view), open.length ? `<div class="in-head"><p role="status">${countLine()}</p>${asks.length ? `<button class="btn" data-check>Check ${asks.length}</button>` : imports.busy ? '' : '<button class="text" data-clear>Clear</button>'}</div><div class="tiles">${open.map(importTile).join('')}</div>` : '');
  paint($('#c-all', view), all.length ? WANT.map(([k, t]) => { const list = shown.filter((p) => p.priority === k); return list.length ? `<h2>${t}</h2><div class="tiles">${list.map(tile).join('')}</div>` : ''; }).join('') : open.length ? '' : '<p class="lede">Add screenshots of the places you saved, and they become pictures here, then days.</p>');
  if (!view.dataset.collect) { view.dataset.collect = '1'; view.addEventListener('click', (e) => { const b = e.target.closest('[data-filter], [data-import], [data-check], [data-clear]'); if (!b) return; if (b.dataset.filter) { filter = b.dataset.filter; collectScreen(view, false); } else if (b.dataset.import) openCheck(b.dataset.import); else if ('check' in b.dataset) openCheck(); else { imports.clear(); } }); }
}

/** The ways in: pictures first, then pasted words, then a name. Used in the side panel, the sheet and the first screen. */
export function collectPanel(box, { day: d = null, done = () => {}, near = () => state.trip?.hotel, pick = null } = {}) {
  box.innerHTML = `<div class="stack"><label class="drop"><input type="file" accept="image/*" multiple class="sr" data-files><strong>Choose screenshots</strong><span>${phone() ? 'Add as many as you like' : 'Or drop them anywhere on this page'}</span></label></div>
    <form class="stack paste"><label for="p-text">Paste a caption, links or a list</label><textarea id="p-text" rows="4" placeholder="${esc('📍 The Last Bookstore, Los Angeles')}"></textarea><div><button class="btn btn--line">Find places</button></div></form>
    ${pick === false ? '' : `<form class="search" role="search"><input type="search" aria-label="Name of a place" placeholder="Name of a place" autocomplete="off" enterkeyhint="search"><button class="btn btn--line">Search</button></form><div class="hits"></div>`}<p class="note">Screenshots are read on this device and are not uploaded. Place names are looked up on OpenStreetMap.</p>`;
  $('[data-files]', box).onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; day = d; done(); imports.addShots(f); };
  $('.paste', box).onsubmit = (e) => { e.preventDefault(); const t = $('textarea', box); if (!t.value.trim()) { t.focus(); return; } day = d; const text = t.value; t.value = ''; done(); imports.addText(text); };
  if (pick !== false) searchBox($('.search', box), $('.hits', box), { near, row: (x) => `<strong>${esc(x.name)}</strong><span>${esc(shortAddress(x))}</span>`, onPick: (x) => { done(); $('.hits', box) && ($('.hits', box).innerHTML = ''); change(() => store.addMany([{ name: x.name, address: x.address || '', lat: x.lat, lng: x.lng, link: '', type: 'other', duration: 60, open: null, close: null, closedDays: [], day: d, sources: [{ kind: 'search' }] }]), () => { const p = state.trip.places.find((y) => y.name === x.name), at = p && store.whereIs(p.id); return at ? `${x.name} added, ${dayShort(at.day)}.` : `${x.name} saved. ${store.unplaced().find((u) => u.place.id === p?.id)?.reason || ''}`; }); } });
}

/** One question at a time. Nothing is chosen for the traveller. */
export function openCheck(id = null) {
  const list = () => items.filter((i) => i.status === 'ask' || (id && i.id === id && i.status === 'none')); let queue = id ? [items.find((i) => i.id === id), ...list().filter((i) => i.id !== id)] : list(), n = 0; const total = queue.length; if (!total) return;
  const next = () => { n += 1; if (n >= total) closeSheet(); else draw(); };
  const draw = () => {
    const i = queue[n], far = (c) => { const near_ = (state.trip?.places || items.flatMap((x) => x.places || [])).map((p) => [km(p, c), p]).sort((a, b) => a[0] - b[0])[0]; return near_ ? `${near_[0] < 1 ? `${Math.round(near_[0] * 1000 / 50) * 50} m` : `${near_[0].toFixed(1)} km`} from ${near_[1].name}` : ''; };
    const el = openSheet(i.status === 'none' ? 'What is this place?' : 'Which one is it?', `<div class="check-in"><div class="check-src">${i.url ? `<img src="${i.url}" alt="The screenshot you added">` : ''}<div>${total > 1 ? `<p class="quiet">${n + 1} of ${total}</p>` : ''}<p>${i.status === 'none' ? esc(i.problem || '') : `Read as “${esc(i.asking.words || i.asking.name)}”`}</p></div></div>
      ${i.status === 'ask' ? `<div class="picks">${i.choices.map((c, k) => `<button class="pick" data-pick="${k}"><span class="thumb"><b>${esc(c.name[0])}</b></span><span><strong>${esc(c.name)}</strong><span>${esc(shortAddress(c))}</span><span>${esc([c.type === 'other' ? '' : TYPES[c.type]?.one, far(c)].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()))}</span></span></button>`).join('')}</div>` : ''}
      <form class="search"><input type="search" name="q" aria-label="Type the name" placeholder="${i.status === 'none' ? (i.names?.[0] ? 'Not found. Type the name' : 'Type the name') : 'Or type the name'}" autocomplete="off"><button class="btn btn--line">Find</button></form><div class="acts">${i.status === 'ask' ? '<button class="text" data-none>None of these</button>' : '<button class="text" data-drop>Remove it</button>'}<button class="text" data-later>Later</button></div></div>`);
    $$('[data-pick]', el).forEach((b) => { b.onclick = () => { const c = i.choices[b.dataset.pick]; next(); imports.answer(i.id, c); }; });
    $('[data-none]', el)?.addEventListener('click', () => { imports.answer(i.id, null); next(); }); $('[data-drop]', el)?.addEventListener('click', () => { imports.drop(i.id); next(); }); $('[data-later]', el).onclick = next;
    $('form', el).onsubmit = (e) => { e.preventDefault(); const q = e.target.q.value.trim(); if (q.length < 2) return; next(); i.choices = null; imports.typed(i.id, q); };
  };
  draw();
}
export function wireDrop() {
  let depth = 0; const on = (v) => document.body.classList.toggle('is-dropping', v), files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (files(e)) { depth++; on(true); } }); addEventListener('dragleave', (e) => { if (files(e) && --depth <= 0) { depth = 0; on(false); } }); addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (!files(e)) return; e.preventDefault(); depth = 0; on(false); const f = [...e.dataTransfer.files]; if (state.trip) { closeSheet(); location.hash = '#places'; } imports.addShots(f).then((n) => { if (!n) toast('Those files are not pictures.'); }); });
  addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].filter((x) => /^image\//.test(x.type)); if (!f.length) return; e.preventDefault(); if (state.trip) { closeSheet(); location.hash = '#places'; } imports.addShots(f); });
}
