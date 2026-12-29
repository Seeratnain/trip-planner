// A quiet map beside the pictures: where each suggestion is. Saved ones are filled.
import { mapStyle, canMap } from '../shared/kit.js';
export function dots(el, list, { onOpen, saved }) {
  if (!el || !canMap()) return; mapStyle({ land: '#ECEDE6', water: '#CBD9DD', park: '#DCE5D5', road: '#FFFFFF', label: '#5D5A50', streets: true }).then((style) => {
    if (!el.isConnected) return; const c = [list.reduce((a, p) => a + p.lng, 0) / list.length, list.reduce((a, p) => a + p.lat, 0) / list.length], near = list.filter((p) => Math.hypot(p.lng - c[0], p.lat - c[1]) < 0.35), b = near.reduce((x, p) => x.extend([p.lng, p.lat]), new maplibregl.LngLatBounds()), map = new maplibregl.Map({ container: el, style, bounds: b, fitBoundsOptions: { padding: 40, maxZoom: 13 }, dragRotate: false, pitchWithRotate: false, attributionControl: { compact: true } });
    for (const p of list) { const n = document.createElement('button'); n.className = `dot ${saved(p.id) ? 'is-saved' : ''}`; n.setAttribute('aria-label', p.name); n.title = p.name; n.onclick = () => onOpen(p.id); new maplibregl.Marker({ element: n }).setLngLat([p.lng, p.lat]).addTo(map); }
  }).catch(() => el.closest('aside')?.remove());
}
