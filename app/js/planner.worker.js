import { planTrip } from './planner.js';
import { packFor } from './travel.js';
import la from '../data/la.js';

const PACKS = [la];
self.onmessage = ({ data }) => {
  try {
    const pack = packFor(data.trip.hotel, PACKS);
    self.postMessage({ id: data.id, plan: planTrip(data.trip, pack) });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
