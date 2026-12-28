import { arrange, suggest, tryOrders } from './balance.js';
import { packFor } from '../../app/js/travel.js';
import la from '../../app/data/la.js';
const JOBS = {
  plan: ({ trip }, pack) => { const plan = arrange(trip, pack); return { plan }; },
  suggest: ({ trip, plan }, pack) => ({ tips: suggest(trip, plan, pack) }),
  try: ({ trip, orders, moved }, pack) => tryOrders(trip, orders, moved, pack),
};
self.onmessage = ({ data }) => {
  try { self.postMessage({ id: data.id, ...JOBS[data.job](data, packFor(data.trip.hotel, [la])) }); } catch (error) { self.postMessage({ id: data.id, error: String(error?.stack || error) }); }
};
