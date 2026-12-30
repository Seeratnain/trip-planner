// Where saved places belong: our own neighbourhoods first, then whatever sits together, then the rest. Distances only, so every answer can be checked.
import { metres, closest } from './near.js';

export const JOIN = 800, BESIDE = 1200, FAR = 'Further out';
const mid = (l) => ({ lat: l.reduce((s, p) => s + p.lat, 0) / l.length, lng: l.reduce((s, p) => s + p.lng, 0) / l.length });
/** places: what is saved. moved: {id: name}, the traveller's own word, which always wins. Returns [{name, list, lat, lng}], fullest first, "Further out" last. */
export function groupsOf(places, { list = [], districts = [], moved = {} } = {}) {
  const out = new Map(), put = (name, p) => { if (!out.has(name)) out.set(name, []); out.get(name).push(p); }, of = (p) => districts.find((d) => d.areas.includes(p.area))?.name, left = [];
  for (const p of places) {
    if (moved[p.id]) { put(moved[p.id], p); continue; } const mine = of(p); if (mine) { put(mine, p); continue; }
    const by = closest(p, list, 1)[0], d = by && by.m <= JOIN && of(by.p); if (d) put(d, p); else left.push(p);
  }
  // No neighbourhood of ours: the place with most others around it names a group, and so on until nobody has company.
  let rest = left; while (rest.length > 1) {
    const best = rest.map((p) => ({ p, by: rest.filter((o) => o === p || metres(o, p) <= BESIDE) })).sort((a, b) => b.by.length - a.by.length)[0]; if (best.by.length < 2) break;
    best.by.forEach((p) => put(`Near ${best.p.name}`, p)); rest = rest.filter((p) => !best.by.includes(p));
  }
  rest.forEach((p) => put(FAR, p));
  return [...out].map(([name, l]) => ({ name, list: l, ...mid(l) })).sort((a, b) => (a.name === FAR) - (b.name === FAR) || b.list.length - a.list.length);
}
/** Must-visits lead, in the order they were chosen; everything else keeps its order. */
export const mustFirst = (l, must) => [...l].sort((a, b) => must.includes(b.id) - must.includes(a.id));
/** Built around what matters: must-visits within 800 m share a group, the flexible join the nearest one within 2 km. */
export function around(places, must) {
  const heads = places.filter((p) => must.includes(p.id)), groups = []; for (const h of heads) { const g = groups.find((x) => x.heads.some((o) => metres(o, h) <= JOIN)); if (g) g.heads.push(h); else groups.push({ heads: [h], list: [] }); }
  const rest = []; for (const p of places.filter((x) => !must.includes(x.id))) { const near = heads.map((h) => ({ h, m: metres(h, p) })).sort((a, b) => a.m - b.m)[0]; if (near && near.m <= 2000) groups.find((g) => g.heads.includes(near.h)).list.push(p); else rest.push(p); }
  return { groups, rest };
}
/** At most two unsaved places from our own list, close to these, kinds this group lacks first. Always with what they are close to. */
export function closeBy(group, list, saved, kindOf, k = 2) {
  const has = new Set(group.map(kindOf)); return list.filter((p) => !saved.includes(p.id)).map((p) => { const by = closest(p, group, 1)[0]; return { p, by: by?.p, m: by?.m ?? Infinity }; }).filter((x) => x.m <= JOIN).sort((a, b) => has.has(kindOf(a.p)) - has.has(kindOf(b.p)) || a.m - b.m).slice(0, k);
}
