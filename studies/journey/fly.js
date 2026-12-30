// One photograph, moving between two places on screen without ever changing. Only transform, clip-path and opacity move.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const able = () => window.gsap && !calm(), frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const px = (n) => `${Math.max(0, n).toFixed(2)}px`, inset = (v) => { const m = /inset\(([^)]*)\)/.exec(v || ''); if (!m) return [0, 0, 0, 0]; const n = m[1].split(' round')[0].trim().split(/\s+/).map(parseFloat), [t, r = t, b = t, l = r] = n; return [t, r, b, l]; };
/** What part of its photograph an element shows, and where: enough to redraw it exactly. */
export function seen(el) {
  const img = el?.matches('img') ? el : el?.querySelector('img'); if (!img?.naturalWidth) return null; const r = img.getBoundingClientRect(); if (!r.width || !r.height) return null;
  const k = r.width / (img.offsetWidth || r.width), nw = img.naturalWidth, nh = img.naturalHeight, s = Math.max(r.width / nw, r.height / nh), [fx, fy] = getComputedStyle(img).objectPosition.split(' ').map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
  let box = [r.left, r.top, r.right, r.bottom]; for (let e = el; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e), q = e.getBoundingClientRect(); if (c.clipPath.startsWith('inset')) { const [t, rt, b, l] = inset(c.clipPath); box = [Math.max(box[0], q.left + l * k), Math.max(box[1], q.top + t * k), Math.min(box[2], q.right - rt * k), Math.min(box[3], q.bottom - b * k)]; } if (c.overflowX !== 'visible') box = [Math.max(box[0], q.left), Math.max(box[1], q.top), Math.min(box[2], q.right), Math.min(box[3], q.bottom)]; }
  box = [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(innerWidth, box[2]), Math.min(innerHeight, box[3])]; if (box[2] - box[0] < 2 || box[3] - box[1] < 2) return null;
  return { src: img.currentSrc || img.src, nw, nh, s, x: r.left + (r.width - nw * s) * fx, y: r.top + (r.height - nh * s) * fy, box };
}
/** A cut-out is four numbers, moved as numbers: a tween of the inset() text itself jumps at the end instead of moving. */
const SIDES = ['t', 'r', 'b', 'l'], cuts = new WeakMap(), put = (el, c) => { el.style.clipPath = `inset(${SIDES.map((k) => px(c[k])).join(' ')})`; }, four = (v) => Object.fromEntries(SIDES.map((k, i) => [k, Math.max(0, v[i])]));
export const cutNow = (el, v) => { const c = cuts.get(el) || {}; cuts.set(el, c); window.gsap?.killTweensOf(c); Object.assign(c, four(v)); put(el, c); };
export const cutBy = (tl, el, v, vars = {}, when) => { const c = cuts.get(el); return tl.to(c, { ...vars, ...four(v), onUpdate: () => put(el, c), overwrite: 'auto' }, when); };
const at = (v, n = v) => { const s = (v.s * v.nw) / n.nw; return { x: v.x, y: v.y, scale: s }; };
const hole = (v, n = v) => { const s = (v.s * v.nw) / n.nw; return [(v.box[1] - v.y) / s, n.nw - (v.box[2] - v.x) / s, n.nh - (v.box[3] - v.y) / s, (v.box[0] - v.x) / s]; };
export const rectOf = (el) => { const r = el?.getBoundingClientRect(); return r?.width && r.bottom > 0 && r.top < innerHeight ? [r.left, r.top, r.right, r.bottom] : null; };
const cutTo = ([l, t, r, b]) => [t, innerWidth - r, innerHeight - b, l];
const layer = () => { const o = document.createElement('div'); o.className = 'cross'; o.setAttribute('aria-hidden', 'true'); document.body.append(o); return o; };
const add = (o, v, cls = '') => { const i = new Image(); i.src = v.src; i.className = `cross-pic ${cls}`; i.style.cssText = `width:${v.nw}px;height:${v.nh}px`; o.append(i); gsap.set(i, at(v)); cutNow(i, hole(v)); return i; };
const pane = (o, cls, box) => { const d = document.createElement('div'); d.className = `cross-pane ${cls}`; o.append(d); cutNow(d, cutTo(box)); return d; };

/** Leaving a page: its photograph, its pink and its small slices are lifted onto a layer above everything. */
export function lift({ photo, pink, slices = [], ground = '' }) {
  if (!able()) return null; const p = seen(photo); if (!p) return null;
  const o = layer(), all = [0, 0, innerWidth, innerHeight]; if (ground) pane(o, 'cross-night', all); const g = ground && pane(o, ground, all); if (g) gsap.set(g, { autoAlpha: 0 });
  const k = pink && pane(o, 'cross-pink', pink), small = slices.map((e) => seen(e)).filter(Boolean).map((v) => ({ v, el: add(o, v) })), pic = add(o, p); return { o, g, k, small, pic, p };
}
/** Arriving: the same three things settle where the new page has them, then the page's own copies take over. */
export async function settle(l, { photo, pink, slices = [], heads = [], time = 0.5, open = false }) {
  if (!l) return; await frame(); const to = seen(photo), own = open ? [] : [photo, pink, ...slices].filter((e) => e?.classList), gone = () => { own.forEach((e) => e.classList.remove('is-away')); l.o.remove(); };
  if (!to) { await gsap.to(l.o, { autoAlpha: 0, duration: 0.18 }); gone(); return; }
  const t = gsap.timeline({ defaults: { duration: time, ease: 'power3.inOut' } }), box = pink && rectOf(pink), left = [...slices];
  own.forEach((e) => e.classList.add('is-away'));
  if (l.g && open) { gsap.set(l.g, { autoAlpha: 1 }); cutNow(l.g, cutTo(l.p.box)); cutBy(t, l.g, [0, 0, 0, 0], { duration: time * 0.74 }, 0); }
  t.to(l.pic, at(to, l.p), 0); cutBy(t, l.pic, hole(to, l.p), {}, 0); if (l.k) { if (box) cutBy(t, l.k, cutTo(box), {}, 0); else t.to(l.k, { autoAlpha: 0, duration: 0.2 }, 0); }
  l.small.forEach(({ v, el }, i) => { const e = left.find((x) => name(x) === name(v)), w = e && seen(e); if (w) { t.to(el, at(w, v), i * 0.012); cutBy(t, el, hole(w, v), {}, i * 0.012); } else t.to(el, { y: v.y + 57, autoAlpha: 0, duration: 0.26, ease: 'power2.in' }, 0); });
  if (heads.length) t.fromTo(heads, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.2, ease: 'power2.out', stagger: 0.02, clearProps: 'all' }, time * 0.72);
  if (open) t.to(l.o, { autoAlpha: 0, duration: 0.15, ease: 'none' }, time * 0.74); await t; gone();
}
const name = (x) => decodeURIComponent((x.src ? x.src : x.querySelector?.('img')?.src || '').split('/').pop().replace(/^\d+px-/, '').split('?')[0]);

/** An element grows out of a smaller rectangle into its own place. The picture keeps its proportions: it is scaled evenly and cropped, never squeezed. */
export function growFrom(el, r, { duration = 0.42, delay = 0, done } = {}) {
  const b = el.getBoundingClientRect(); if (!able() || !r || !b.width || !r.width) { done?.(); return; } const s = Math.max(r.width / b.width, r.height / b.height), ix = (b.width - r.width / s) / 2, iy = (b.height - r.height / s) / 2, move = { duration, delay, ease: 'power3.inOut' };
  gsap.set(el, { transformOrigin: '0 0', x: r.left - b.left - ix * s, y: r.top - b.top - iy * s, scale: s, zIndex: 5 }); cutNow(el, [iy, ix, iy, ix]); gsap.to(el, { x: 0, y: 0, scale: 1, ...move, onComplete: () => { gsap.set(el, { clearProps: 'transform,transformOrigin,zIndex' }); el.style.clipPath = ''; done?.(); } }); cutBy(gsap, el, [0, 0, 0, 0], move);
}
/** A copy of what is in rectangle r lifts, then lands in the slot at t, cropped on the way. Resolves when it has landed. */
export function flyTo(html, r, t, { duration = 0.34 } = {}) {
  if (!able() || !r?.width || !t?.width) return Promise.resolve(); const f = document.createElement('i'); f.className = 'flyer'; f.setAttribute('aria-hidden', 'true'); f.innerHTML = html; f.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; document.body.append(f);
  const s = Math.max(t.width / r.width, t.height / r.height), ix = (r.width - t.width / s) / 2, iy = (r.height - t.height / s) / 2, move = { duration, ease: 'power3.inOut' }; cutNow(f, [0, 0, 0, 0]); gsap.set(f, { transformOrigin: '0 0' });
  return new Promise((ok) => { const end = () => { f.remove(); ok(); }, spare = setTimeout(end, 1200), tl = gsap.timeline({ onComplete: () => { clearTimeout(spare); end(); } }); tl.to(f, { y: -6, duration: 0.08, ease: 'power2.out' }, 0).to(f, { x: t.left - r.left - ix * s, y: t.top - r.top - iy * s, scale: s, ...move }, 0.08); cutBy(tl, f, [iy, ix, iy, ix], move, 0.08); });
}
