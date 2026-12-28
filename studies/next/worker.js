import { arrange, mealtimes, suggest, tryOrders } from './balance.js';
import { packFor } from '../../app/js/travel.js';
import { createRouter } from './transit/router.js';
import { gapsOf, ideasFor } from './discover/ideas.js';
import la from '../../app/data/la.js';

// Timetables load once, only for a trip inside an area we have one for. Anywhere else travel stays estimated.
let areas = null; const routers = new Map();
async function routerFor(p) {
  try {
    areas ||= await (await fetch(new URL('./transit/networks.json', import.meta.url))).json(); const a = areas.find((n) => p.lat >= n.box[0] && p.lng >= n.box[1] && p.lat <= n.box[2] && p.lng <= n.box[3]); if (!a) return null;
    if (!routers.has(a.id)) routers.set(a.id, fetch(new URL(`./transit/${a.file}`, import.meta.url)).then((r) => { if (!r.ok) throw new Error('timetable'); return r.json(); }).then(createRouter)); return await routers.get(a.id);
  } catch { routers.clear(); return null; }
}
/** Only the journeys actually in the plan carry their path, for the map. */
const drawn = (days, router) => { if (router) for (const d of Object.values(days || {})) for (const l of d?.home ? [...d.stops, d.home] : []) for (const s of l.option.steps) for (const r of s.transit?.legs || []) if (r.kind === 'ride' && !r.path) r.path = router.path(r); return days; };
const JOBS = {
  plan: ({ trip }, pack, router) => { const plan = arrange(trip, pack, router); drawn(plan.days, router); return { plan, info: router?.info || null }; },
  suggest: ({ trip, plan }, pack, router) => ({ tips: suggest(trip, plan, pack, router) }),
  try: ({ trip, orders, moved }, pack, router) => tryOrders(trip, orders, moved, pack, router),
  ideas: (data, pack, router) => ({ ideas: ideasFor(data, pack, router) }),
};
self.onmessage = async ({ data }) => {
  try { data.trip = mealtimes(data.trip); const router = await routerFor(data.trip.hotel); self.postMessage({ id: data.id, timed: Boolean(router), ...JOBS[data.job](data, packFor(data.trip.hotel, [la]), router) }); } catch (error) { self.postMessage({ id: data.id, error: String(error?.stack || error) }); }
};
