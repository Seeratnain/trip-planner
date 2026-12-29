// The Los Angeles sample: what somebody saved, and one booking. The landing page and the app both open this same trip.
const la = (x) => `los-angeles:${x}`;
export const CONCERT = { id: 'own:concert', name: 'Concert at Disney Hall', type: 'show', area: 'Downtown', address: '111 South Grand Avenue', lat: 34.05543, lng: -118.24991, stay: 120, tags: [], hours: '', note: '', sources: [], parking: 'hard' };
export const HOTEL = { name: 'Hotel Erwin', lat: 33.98693, lng: -118.47252, address: '1697 Pacific Avenue, Venice' };
export const sampleState = (start) => ({
  city: 'los-angeles', sample: true, days: 3, start, hotel: HOTEL, car: true, made: true, own: [CONCERT],
  saved: ['griffith-observatory', 'the-getty-center', 'the-broad', 'grand-central-market', 'santa-monica-pier', 'venice-canals', 'olvera-street', 'academy-museum-of-motion-pictures', 'echo-park-lake'].map(la).concat(CONCERT.id),
  booked: { [CONCERT.id]: 1170 }, pin: { [CONCERT.id]: 1 }, after: {}, stay: {}, hold: {}, legModes: {}, refused: [], asks: [],
});
