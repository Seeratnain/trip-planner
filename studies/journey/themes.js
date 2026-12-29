// The look of the whole product, one entry per theme. `front` names the palette the scroll story uses (colours.js, kept as it is);
// `app` holds the same words every other screen is written in. To add a theme: add an entry here. No page names a colour itself.
import { COLOURS, paint } from './colours.js';
export const THEMES = {
  pink: {
    name: 'Hot pink', front: 'mono',
    app: { 'bg': '#F4F4F2', 'surface': '#FFFFFF', 'ink': '#121314', 'muted': '#55575B', 'brand': '#FF5FA8', 'on-brand': '#121314', 'brand-muted': '#3A1226', 'saved': '#FF5FA8', 'on-saved': '#121314', 'act-b': '#121314', 'on-act-b': '#F4F4F2', 'act': '#121314', 'on-act': '#F4F4F2', 'line': '#D3D4D1', 'edge': '#7B7D81', 'free': '#E4E5E2', 'sea': '#D0D3D4', 'night': '#121314', 'on-night': '#F4F4F2', 'night-quiet': '#B4B6BA', 'night-line': '#3A3C40', 'error': '#B3132B', 'veil': 'rgb(18 19 20 / 0.6)' },
  },
};
export const DEFAULT = 'pink';
/** The theme for this visit. The comparison pages ask for a palette by name (?colour= or ?colours=): those stay exactly as they were. */
export const themeOf = (q) => (q.has('colours') || (q.has('colour') && q.get('colour') !== 'mono') ? null : THEMES[q.get('theme')] ? q.get('theme') : DEFAULT);
export const sheetOf = (k) => `:root { ${Object.entries(THEMES[k].app).map(([n, v]) => `--${n}: ${v};`).join(' ')} }`;
/** Dress every screen, then the front page's story on top. */
export function dress(q = new URLSearchParams(location.search)) {
  const k = themeOf(q); if (!k) return null; let s = document.getElementById('theme'); if (!s) { s = document.createElement('style'); s.id = 'theme'; } document.head.append(s); /* last, so it wins over the base sheet */ s.textContent = sheetOf(k); delete document.documentElement.dataset.colours;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES[k].app.bg); return k;
}
/** The palette of the scroll story: the one asked for, or the theme's own. */
export const paintFront = (q) => { const k = themeOf(q); return paint(k ? THEMES[k].front : COLOURS[q.get('colour')] ? q.get('colour') : 'yellow'); };
