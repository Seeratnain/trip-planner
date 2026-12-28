// The day's stops on a free OpenFreeMap base map. The app keeps working if the map cannot load.
const STYLE = 'https://tiles.openfreemap.org/styles/positron';
let map = null;
let markers = [];
let ready = false;
let pending = null;

export function drawMap(trip, day) {
  const note = document.getElementById('mapNote');
  if (!window.maplibregl) {
    if (document.readyState !== 'complete') { window.addEventListener('load', () => drawMap(trip, day), { once: true }); return; }
    note.textContent = 'The map could not load. Your plan still works.';
    note.hidden = false;
    return;
  }
  if (!map) {
    try {
      map = new maplibregl.Map({ container: 'map', style: STYLE, center: [trip.hotel.lng, trip.hotel.lat], zoom: 10, attributionControl: { compact: true } });
    } catch {
      note.textContent = 'This browser cannot show the map. Your plan still works.';
      note.hidden = false;
      return;
    }
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    map.on('load', () => { ready = true; document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); if (pending) paint(...pending); });
  }
  map.resize();
  pending = [trip, day];
  pins(trip, day);
  if (ready) paint(trip, day);
}

function pin(point, text, kind, label) {
  const el = document.createElement('div');
  el.className = `pin ${kind}`;
  el.textContent = text;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  markers.push(new maplibregl.Marker({ element: el }).setLngLat([point.lng, point.lat]).addTo(map));
}

function pins(trip, day) {
  markers.forEach((m) => m.remove());
  markers = [];
  const points = [trip.hotel];
  pin(trip.hotel, 'H', 'pin--home', `Hotel: ${trip.hotel.name}`);
  const lots = new Map();
  day?.stops.forEach((s, i) => {
    pin(s.place, String(i + 1), '', `Stop ${i + 1}: ${s.place.name}`);
    points.push(s.place);
    if (s.option.lot) lots.set(s.option.lot.id, s.option.lot);
  });
  for (const lot of lots.values()) { pin(lot, 'P', 'pin--car', `Car parked at ${lot.name}`); points.push(lot); }
  const box = points.reduce((b, p) => b.extend([p.lng, p.lat]), new maplibregl.LngLatBounds());
  map.fitBounds(box, { padding: 44, maxZoom: 14, animate: false });
}

function paint(trip, day) {
  const css = getComputedStyle(document.documentElement);
  const legs = day?.home ? [...day.stops, day.home] : [];
  const features = legs.flatMap((l) => l.option.steps).filter((s) => s.kind !== 'park').map((s) => ({
    type: 'Feature', properties: { drive: s.kind === 'drive' },
    geometry: { type: 'LineString', coordinates: [[s.from.lng, s.from.lat], [s.to.lng, s.to.lat]] },
  }));
  const data = { type: 'FeatureCollection', features };
  if (map.getSource('legs')) { map.getSource('legs').setData(data); return; }
  map.addSource('legs', { type: 'geojson', data });
  const ink = rgb(css.getPropertyValue('--color-ink'));
  const live = rgb(css.getPropertyValue('--color-accent'));
  map.addLayer({ id: 'drive', type: 'line', source: 'legs', filter: ['get', 'drive'], paint: { 'line-color': ink, 'line-width': 3 } });
  map.addLayer({ id: 'other', type: 'line', source: 'legs', filter: ['!', ['get', 'drive']], paint: { 'line-color': live, 'line-width': 3, 'line-dasharray': [2, 1.5] } });
}

// The map library does not read oklch(), so let a canvas convert the token.
function rgb(color) {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  c.fillStyle = color.trim();
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}
