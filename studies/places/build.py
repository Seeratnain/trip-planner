"""Builds one city's place file from a hand-written seed list and open sources. python3 -I build.py new-york [cache folder] [--add]
--add looks up only the seeds the file does not have yet and leaves every existing place exactly as it is.
Position, hours, address, website and last check come from OpenStreetMap; closures, websites and pictures from Wikidata and Wikimedia Commons.
Anything the sources do not say stays empty: it is never filled in by guessing. Seeds hold our own choices and words."""
import json, re, sys, time, unicodedata, urllib.parse, urllib.request, datetime, pathlib, math
HERE = pathlib.Path(__file__).resolve().parent; UA = {'User-Agent': 'trip-planner-prototype/0.1'}; TODAY = datetime.date.today().isoformat()
ADD = '--add' in sys.argv; ARGS = [a for a in sys.argv[1:] if a != '--add']; CACHE = pathlib.Path(ARGS[1]) if len(ARGS) > 1 else HERE / '.cache'; CACHE.mkdir(parents=True, exist_ok=True)
def get(url, key, gap=0):
    f = CACHE / (re.sub(r'\W+', '-', key)[:150] + '.json')
    if f.exists(): return json.loads(f.read_text())
    time.sleep(gap)
    for n in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: d = json.load(r); break
        except Exception as e:
            if n == 2: print('  no answer', key, e); return None
            time.sleep(4 * (n + 1))
    f.write_text(json.dumps(d)); return d
q = urllib.parse.urlencode
def search(words, near=None):
    pin = re.fullmatch(r'(node|way|relation)/(\d+)', words) # the seed names one exact place, for names a search gets wrong
    if pin: return get('https://nominatim.openstreetmap.org/lookup?' + q({'osm_ids': pin[1][0].upper() + pin[2], 'format': 'jsonv2', 'extratags': 1, 'addressdetails': 1, 'accept-language': 'en'}), 'osm ' + words, 1.2) or []
    p = {'q': words, 'format': 'jsonv2', 'limit': 4, 'extratags': 1, 'addressdetails': 1, 'accept-language': 'en'}
    if near: p.update(viewbox=f'{near[1]-.6},{near[0]+.5},{near[1]+.6},{near[0]-.5}', bounded=1)
    return get('https://nominatim.openstreetmap.org/search?' + q(p), 'osm ' + words, 1.2) or []
def plain(s): return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()).strip()
def km(a, b): return math.hypot((a[0]-b[0])*111, (a[1]-b[1])*111*math.cos(math.radians(a[0])))
def entity(ids):
    out = {}
    for i in range(0, len(ids), 40):
        d = get('https://www.wikidata.org/w/api.php?' + q({'action': 'wbgetentities', 'ids': '|'.join(ids[i:i+40]), 'props': 'claims|sitelinks', 'format': 'json'}), f'wd {TODAY} ' + '-'.join(ids[i:i+40]), .5)
        out.update((d or {}).get('entities', {}))
    return out
def claim(e, p):
    for c in e.get('claims', {}).get(p, []):
        v = c.get('mainsnak', {}).get('datavalue', {}).get('value')
        if v and c.get('rank') != 'deprecated': return v
def pictures(files):
    out = {}
    for i in range(0, len(files), 30):
        d = get('https://commons.wikimedia.org/w/api.php?' + q({'action': 'query', 'titles': '|'.join('File:' + f for f in files[i:i+30]), 'prop': 'imageinfo', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': 960, 'format': 'json'}), 'pic ' + '-'.join(files[i:i+30]), .5) or {}
        norm = {n['to']: n['from'] for n in d.get('query', {}).get('normalized', [])}
        for p in d.get('query', {}).get('pages', {}).values():
            x = (p.get('imageinfo') or [None])[0]
            if not x: continue
            m = x['extmetadata']; strip = lambda k: re.sub(r'\s+', ' ', re.sub('<[^>]+>', '', m.get(k, {}).get('value', ''))).strip()
            lic = strip('LicenseShortName')
            if not re.match(r'(CC0|CC BY|Public domain|No restrictions|PDM)', lic, re.I): continue
            out[plain(p['title'][5:])] = {'src': x['thumburl'], 'w': x['width'], 'h': x['height'], 'by': strip('Artist')[:80] or 'Unknown', 'license': lic, 'page': x['descriptionurl']}
    return out
def main(city):
    head, rows = None, []
    for line in (HERE / 'seeds' / f'{city}.txt').read_text().splitlines():
        if not line.strip() or line[0] == '#': continue
        c = [x.strip() for x in line.lstrip('@').split('|')]
        if line[0] == '@': head = c
        else: rows.append(c)
    name, words, country, zone = [head[0].replace('city ', '', 1), *head[1:4]]
    c = max(search(words), key=lambda x: x['importance']); centre = (float(c['lat']), float(c['lon'])); places, missing = [], []
    before = json.loads((HERE / 'data' / f'{city}.json').read_text()) if ADD else None; had = {p['id'] for p in before['places']} if ADD else set()
    if ADD: rows = [r for r in rows if f"{city}:{re.sub(' ', '-', plain(r[0]))}" not in had]
    for r in rows:
        label, words, kind, area, stay, tags, note = r[:7]
        hits = search(words, centre) or search(f'{label}, {name}', centre)
        hits = [h for h in hits if km(centre, (float(h['lat']), float(h['lon']))) < 60]
        want = set(plain(label).split()) - {'the', 'of', 'and', 'new', 'york', 'museum', 's'}
        good = [h for h in hits if kind == 'area' or re.match(r'(node|way|relation)/', words) or want & set(plain(h.get('name') or '').split())]
        if not good: missing.append(label); continue
        h = good[0]; t, a = h.get('extratags') or {}, h.get('address') or {}
        gone = [k for k in t if re.match(r'(disused|abandoned|demolished|was|closed)(:|$)', k)] or t.get('end_date')
        places.append({'id': f"{city}:{re.sub(' ', '-', plain(label))}", 'name': label, 'type': kind, 'area': area, 'lat': round(float(h['lat']), 5), 'lng': round(float(h['lon']), 5), 'address': ' '.join(x for x in [a.get('house_number'), a.get('road')] if x) if kind != 'area' else '',
          'stay': int(stay), 'tags': tags.split(','), 'note': note, 'hours': t.get('opening_hours', ''), 'hoursChecked': max([t.get(k, '') for k in ('check_date:opening_hours', 'opening_hours:check_date', 'check_date', 'survey:date')]),
          'website': t.get('website') or t.get('contact:website') or '', 'sources': [f"https://www.openstreetmap.org/{h['osm_type']}/{h['osm_id']}"], '_wd': t.get('wikidata'), '_gone': bool(gone)})
    es = entity([p['_wd'] for p in places if p['_wd']]); files = {}
    for p in places:
        e = es.get(p['_wd'] or '', {}); closed = claim(e, 'P576') or claim(e, 'P3999')
        if closed: p['_gone'] = True
        if e: p['sources'].append(f"https://www.wikidata.org/wiki/{p['_wd']}"); p['website'] = p['website'] or claim(e, 'P856') or ''
        if claim(e, 'P18'): files[p['id']] = claim(e, 'P18')
    pics = pictures(sorted(set(files.values())))
    for p in places: p['photo'] = pics.get(plain(files.get(p['id'], ''))) if p['id'] in files else None
    out = [p for p in places if not p['_gone']]
    old = HERE / 'data' / f'{city}.json'; kept = {p['id']: p for p in json.loads(old.read_text())['places']} if old.exists() else {}
    for p in out: # what a person confirmed is kept when the file is rebuilt
        for k in ('verified', 'verifiedBy', 'photo_'): 
            if kept.get(p['id'], {}).get(k): p[k] = kept[p['id']][k]
        p.setdefault('verified', ''); del p['_wd'], p['_gone']
    if ADD:
        for p in out: p['added'] = TODAY
        before['places'] += out; before['built'] = TODAY; old.write_text(json.dumps(before, ensure_ascii=False, indent=1))
    else: old.write_text(json.dumps({'id': city, 'name': name, 'country': country, 'zone': zone, 'lat': centre[0], 'lng': centre[1], 'built': TODAY, 'places': out}, ensure_ascii=False, indent=1))
    print(f"{name}: {len(out)} of {len(rows)}. Not found: {missing}. Gone: {[p['name'] for p in places if p.get('_gone')]}")
    print('no hours:', [p['name'] for p in out if not p['hours'] and p['type'] not in ('area', 'park')]); print('no photo:', [p['name'] for p in out if not p['photo']])
main(ARGS[0])
