#!/usr/bin/env python3
"""Turn any GTFS timetable into one compact file the app can route on.

  python3 -I build.py --id la --name "Los Angeles" --out la.json rail=path/rail.zip bus=path/bus.zip

Nothing here is specific to a city. Fares are read from fare_attributes.txt; caps and notes are not in
GTFS, so they can be added by hand with --extra extra.json, which is merged in last.
"""
import argparse, collections, csv, io, json, os, sys, zipfile
csv.field_size_limit(10_000_000)

def rows(z, name):
    if name not in z.namelist(): return
    with z.open(name) as h: yield from csv.DictReader(io.TextIOWrapper(h, 'utf-8-sig'))

def minutes(text):
    h, m, s = text.strip().split(':'); return round(int(h) * 60 + int(m) + int(s) / 60)

def simplify(points, tol):
    """Douglas-Peucker, iterative."""
    keep = {0, len(points) - 1}; todo = [(0, len(points) - 1)]
    while todo:
        a, b = todo.pop(); (ay, ax), (by, bx) = points[a], points[b]
        dy, dx = by - ay, bx - ax; n = (dy * dy + dx * dx) ** .5 or 1e-12; far, at = 0, None
        for i in range(a + 1, b):
            py, px = points[i]
            d = abs(dy * (px - ax) - dx * (py - ay)) / n if n > 1e-9 else ((py - ay) ** 2 + (px - ax) ** 2) ** .5
            if d > far: far, at = d, i
        if at and far > tol: keep.add(at); todo += [(a, at), (at, b)]
    return [points[i] for i in sorted(keep)]

DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split()
p = argparse.ArgumentParser(); p.add_argument('--id', required=True); p.add_argument('--name', required=True); p.add_argument('--out', required=True); p.add_argument('--extra'); p.add_argument('feeds', nargs='+')
a = p.parse_args()
out = dict(version=1, id=a.id, name=a.name, feeds=[], stops=[], routes=[], services=[], patterns=[], shapes={}, fares=[])
service_index = {}

for spec in a.feeds:
    label, path = spec.split('=', 1); z = zipfile.ZipFile(path)
    agency = next(rows(z, 'agency.txt'))
    cal = collections.defaultdict(lambda: dict(mask='0000000', start='', end='', add=[], cut=[]))
    for r in rows(z, 'calendar.txt') or []: cal[r['service_id']].update(mask=''.join(r[d].strip() for d in DAYS), start=r['start_date'], end=r['end_date'])
    for r in rows(z, 'calendar_dates.txt') or []: cal[r['service_id']]['add' if r['exception_type'].strip() == '1' else 'cut'].append(r['date'])
    feed = len(out['feeds']); service = {}
    for sid, c in cal.items():
        c['add'].sort(); c['cut'].sort(); key = (feed, json.dumps(c, sort_keys=True))
        if key not in service_index: service_index[key] = len(out['services']); out['services'].append(dict(feed=feed, **c))
        service[sid] = service_index[key]
    dates = [d for c in cal.values() for d in (c['start'], c['end'], *c['add']) if d]
    out['feeds'].append(dict(name=label, agency=agency['agency_name'], url=agency['agency_url'], tz=agency['agency_timezone'], start=min(dates), end=max(dates)))
    route = {}
    for r in rows(z, 'routes.txt'):
        route[r['route_id']] = len(out['routes']); short = (r.get('route_short_name') or '').strip(); long = (r.get('route_long_name') or '').strip()
        out['routes'].append([short or long, long, int(r['route_type']), (r.get('route_color') or '').strip()])
    raw = {r['stop_id']: r for r in rows(z, 'stops.txt')}; stop = {}
    def stop_of(sid):
        if sid not in stop:
            r = raw[sid]; stop[sid] = len(out['stops']); parent = (r.get('parent_station') or '').strip()
            out['stops'].append([' '.join(r['stop_name'].split()), round(float(r['stop_lat']), 5), round(float(r['stop_lon']), 5), f'{label}:{parent}' if parent else ''])
        return stop[sid]
    trips = {r['trip_id']: r for r in rows(z, 'trips.txt')}
    times = collections.defaultdict(list)
    for r in rows(z, 'stop_times.txt'):
        if r['departure_time'].strip() or r['arrival_time'].strip():
            arr = minutes(r['arrival_time'] or r['departure_time']); dep = minutes(r['departure_time'] or r['arrival_time'])
            times[r['trip_id']].append((int(r['stop_sequence']), r['stop_id'], arr, dep, (r.get('pickup_type') or '0') == '1', (r.get('drop_off_type') or '0') == '1', r.get('stop_headsign') or ''))
    groups = {}; shape_use = collections.Counter()
    for tid, st in times.items():
        t = trips.get(tid)
        if not t or len(st) < 2 or t['service_id'] not in service: continue
        st.sort(); r = route[t['route_id']]
        head = (t.get('trip_headsign') or '').strip() or collections.Counter(x[6] for x in st).most_common(1)[0][0].strip()
        for lead in out['routes'][r][:2] + [head.split(' - ')[0] if ' - ' in head else '']:
            if lead and head.startswith(lead + ' - '): head = head[len(lead) + 3:]
        key = (r, tuple(stop_of(x[1]) for x in st), tuple(i for i, x in enumerate(st) if x[4]), tuple(i for i, x in enumerate(st) if x[5]))
        g = groups.setdefault(key, dict(heads=collections.Counter(), prof={}, trips=collections.defaultdict(list))); g['heads'][head] += 1
        base = st[0][3]; dep = tuple(x[3] - base for x in st); arr = tuple(x[2] - base for x in st)
        g['trips'][(service[t['service_id']], g['prof'].setdefault((dep, arr), len(g['prof'])))].append(base)
        if t.get('shape_id') and out['routes'][r][2] != 3: shape_use[(r, t.get('direction_id') or '0', t['shape_id'])] += 1
    for (r, stops, nob, noa), g in groups.items():
        delta = lambda v: [v[0]] + [y - x for x, y in zip(v, v[1:])]
        prof = [[delta(d)] if d == ar else [delta(d), delta(ar)] for d, ar in g['prof']]
        out['patterns'].append([r, g['heads'].most_common(1)[0][0], list(stops), prof, [[s, pr] + delta(sorted(t)) for (s, pr), t in g['trips'].items()], list(nob), list(noa)])
    # Real track, for trains only: the longest commonly used shape of each route.
    pts = collections.defaultdict(list); wanted = {s for _, _, s in shape_use}
    for r in rows(z, 'shapes.txt') or []:
        if r['shape_id'] in wanted: pts[r['shape_id']].append((int(r['shape_pt_sequence']), float(r['shape_pt_lat']), float(r['shape_pt_lon'])))
    for r in {k[0] for k in shape_use}:
        best = max((k for k in shape_use if k[0] == r), key=lambda k: (len(pts[k[2]]), shape_use[k]))
        line = simplify([(y, x) for _, y, x in sorted(pts[best[2]])], .00006); out['shapes'][r] = [[round(y, 5), round(x, 5)] for y, x in line]
    for r in rows(z, 'fare_attributes.txt') or []:
        out['fares'].append(dict(feed=feed, price=float(r['price']), currency=r['currency_type'], transferMinutes=int(r['transfer_duration'] or 0) // 60, note=(r.get('fare_note') or '').strip()))
if a.extra: out.update(json.load(open(a.extra)))
lat = [s[1] for s in out['stops']]; lng = [s[2] for s in out['stops']]; index = os.path.join(os.path.dirname(os.path.abspath(a.out)), 'networks.json')
nets = [n for n in (json.load(open(index)) if os.path.exists(index) else []) if n['id'] != a.id] + [dict(id=a.id, name=a.name, file=os.path.basename(a.out), box=[round(min(lat), 3), round(min(lng), 3), round(max(lat), 3), round(max(lng), 3)])]
json.dump(nets, open(index, 'w'), indent=1)
json.dump(out, open(a.out, 'w'), separators=(',', ':'), ensure_ascii=False)
print(f"{len(out['stops'])} stops, {len(out['routes'])} routes, {len(out['services'])} services, {len(out['patterns'])} patterns, {sum(len(t) - 2 for q in out['patterns'] for t in q[4])} trips, {os.path.getsize(a.out) / 1e6:.1f} MB", file=sys.stderr)
