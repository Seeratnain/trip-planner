// Carrying a place. One target at a time, named in words: the day and its neighbour, never a minute.
import { store } from './store.js';
import { $, $$, esc, time, state, calm, phone, dayName, whyNot, bar, go, route } from './ui.js';
import { into } from '../shared/kit.js';
import { makeMove, booked } from './sheets.js';
import { change } from './ui.js';
import { span } from './ui.js';

let c = null, line = null, hushUntil = 0;
export const carrying = () => Boolean(c?.on);
export function wireDrag({ view, flush }) {
  const start = (e) => {
    if (e.button || c || !state.plan) return;
    const pull = e.target.closest('[data-pull]'); if (pull) return stretch(pull, e);
    const el = e.target.closest('[data-carry]'); if (!el) return; const grip = e.target.closest('[data-move]');
    c = { id: el.dataset.carry, el, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, touch: e.pointerType !== 'mouse', grip: Boolean(grip) };
    if (c.touch && !grip) c.timer = setTimeout(() => c && !c.on && lift(), 300);
  };
  const lift = () => {
    const p = store.wants(c.id); clearTimeout(c.timer); if (p.fixedTime != null) { c = null; hushUntil = Date.now() + 400; booked(p); return; }
    const b = c.el.getBoundingClientRect(), g = document.createElement('div'); g.className = 'carried'; g.innerHTML = `<div class="carried-in"><strong>${esc(p.name)}</strong></div><div class="carried-to" role="status"></div>`; document.body.append(g);
    Object.assign(c, { on: true, g, p, home: { x: b.left, y: b.top } }); c.el.classList.add('is-lifted'); document.body.classList.add('is-carrying'); if (c.touch) navigator.vibrate?.(8); follow(); tick();
  };
  const follow = () => { put(); aim(); };
  const put = () => {
    const g = c.g, w = g.offsetWidth, h = g.offsetHeight, x = Math.max(Math.min(c.px - (c.touch ? w / 2 : 16), innerWidth - w - 8), 8), y = Math.max(c.touch ? c.py - h - 40 : c.py + 12, 8);
    g.style.transform = `translate(${x}px, ${Math.min(y, innerHeight - h - 8)}px)`;
  };
  const aim = () => {
    const under = document.elementFromPoint(c.px, c.py), tab = under?.closest('[data-to]'); let to = null;
    if (tab) { to = { day: Number(tab.dataset.to), index: 99, tab }; } else {
      const box = under?.closest('[data-day]'), run = box && $('[data-run]', box);
      if (run) { const stops = $$('[data-stop]', run).filter((x) => x.dataset.stop !== c.id); let i = stops.findIndex((x) => { const b = x.getBoundingClientRect(); return c.py < b.top + b.height / 2; }); if (i < 0) i = stops.length; to = { day: Number(run.dataset.run), index: i, run, stops }; }
    }
    const key = to && `${to.day}:${to.index}:${Boolean(tab)}`; if (key === c.key) return; c.key = key; c.to = to; c.no = null; clearTimeout(c.ask); clearTimeout(c.open); line?.remove(); line = null; $$('.is-target').forEach((x) => x.classList.remove('is-target')); $$('.has-ghost').forEach((x) => { x.outerHTML = bar(Number(x.dataset.bar)); });
    if (!to) { say(''); return; }
    const ids = (store.ordersFor(c.id, to.day, to.index)[to.day]), at = ids.indexOf(c.id), wants = (id) => into(store.wants(id).name), day = dayName(to.day), shut = c.p.closedDays.includes(new Date(`${state.trip.startDate}T12:00:00`).getDay() + to.day - 7 * Math.floor((new Date(`${state.trip.startDate}T12:00:00`).getDay() + to.day) / 7));
    const same = store.whereIs(c.id); if (same?.day === to.day && same.index === at) { c.stay = true; say(`${day}, where it was`); return; } c.stay = false;
    if (shut || (c.p.day != null && c.p.day !== to.day)) { c.no = { ok: false, reason: shut ? 'closed-day' : 'pinned' }; say(whyNot(c.no, c.id, to.day), true); return; }
    const where = ids.length === 1 ? 'only stop' : at === 0 ? 'first' : `after ${wants(ids[at - 1])}`; say(`${day}, ${where}`);
    if (tab) { tab.classList.add('is-target'); if (route.name === 'day' && route.day !== to.day) c.open = setTimeout(() => { if (c?.key === key) go(`#day/${to.day + 1}`); }, 500); else if (route.name === 'days' && phone()) c.open = setTimeout(() => { if (c?.key === key) $(`.day[data-day="${to.day}"]`, view)?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); }, 500); }
    else { line = document.createElement('div'); line.className = 'landing'; const r = to.run.getBoundingClientRect(), n = to.stops[to.index], l = to.stops[to.index - 1]; const y = n ? (l ? (l.getBoundingClientRect().bottom + n.getBoundingClientRect().top) / 2 : n.getBoundingClientRect().top - 4) : l ? l.getBoundingClientRect().bottom + 4 : r.top + 4; line.style.top = `${y - r.top}px`; to.run.append(line); }
    const nb = $(`#nav [data-bar="${to.day}"]`); if (nb && same?.day !== to.day) { nb.outerHTML = bar(to.day, { cls: 'has-ghost', ghost: c.p.duration }); }
    c.ask = setTimeout(async () => { const got = await store.preview(c.id, to.day, to.index); if (!c || c.key !== key) return; if (!got.ok) { c.no = got; line?.classList.add('is-no'); say(whyNot(got, c.id, to.day), true); } else { const d = got.days[to.day], n = d.stops.length, m = d.stops.reduce((s, x) => s + x.place.duration, 0) + d.travelMinutes; say(`${day}, ${where}`, false, `${n} ${n === 1 ? 'stop' : 'stops'}, ${span(Math.round(m / 15) * 15)} out`); } }, 180);
  };
  const say = (text, no = false, more = 'Time worked out when you drop') => { const x = $('.carried-to', c.g); x.classList.toggle('is-no', no); x.hidden = !text; x.innerHTML = `<b>${esc(text)}</b>${no || c.stay ? '' : `<span>${esc(more)}</span>`}`; put(); };
  const tick = () => { if (!c?.on) return; const top = phone() ? 0 : 112, foot = phone() ? innerHeight - 90 : innerHeight, d = c.py < top + 72 && c.py > top ? -1 : c.py > foot - 72 && c.py < foot ? 1 : 0; if (d) { scrollBy(0, d * 8); aim(); } const cols = $('.cols', view); if (cols) { const b = cols.getBoundingClientRect(); if (c.px > b.right - 48 && c.px < b.right + 8) cols.scrollLeft += 8; else if (c.px < b.left + 48 && c.px > b.left && cols.scrollLeft) cols.scrollLeft -= 8; } requestAnimationFrame(tick); };
  const end = (drop) => {
    const k = c; c = null; clearTimeout(k.timer); clearTimeout(k.ask); clearTimeout(k.open); if (!k.on) return; hushUntil = Date.now() + 400;
    line?.remove(); line = null; document.body.classList.remove('is-carrying'); $$('.is-lifted').forEach((x) => x.classList.remove('is-lifted')); $$('.is-target').forEach((x) => x.classList.remove('is-target')); $$('.has-ghost').forEach((x) => { x.outerHTML = bar(Number(x.dataset.bar)); }); $$('#nav [data-cell]').forEach((x) => { x.painted = null; });
    const back = () => { if (calm() || !k.g.animate) { k.g.remove(); return; } k.g.animate([{ transform: k.g.style.transform }, { transform: `translate(${k.home.x}px, ${k.home.y}px)`, opacity: 0.4 }], { duration: 200, easing: 'cubic-bezier(.2,0,0,1)' }).onfinish = () => k.g.remove(); };
    if (!drop || !k.to || k.stay) { back(); flush(); return; }
    k.g.remove(); flush(); makeMove(k.id, k.to.day, k.to.index);
  };
  function stretch(handle, e) {
    e.preventDefault(); const id = handle.dataset.pull, p = store.wants(id), el = handle.closest('[data-stop]'), y0 = e.clientY, h0 = el.offsetHeight, ppm = (h0 + 1) / p.duration, t = $('time', el); let mins = p.duration; handle.setPointerCapture(e.pointerId); el.classList.add('is-pulled');
    handle.onpointermove = (m) => { mins = Math.min(720, Math.max(15, p.duration + Math.round(((m.clientY - y0) / ppm) / 15) * 15)); el.style.height = `${Math.max(12, h0 + (mins - p.duration) * ppm)}px`; t.parentElement.textContent = `Stay ${span(mins)}`; };
    handle.onpointerup = handle.onpointercancel = async (u) => { hushUntil = Date.now() + 400; handle.onpointermove = handle.onpointerup = handle.onpointercancel = null; const box = el.closest('[data-day]'); box.painted = null; if (mins === p.duration || u.type === 'pointercancel') { flush.force?.(); return; } const got = await change(() => store.resize(id, mins), `${p.name}: ${span(mins)}.`); if (got && !got.ok && !got.stale) { const at = store.whereIs(id); import('./ui.js').then((ui) => ui.toast(`${span(mins)} at ${into(p.name)} does not fit on ${dayName(at.day)}.`, { stay: true })); } };
  }
  document.addEventListener('pointerdown', start);
  addEventListener('pointermove', (e) => { if (!c) return; c.px = e.clientX; c.py = e.clientY; if (c.on) { follow(); return; } const d = Math.hypot(c.px - c.x, c.py - c.y); if (c.touch && !c.grip) { if (d > 9) { clearTimeout(c.timer); c = null; } } else if (d > 5) lift(); });
  addEventListener('pointerup', () => c && end(true)); addEventListener('pointercancel', () => c && end(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && c?.on) { e.preventDefault(); end(false); } });
  addEventListener('touchmove', (e) => { if (c?.on) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-carry]') && matchMedia('(pointer: coarse)').matches) e.preventDefault(); });
  document.addEventListener('click', (e) => { if (Date.now() < hushUntil && !e.target.closest('#toast')) { e.preventDefault(); e.stopPropagation(); hushUntil = 0; } }, true);
  document.addEventListener('dragstart', (e) => e.preventDefault());
}
