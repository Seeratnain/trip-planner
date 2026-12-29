// The front page: what this is, then the sample trip coming together. Nothing else.
import { esc } from '../shared/core.js';
import { load } from './landing-data.js';
import { cityOf, lastTrip } from './trip.js';
import { equal } from './strip.js';
import { createStage, CAPTIONS, costText } from './stage.js';
import { LA_PHOTOS } from './photos.js';

const HERO = LA_PHOTOS['los-angeles:echo-park-lake'], calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches; let seen = null;
const addShots = (cls) => `<label class="btn ${cls}"><input type="file" accept="image/*" multiple class="sr" data-files>Add my screenshots</label>`;
export async function landing(view) {
  seen?.disconnect(); const { demo, geo, get } = await load(), last = new URLSearchParams(location.search).has('first') ? null : lastTrip(), ids = [...new Set(demo.days.flatMap((d) => d.stops.map((s) => s.id)))], still = calm();
  view.innerHTML = `<section class="hero"><div class="hero-pic"><img src="${esc(HERO.src.replace('/960px-', '/1920px-'))}" srcset="${[960, 1280, 1920].map((w) => `${esc(HERO.src.replace('/960px-', `/${w}px-`))} ${w}w`).join(', ')}" sizes="(min-width: 1000px) 58vw, 100vw" alt="Palm trees and the Los Angeles skyline at dusk, over Echo Park Lake" fetchpriority="high"></div>
    <div class="hero-in"><h1>All the places you’ve saved.<br>One trip that works.</h1><p>Drop in your screenshots. We put them on a map, fit them into days, and work out how to get between them.</p><div class="hero-do">${last ? `<button class="btn btn--brand" data-resume>Carry on with ${esc(cityOf(last.city)?.name || 'your trip')}</button>` : addShots('btn--brand')}<a class="text" href="#where">${last ? 'Start another trip' : 'Start with a city'}</a></div></div></section>
    <div class="strip strip--land" aria-hidden="true">${equal(ids.map(get))}</div>
    <section class="demo ${still ? 'demo--still' : ''}" aria-label="A sample trip coming together">${still ? '' : '<div class="stage-wrap"><div class="stage"></div></div>'}<ol class="says">${CAPTIONS.map(([h, p], i) => `<li data-i="${i}"><div><h2>${h}</h2><p>${esc(p || costText(demo))}</p></div>${still ? '<div class="stage"></div>' : ''}</li>`).join('')}</ol></section>
    <section class="close"><h2>What have you been saving?</h2><div class="hero-do">${addShots('btn--action')}<button class="btn btn--line" data-sample>Open the sample trip</button></div></section>
    <footer class="foot"><p>Your trips stay in this browser. Screenshots are read on your device. To find a place, its name is sent to OpenStreetMap.</p><p><button class="text" data-credits>Photo and map credits</button></p></footer>`;
  if (still) { view.querySelectorAll('.says .stage').forEach((el, i) => createStage(el, demo, geo, get).go(i, true)); return; }
  const stage = createStage(view.querySelector('.stage'), demo, geo, get), says = [...view.querySelectorAll('.says li')]; stage.go(0, true);
  // The step nearest the reading line plays once, and plays back when you scroll up. It is never tied to the finger.
  seen = new IntersectionObserver((list) => { for (const e of list) e.target.near = e.isIntersecting; const on = says.filter((x) => x.near).at(-1); if (!on) return; says.forEach((x) => x.classList.toggle('is-on', x === on)); stage.go(Number(on.dataset.i)); }, { rootMargin: '-55% 0px -30% 0px' }); says.forEach((x) => seen.observe(x)); says[0].classList.add('is-on');
}
