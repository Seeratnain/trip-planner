// Travel-time estimates. No paid API: distances are straight-line, scaled to a typical route.
// To use live times later, replace driveMinutes / walkMinutes / transit with a routing service.

const WALK_KMH = 4.8;
const MAX_STATION_WALK_KM = 1.6;
const PARK_AND_WALK_TO_PLATFORM = 10;
export const PARKING_MINUTES = { easy: 4, normal: 9, hard: 18 };

export function km(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export const walkMinutes = (a, b) => (km(a, b) * 1.25 / WALK_KMH) * 60;

export function trafficFactor(minute, weekday) {
  const h = (minute / 60) % 24;
  if (weekday === 0 || weekday === 6) return h >= 10 && h < 19 ? 1.25 : 1;
  if (h >= 7 && h < 9.5) return 1.6;
  if (h >= 15 && h < 19) return 1.7;
  if (h >= 9.5 && h < 15) return 1.25;
  return 1;
}

export function driveMinutes(a, b, minute, weekday) {
  const road = km(a, b) * 1.35;
  const kmh = Math.min(85, 20 + 2 * road);
  return (road / kmh) * 60 * trafficFactor(minute, weekday) + 1;
}

/** The same journey at another time of day: same stops, same car park, updated traffic. */
export function retime(option, minute, weekday) {
  let t = minute;
  const steps = option.steps.map((s) => {
    const minutes = s.kind === 'drive' ? driveMinutes(s.from, s.to, t, weekday) : s.minutes;
    t += minutes;
    return { ...s, minutes };
  });
  return { ...option, steps, minutes: t - minute };
}

export function packFor(point, packs) {
  return packs.find((p) => point.lat >= p.box[0] && point.lng >= p.box[1]
    && point.lat <= p.box[2] && point.lng <= p.box[3]) || null;
}

/** Travel lookups for one trip. Transit answers are cached because they do not vary by time. */
export function createTravel({ pack = null, userLots = [], style = 'fastest' }) {
  const graph = pack ? buildGraph(pack) : null;
  const railFrom = new Map();
  const transitCache = new Map();
  const optionCache = new Map();

  const lots = [
    ...(pack ? pack.lots.map((l) => {
      const [lat, lng] = pack.stations[l.station];
      return { ...l, id: `lot:${l.station}`, name: `${l.station} station`, lat, lng, checked: true };
    }) : []),
    ...userLots.map((l) => ({ ...l, checked: false })),
  ];

  function rail(a, b) {
    if (!graph) return null;
    const near = (p) => graph.stations
      .map((s) => ({ s, w: walkMinutes(p, s) }))
      .filter((x) => km(p, x.s) <= MAX_STATION_WALK_KM)
      .sort((x, y) => x.w - y.w).slice(0, 4);
    let best = null;
    const ends = near(b);
    for (const start of near(a)) {
      if (!railFrom.has(start.s.name)) railFrom.set(start.s.name, ride(graph, start.s.name));
      const reach = railFrom.get(start.s.name);
      for (const end of ends) {
        if (end.s.name === start.s.name) continue;
        const r = reach.get(end.s.name);
        if (!r) continue;
        const minutes = start.w + r.minutes + end.w;
        if (!best || minutes < best.minutes) {
          best = { minutes, kind: 'rail', board: start.s.name, alight: end.s.name, lines: r.lines,
            walk: start.w + end.w };
        }
      }
    }
    return best;
  }

  function transit(a, b) {
    const key = `${a.lat},${a.lng}>${b.lat},${b.lng}`;
    if (transitCache.has(key)) return transitCache.get(key);
    const d = km(a, b) * 1.3;
    // Buses, or any city without a data pack: a plain guess, labelled as such in the app.
    const guess = d < 0.8 ? null : { minutes: 18 + (d / 17) * 60 + (d > 8 ? 10 : 0), kind: 'guess' };
    const r = rail(a, b);
    const best = r && (!guess || r.minutes <= guess.minutes) ? r : guess;
    transitCache.set(key, best);
    return best;
  }

  /**
   * Every sensible way from `from` to `to`, given where the car is now.
   * car: null when the trip has no car, else { id, lat, lng, name }.
   */
  function options(from, to, car, minute, weekday) {
    // Times only change when traffic does, so answers are reused within a traffic band.
    const away = car && car.id !== from.id ? onwardCached(from, car) : null;
    const later = away ? trafficFactor(minute + away.minutes, weekday) : 0;
    const key = `${from.id}>${to.id}|${car?.id}|${trafficFactor(minute, weekday)}|${later}`;
    let found = optionCache.get(key);
    if (!found) {
      found = compute(from, to, car, minute, weekday);
      // "Less driving" makes time behind the wheel count for more. It never changes the shown minutes.
      if (style === 'less') {
        for (const o of found) {
          for (const s of o.steps) {
            if (s.kind === 'drive') o.hassle += s.minutes;
            if (s.kind === 'park' && s.at.id !== 'home') o.hassle += s.minutes;
          }
        }
      }
      optionCache.set(key, found);
    }
    return found;
  }

  const onwardCache = new Map();
  function onwardCached(a, b) {
    const key = `${a.id}>${b.id}`;
    if (!onwardCache.has(key)) onwardCache.set(key, onward(a, b));
    return onwardCache.get(key);
  }

  function compute(from, to, car, minute, weekday) {
    const out = [];
    const carIsHere = car && car.id === from.id;
    const parkAt = (p) => (p.id === 'home' ? 3 : PARKING_MINUTES[p.parking || 'normal']);

    const walk = walkMinutes(from, to);
    if (walk <= 50) {
      out.push({ mode: 'walk', minutes: walk, hassle: walk > 25 ? walk - 25 : 0, car,
        steps: [{ kind: 'walk', minutes: walk, from, to }] });
    }

    const t = transit(from, to);
    if (t) {
      out.push({ mode: 'transit', minutes: t.minutes, hassle: 2, car, guess: t.kind === 'guess',
        steps: [{ kind: 'transit', minutes: t.minutes, from, to, transit: t }] });
    }

    if (carIsHere) {
      const d = driveMinutes(from, to, minute, weekday);
      const p = parkAt(to);
      out.push({ mode: 'drive', minutes: d + p, hassle: 0, car: to,
        steps: [{ kind: 'drive', minutes: d, from, to }, { kind: 'park', minutes: p, at: to }] });

      let best = null;
      const direct = km(from, to);
      for (const lot of lots) {
        // The station must be on the way and save a real share of the drive.
        const out = km(from, lot);
        if (lot.id === from.id || out < 1.2 || out > direct * 0.75 || out + km(lot, to) > direct * 1.4) continue;
        const on = onwardCached(lot, to);
        // Station lots are for riders, so never park there just to walk.
        if (!on || (lot.checked && on.transit?.kind !== 'rail')) continue;
        const dl = driveMinutes(from, lot, minute, weekday);
        const minutes = dl + PARK_AND_WALK_TO_PLATFORM + on.minutes;
        if (!best || minutes < best.minutes) best = { minutes, lot, dl, on };
      }
      if (best) {
        out.push({ mode: 'parkride', minutes: best.minutes, hassle: 5, car: best.lot, lot: best.lot,
          steps: [
            { kind: 'drive', minutes: best.dl, from, to: best.lot },
            { kind: 'park', minutes: PARK_AND_WALK_TO_PLATFORM, at: best.lot },
            { ...best.on, from: best.lot, to },
          ] });
      }
    } else if (car) {
      const back = onwardCached(from, car);
      if (back) {
        const d = car.id === to.id ? 0 : driveMinutes(car, to, minute + back.minutes, weekday);
        if (d) {
          const p = parkAt(to);
          out.push({ mode: 'fetch', minutes: back.minutes + d + p, hassle: 2, car: to,
            steps: [
              { ...back, from, to: car },
              { kind: 'drive', minutes: d, from: car, to },
              { kind: 'park', minutes: p, at: to },
            ] });
        }
      }
    }
    return out;
  }

  // Quickest car-free way between two points. City-pack lots need a real train, not a guess.
  function onward(a, b) {
    const w = walkMinutes(a, b);
    const t = transit(a, b);
    const ride = t && (t.kind === 'rail' || !(a.checked || b.checked)) ? t : null;
    const walkOk = w <= 25;
    if (walkOk && (!ride || w <= ride.minutes)) return { kind: 'walk', minutes: w };
    if (ride) return { kind: 'transit', minutes: ride.minutes, transit: ride };
    return null;
  }

  return { options, transit, lots, pack };
}

function buildGraph(pack) {
  const stations = Object.entries(pack.stations).map(([name, [lat, lng]]) => ({ name, lat, lng }));
  const at = new Map(stations.map((s) => [s.name, s]));
  const edges = new Map(); // "station|line" -> [{ to, minutes }]
  const linesAt = new Map(stations.map((s) => [s.name, []]));
  for (const line of pack.lines) {
    line.stops.forEach((name, i) => {
      linesAt.get(name).push(line.id);
      const list = [];
      for (const j of [i - 1, i + 1]) {
        const next = line.stops[j];
        if (next) list.push({ to: next, minutes: (km(at.get(name), at.get(next)) * 1.1 / (line.kmh || 48)) * 60 + 0.8 });
      }
      edges.set(`${name}|${line.id}`, list);
    });
  }
  return { stations, edges, linesAt };
}

// Shortest ride from one station to all others. Boarding costs a 6 min wait, a change costs 9.
function ride(graph, start) {
  const best = new Map();
  const queue = graph.linesAt.get(start).map((line) => ({ name: start, line, minutes: 6, lines: [line] }));
  const done = new Set();
  while (queue.length) {
    queue.sort((a, b) => b.minutes - a.minutes);
    const cur = queue.pop();
    const key = `${cur.name}|${cur.line}`;
    if (done.has(key)) continue;
    done.add(key);
    if (!best.has(cur.name)) best.set(cur.name, { minutes: cur.minutes, lines: cur.lines });
    for (const e of graph.edges.get(key)) {
      queue.push({ name: e.to, line: cur.line, minutes: cur.minutes + e.minutes, lines: cur.lines });
    }
    for (const line of graph.linesAt.get(cur.name)) {
      if (line !== cur.line) {
        queue.push({ name: cur.name, line, minutes: cur.minutes + 9, lines: [...cur.lines, line] });
      }
    }
  }
  return best;
}
