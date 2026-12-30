"""Is a city pack ready? python3 -I report.py [city]   Prints what each pack holds and what stops it from being switched on."""
import json,pathlib,sys,collections,datetime
H=pathlib.Path(__file__).resolve().parent; SHUTS={'food','cafe','bar','shop'}; GROUP={'museum':'sights','gallery':'sights','sight':'sights','view':'sights','food':'food','cafe':'food','bar':'evenings','show':'evenings','shop':'shops','area':'neighbourhoods and outdoors','park':'neighbourhoods and outdoors'}
NEED={'sights':8,'food':6,'evenings':3,'shops':2,'neighbourhoods and outdoors':5}
def one(c):
    d=json.loads((H/'data'/f'{c}.json').read_text()); P=d['places']; ids={p['id'] for p in P}; ok=[p for p in P if p['type'] not in SHUTS or p['verified']]; n=collections.Counter(GROUP.get(p['type'],'?') for p in ok); stop=[]; warn=[]
    for p in P:
        for k in ('id','name','type','area','lat','lng','stay','note','sources'):
            if not p.get(k): stop.append(f"{p['id']} has no {k}")
        if p['type'] not in GROUP: stop.append(f"{p['id']}: unknown type {p['type']}")
        if abs(p['lat']-d['lat'])>.6 or abs(p['lng']-d['lng'])>.6: stop.append(f"{p['id']} is far from the city")
        if p.get('photo') and not (p['photo'].get('by') and p['photo'].get('license') and p['photo'].get('page')): stop.append(f"{p['id']}: photograph without credit")
        if p['verified'] and (datetime.date.today()-datetime.date.fromisoformat(p['verified'])).days>120: warn.append(f"{p['name']} was last confirmed {p['verified']}")
    if len(ids)!=len(P): stop.append('two places share an id')
    for k,v in NEED.items():
        if n[k]<v: warn.append(f"only {n[k]} of {v} {k}")
    f=H/'stories'/f'{c}.json'
    if not f.exists(): stop.append('no stories file')
    else:
        good={p['id'].split(':')[1] for p in ok}
        for s in json.loads(f.read_text())['stories']:
            miss=[x for x in s['places'] if x not in good]
            if miss: stop.append(f"story “{s['title']}” names {', '.join(miss)}, which we do not suggest")
            if len(s['places'])<3: stop.append(f"story “{s['title']}” has fewer than three places")
    print(f"\n{d['name']}: {len(ok)} suggested of {len(P)}. {dict(n)}. Photographs {sum(bool(p['photo']) for p in ok)}. Hours {sum(bool(p['hours']) for p in ok)}."); [print('  STOP',x) for x in stop]; [print('  thin',x) for x in warn]; return not stop
r=[one(c) for c in (sys.argv[1:] or sorted(p.stem for p in (H/'data').glob('*.json')))]; sys.exit(not all(r))
