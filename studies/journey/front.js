// The front page, in two openings that share everything else: 'split' and 'photo'. One pinned picture, from what you saved to a trip of your own.
import { esc } from '../shared/core.js';
import { load } from './landing-data.js';
import { cityOf, lastTrip } from './trip.js';
import { createShow, captions, calm } from './front-stage.js';

export const HEROES = ['split', 'photo'];
const CLOSE = 0.8, REST = 0.35, BACK = 0.08; let stop = null;
export async function front(view, hero) {
  stop?.(); const { demo, geo, get } = await load(), last = new URLSearchParams(location.search).has('first') ? null : lastTrip(), caps = captions(demo), low = () => innerHeight < 500, still = calm() || low();
  const start = '<a class="btn btn--main" href="#where">Start planning</a>', bring = '<button class="text" data-import>Import my saved places</button>', acts = last ? `<button class="btn btn--main" data-resume>Carry on with ${esc(cityOf(last.city)?.name || 'your trip')}</button><span class="again"><a class="text" href="#where">Start another trip</a><button class="text" data-import>Import places</button></span>` : start + bring;
  const words = `<div class="fr-hero"><div class="fr-in"><b class="fr-mark">Trip planner</b><h1><span>All the places</span> <span>you’ve saved.</span> <em><span>One trip</span> <span>that works.</span></em></h1><p>Bring your saved places or pick a city. We fit them into days and work out the journeys.</p><div class="fr-do">${acts}</div></div></div>`;
  const cap = ([h, p], i) => `<li data-i="${i}"><h2>${h}</h2><p>${esc(p)}</p></li>`, close = `<div class="fr-close"><h2>What have you been saving?</h2><p>You don’t need dates yet.</p><div class="fr-do">${start}${bring}</div></div><p class="fr-sample"><button class="text" data-sample>Open the finished Los Angeles trip</button></p>`;
  const foot = `<footer class="foot"><p>Your trips stay in this browser. Screenshots are read on your device. To find a place, its name is sent to OpenStreetMap.</p><p><button class="text" data-credits>Photo and map credits</button></p></footer>`;
  const heightOf = (sec) => () => { const i = sec.querySelector('.fr-in'); return i ? (hero === 'split' ? i.offsetTop + i.offsetHeight : i.offsetHeight) : 0; };
  if (still) { // nothing pinned: eight still pictures, each with its own words
    view.innerHTML = `<div class="front front--still" data-hero="${hero}"><section class="fr-part"><div class="fr-stage"></div>${words}</section>${caps.map((c, i) => `<section class="fr-part"><div class="fr-stage"></div><ol class="fr-says">${cap(c, i)}</ol></section>`).join('')}<section class="fr-part"><div class="fr-stage"></div>${close}</section>${foot}</div>`; await document.fonts.ready;
    const shows = [...view.querySelectorAll('.fr-part')].map((sec, i) => { const s = createShow(sec.firstElementChild, { demo, geo, get, hero, words: heightOf(sec) }); s.go(!i ? { hero: 0 } : i < 7 ? { step: i - 1 } : { close: 1 }, true); return s; }); const turn = () => { if (!calm() && !low()) front(view, hero); }; addEventListener('resize', turn); stop = () => { removeEventListener('resize', turn); shows.length = 0; stop = null; }; return;
  }
  view.innerHTML = `<div class="front" data-hero="${hero}"><section class="fr-track" aria-label="A sample trip coming together">${words}<div class="fr-pin"><div class="fr-stage"></div><ol class="fr-says">${caps.map(cap).join('')}</ol>${close}</div></section>${foot}</div>`; await document.fonts.ready;
  const track = view.querySelector('.fr-track'), pin = track.querySelector('.fr-pin'), show = createShow(track.querySelector('.fr-stage'), { demo, geo, get, hero, words: heightOf(track) }), each = () => (innerWidth >= 900 ? 1 : 0.85); const HAND = hero === 'split' ? 0.85 : 0.95; let at = -1, queued = false, first = true;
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
  addEventListener('scroll', on, { passive: true }); addEventListener('resize', again); pin.addEventListener('focusin', reach); stop = () => { removeEventListener('scroll', on); removeEventListener('resize', again); stop = null; }; read();
}
