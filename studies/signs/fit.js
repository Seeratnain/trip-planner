// The signature: a name painted to fill its sign. Letters widen or narrow (62% to 125%) until the line is full; only then does the size change.
const FACE = '800 100px Archivo', probe = document.createElement('span'); probe.className = 'probe'; probe.setAttribute('aria-hidden', 'true');
const known = new Map(), SMALL = /^(of|the|and|&|at|la|de|no\.?|ka)$/i;
/** Width of a line at 100px for the narrowest, ordinary and widest letters. */
function measure(t) {
  if (!known.has(t)) { probe.isConnected || document.body.append(probe); probe.textContent = t; known.set(t, [62, 100, 125].map((w) => { probe.style.fontStretch = `${w}%`; return probe.getBoundingClientRect().width / 100; })); } return known.get(t);
}
/** {size, stretch} that fills `width` with this line, starting from `size`. */
function solve(t, width, size, grow) {
  const [a, b, c] = measure(t), want = width / size; if (want <= a) return { size: width / a, stretch: 62 }; if (want >= c) return { size: Math.min(size * grow, width / c), stretch: 125 };
  return { size, stretch: want < b ? 62 + ((want - a) / (b - a)) * 38 : 100 + ((want - b) / (c - b)) * 25 };
}
/** The way of breaking a name over one to `max` lines that fills best at close to the asked size. */
function breaks(name, width, size, max, grow) {
  const w = name.split(/\s+/); let best = null;
  const go = (from, lines) => {
    if (from === w.length) { let bad = lines.length * 0.12; const fits = lines.map((l) => solve(l, width, size, grow)); lines.forEach((l, i) => { const f = fits[i], [, , c] = measure(l); if (f.size < size) bad += ((size - f.size) / size) * 5; if (c * f.size < width * 0.97) bad += 1.2 * (1 - (c * f.size) / width) + 0.3; bad += Math.max(0, f.size / size - 1) * 0.5; if (SMALL.test(l)) bad += 1.5; if (SMALL.test(l.split(' ').at(-1)) && i < lines.length - 1) bad += 0.25; }); if (!best || bad < best.bad) best = { bad, lines, fits }; return; }
    if (lines.length === max) return; for (let to = from + 1; to <= w.length; to++) go(to, [...lines, w.slice(from, to).join(' ')]);
  }; go(0, []); return best;
}
let ready = null;
/** Measuring before the face arrives gives overflowing signs, so nothing is fitted until it has. */
export const faceReady = () => (ready ||= Promise.all([62, 100, 125].map((s) => document.fonts.load(FACE.replace('100px', `${s === 62 ? 'condensed ' : ''}100px`), 'AZ'))).then(() => document.fonts.ready).catch(() => {}));
export function fit(root) {
  const list = [...(root.matches?.('.sign') ? [root] : []), ...root.querySelectorAll('.sign')], width = list.map((el) => el.clientWidth);
  list.forEach((el, i) => { if (!width[i] || el.fitted === width[i]) return; el.fitted = width[i];
    const cs = el.dataset, name = cs.name.toUpperCase(), grow = Number(cs.grow || 1.7), box = getComputedStyle(el), pad = parseFloat(box.paddingLeft) + parseFloat(box.paddingRight), size = Number(innerWidth >= 1000 ? cs.w || cs.s : cs.s), { lines, fits } = breaks(name, width[i] - pad - 1, size, Math.min(Number(cs.lines || 3), name.split(/\s+/).length), grow);
    el.innerHTML = lines.map((l, k) => `<span style="font-size:${(Math.floor(fits[k].size * 20) / 20).toFixed(2)}px;font-stretch:${(Math.floor(fits[k].stretch * 10) / 10).toFixed(1)}%">${l.replace(/&/g, '&amp;')}</span>`).join(''); });
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Hidden from assistive technology: the button or heading around it says the name in ordinary letters. */
export const sign = (name, s, { w = s, lines = 3, grow = 1.7, cls = '' } = {}) => `<span class="sign ${cls}" aria-hidden="true" data-name="${esc(name)}" data-s="${s}" data-w="${w}" data-lines="${lines}" data-grow="${grow}">${esc(name)}</span>`;
let last = 0; addEventListener('resize', () => { if (innerWidth === last) return; last = innerWidth; requestAnimationFrame(() => fit(document.body)); });
