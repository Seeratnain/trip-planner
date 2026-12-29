// The front page, in two openings that share everything else: 'split' and 'photo'. One pinned picture, from what you saved to a trip of your own.
import { esc } from '../shared/core.js';
import { loadTrip } from './landing-data.js';
import { cityOf, lastTrip } from './trip.js';
import { createShow, captions, calm } from './front-stage.js';
import { COLOURS } from './colours.js';
import { paintFront } from './themes.js';
import { TRIPS } from './demo/trips.js';

export const HEROES = ['split', 'photo'];
const CLOSE = 0.8, REST = 0.35, BACK = 0.08; let stop = null;
export async function front(view, hero) {
  stop?.(); const ask = new URLSearchParams(location.search); paintFront(ask); const { T, demo, geo, get } = await loadTrip(ask.get('trip') || 'la', ask.get('photos') !== 'before'), last = new URLSearchParams(location.search).has('first') ? null : lastTrip(), caps = captions(demo, T), low = () => innerHeight < 500, still = calm() || low();
  const start = '<a class="btn btn--main" href="#where">Start planning</a>', bring = '<button class="text" data-import>Import my saved places</button>', acts = last ? `<button class="btn btn--main" data-resume>Carry on with ${esc(cityOf(last.city)?.name || 'your trip')}</button><span class="again"><a class="text" href="#where">Start another trip</a><button class="text" data-import>Import places</button></span>` : start + bring;
  const words = `<div class="fr-hero"><div class="fr-in"><b class="fr-mark">Trip planner</b><h1><span>All the places</span> <span>you’ve saved.</span> <em><span>One trip</span> <span>that works.</span></em></h1><p>Bring your saved places or pick a city. We fit them into days and work out the journeys.</p><div class="fr-do">${acts}</div><button class="fr-how" data-how><span>See how it works</span><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15M5.5 13l6.5 6.5L18.5 13"/></svg></button></div></div>`;
  const cap = ([h, p], i) => `<li data-i="${i}"><h2>${h}</h2><p>${esc(p)}</p></li>`, close = `<div class="fr-close"><h2>What have you been saving?</h2><p>You don’t need dates yet.</p><div class="fr-do">${start}${bring}</div></div><p class="fr-sample"><button class="text" data-sample="${T === TRIPS.la ? '' : esc(ask.get('trip'))}">Open the finished ${esc(T.name)} trip</button></p>`;
  // Only when opened from a comparison page (?compare): a way on to the next one, after the page has ended.
  const review = () => { const pics = ask.has('trip'), l = pics ? [['la', 'Los Angeles, new photographs'], ['ny', 'New York'], ['jaipur', 'Jaipur']] : ['blue', 'chartreuse', 'plum', 'mono', 'yellow', 'ocean', 'orange'].map((k) => [k, COLOURS[k].name]), at = pics && ask.get('photos') === 'before' ? -1 : l.findIndex(([k]) => k === ask.get(pics ? 'trip' : 'colour')), n = l[at + 1]; return `<p>${n ? `<a class="text" href="./?first&amp;compare&amp;hero=photo&amp;${pics ? `trip=${n[0]}&amp;colour=blue` : `colour=${n[0]}`}">Next: ${esc(n[1])}</a> &nbsp; ` : ''}<a class="text" href="${pics ? 'photographs' : 'colours'}.html">Back to the comparison</a></p>`; };
  const foot = `<footer class="foot">${ask.has('compare') ? review() : ''}<p>Your trips stay in this browser. Screenshots are read on your device. To find a place, its name is sent to OpenStreetMap.</p><p><button class="text" data-credits>Photo and map credits</button></p></footer>`;
  const heightOf = (sec) => () => { const i = sec.querySelector('.fr-in'); return i ? (hero === 'split' ? i.offsetTop + i.offsetHeight : i.offsetHeight) : 0; };
  if (still) { // nothing pinned: eight still pictures, each with its own words
    view.innerHTML = `<div class="front front--still" data-hero="${hero}"><section class="fr-part"><div class="fr-stage"></div>${words}</section>${caps.map((c, i) => `<section class="fr-part"><div class="fr-stage"></div><ol class="fr-says">${cap(c, i)}</ol></section>`).join('')}<section class="fr-part"><div class="fr-stage"></div>${close}</section>${foot}</div>`; await document.fonts.ready;
    const shows = [...view.querySelectorAll('.fr-part')].map((sec, i) => { const s = createShow(sec.firstElementChild, { demo, geo, get, T, hero, words: heightOf(sec) }); s.go(!i ? { hero: 0 } : i < 7 ? { step: i - 1 } : { close: 1 }, true); return s; }); const turn = () => { if (!calm() && !low()) front(view, hero); }; addEventListener('resize', turn); view.querySelector('[data-how]').onclick = () => { const n = view.querySelectorAll('.fr-part')[1], h = n.querySelector('h2'); n.scrollIntoView({ behavior: 'instant' }); h.tabIndex = -1; h.focus({ preventScroll: true }); }; stop = () => { removeEventListener('resize', turn); shows.length = 0; stop = null; }; return;
  }
  view.innerHTML = `<div class="front" data-hero="${hero}"><section class="fr-track" aria-label="A sample trip coming together">${words}<div class="fr-pin"><div class="fr-stage"></div><ol class="fr-says">${caps.map(cap).join('')}</ol>${close}</div></section>${foot}</div>`; await document.fonts.ready;
  const track = view.querySelector('.fr-track'), pin = track.querySelector('.fr-pin'), show = createShow(track.querySelector('.fr-stage'), { demo, geo, get, T, hero, words: heightOf(track) }), each = () => (innerWidth >= 900 ? 1 : 0.85); const HAND = hero === 'split' ? 0.85 : 0.95; let at = -1, queued = false, first = true;
  const size = () => { track.style.height = `calc(${(HAND + 6 * each() + CLOSE + REST + 1).toFixed(2)} * 100svh)`; }; size();
  function read() {
    queued = false; if (!pin.isConnected) return; const s = -track.getBoundingClientRect().top / pin.clientHeight, u = (s - HAND) / each(), inst = first; first = false;
    if (u < 0 - (at === 0 ? BACK : 0)) { at = -1; show.go({ hero: Math.min(1, Math.max(0, s / HAND)), by: Math.max(0, s) }, inst); return; }
    if (u >= 6 - (at === 6 ? BACK : 0)) { at = 6; show.go({ close: Math.min(1, Math.max(0, ((u - 6) * each()) / CLOSE)) }, inst); return; }
    let k = Math.min(5, Math.max(0, Math.floor(u))); if (at <= 5 && k === at - 1 && u > at - BACK) k = at; at = k; show.go({ step: k }, inst);
  }
  const on = () => { if (!queued) { queued = true; requestAnimationFrame(read); } }, again = () => { if (low()) { front(view, hero); return; } size(); on(); };
  // The keyboard can reach the last two actions before they are in view: bring them there.
  const reach = (e) => { if (e.target.closest('.fr-close, .fr-sample') && pin.dataset.step !== 'c2') scrollTo({ top: track.offsetTop + track.offsetHeight - pin.clientHeight, behavior: 'instant' }); };
  // The invitation: the saved photographs lift in a slow wave, and a tap glides to the first scene. Any scroll, touch or key takes over.
  const how = track.querySelector('[data-how]'), waves = []; let runs = 0, glide = null;
  const wave = (asked) => { if (scrollY > 24 || waves.some((w) => w.playState === 'running') || (!asked && ++runs > 3)) return; waves.length = 0; [...pin.querySelectorAll('[data-s]')].slice(1, 10).forEach((x, i) => waves.push(x.animate([{ translate: '0 0' }, { translate: '0 -12px' }, { translate: '0 0' }], { duration: 700, delay: i * 70, easing: 'cubic-bezier(0.37, 0, 0.63, 1)' }))); };
  const timers = []; const lead = pin.querySelector('[data-s] img'), begin = () => [1600, 8000, 16000].forEach((t) => timers.push(setTimeout(wave, t))); if (lead.complete) begin(); else lead.addEventListener('load', begin, { once: true });
  const rest = () => { if (scrollY > 24 && (timers.length || waves.length)) { timers.splice(0).forEach(clearTimeout); waves.splice(0).forEach((w) => w.cancel()); } }, halt = () => { glide?.kill(); glide = null; };
  how.addEventListener('pointerenter', () => wave(true)); how.addEventListener('focus', () => { if (how.matches(':focus-visible')) wave(true); });
  how.onclick = () => { halt(); const o = { y: scrollY }, to = track.offsetTop + (HAND + 0.35 * each()) * pin.clientHeight, h = view.querySelector('.fr-says h2'), land = () => { glide = null; h.tabIndex = -1; h.focus({ preventScroll: true }); }; if (!window.gsap) { scrollTo(0, to); land(); return; } glide = gsap.to(o, { y: to, duration: 1.6, ease: 'power2.inOut', onUpdate: () => scrollTo({ top: o.y, behavior: 'instant' }), onComplete: land }); };
  ['wheel', 'touchstart', 'keydown'].forEach((e) => addEventListener(e, halt, { passive: true }));
  addEventListener('scroll', rest, { passive: true });
  addEventListener('scroll', on, { passive: true }); addEventListener('resize', again); pin.addEventListener('focusin', reach); stop = () => { halt(); timers.forEach(clearTimeout); ['wheel', 'touchstart', 'keydown'].forEach((e) => removeEventListener(e, halt)); removeEventListener('scroll', rest); removeEventListener('scroll', on); removeEventListener('resize', again); stop = null; }; read();
}
