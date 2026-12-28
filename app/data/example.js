// Example trip. Locations: OpenStreetMap. Visit lengths, hours and closed days are sample values: check before you go.
const p = (id, name, lat, lng, priority, duration, extra = {}) => ({
  id, name, lat, lng, priority, duration, open: null, close: null, closedDays: [],
  fixedTime: null, day: null, parking: 'normal', link: '', address: '', ...extra,
});

export default (startDate) => ({
  name: 'Los Angeles long weekend',
  example: true,
  hotel: { name: 'The Culver Hotel', lat: 34.02378, lng: -118.3942 },
  startDate, days: 3, hasCar: true, dayStart: 540, dayEnd: 1350, lots: [], legModes: {},
  places: [
    p('ex1', 'Griffith Observatory', 34.11822, -118.30029, 'must', 120, { open: 720, close: 1320, closedDays: [1], parking: 'hard' }),
    p('ex2', 'The Getty Center', 34.07727, -118.47414, 'must', 150, { open: 600, close: 1050, closedDays: [1], parking: 'easy' }),
    p('ex3', 'The Broad', 34.05446, -118.25059, 'must', 90, { open: 660, close: 1020, closedDays: [1], parking: 'hard' }),
    p('ex4', 'Grand Central Market', 34.05073, -118.2488, 'want', 60, { open: 480, close: 1260, parking: 'hard' }),
    p('ex5', 'The Last Bookstore', 34.04767, -118.24972, 'want', 45, { open: 660, close: 1200, parking: 'hard' }),
    p('ex6', 'Santa Monica Pier', 34.0089, -118.4974, 'must', 90, { parking: 'hard' }),
    p('ex7', 'Venice Canals', 33.9836, -118.4676, 'want', 45),
    p('ex8', 'LACMA', 34.06374, -118.35894, 'want', 120, { open: 660, close: 1080, closedDays: [3] }),
    p('ex9', 'Hollywood Walk of Fame', 34.10166, -118.34176, 'maybe', 45, { parking: 'hard' }),
    p('ex10', 'Olvera Street', 34.05746, -118.23792, 'maybe', 45, { open: 600, close: 1140 }),
    p('ex11', 'Concert at Disney Hall', 34.05543, -118.24991, 'must', 120, { fixedTime: 1170, day: 1, parking: 'hard' }),
  ],
});
