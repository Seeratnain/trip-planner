"""Asks each place's own website whether it is still open to visitors, and writes the date it was confirmed. python3 -I check.py new-york [--missing]
A live official site with no closing notice is good evidence, not proof. Places without one stay unconfirmed, and the app does not recommend unconfirmed food, cafes, bars or shops."""
import json,re,sys,datetime,urllib.request,concurrent.futures as cf,pathlib
f=pathlib.Path(__file__).resolve().parent/'data'/f'{sys.argv[1]}.json'
def look(p):
    if not p['website']: return p['name'],'no site',''
    try:
        with urllib.request.urlopen(urllib.request.Request(p['website'],headers={'User-Agent':'Mozilla/5.0'}),timeout=12) as r: raw=r.read(900000).decode('utf8','ignore'); final=r.geturl(); mod=r.headers.get('Last-Modified') or ''
    except Exception as e: return p['name'],'no answer',str(e)[:50]
    t=re.sub(r'\s+',' ',re.sub(r'<(script|style).*?</\1>|<[^>]+>',' ',raw,flags=re.S|re.I)); shut=re.search(r'.{40}(permanently closed|closed (?:our|its) doors|closed permanently|thank you for (?:the|all).{0,20}years|domain (?:is )?for sale).{40}',t,re.I)
    return p['name'],'CLOSED?' if shut else 'live',(shut.group(0) if shut else ' '.join(sorted(set(re.findall(r'\b2026\b|\b2027\b|reserv\w+|order online|open daily|hours',t,re.I)))[:6]))+' '+final[:60]
d=json.loads(f.read_text()); by={p['name']:p for p in d['places']}; todo=[p for p in d['places'] if not p['verified']] if '--missing' in sys.argv else d['places'] # --missing asks only about places never confirmed
with cf.ThreadPoolExecutor(8) as ex:
    for n,state,why in ex.map(look,todo):
        p=by[n]; p['verified']=datetime.date.today().isoformat() if state=='live' else ''; p['verifiedBy']=p['website'] if state=='live' else ''
        if state!='live': print(n,'|',p['type'],'|',state,'|',why)
f.write_text(json.dumps(d,ensure_ascii=False,indent=1)); print(sum(bool(p['verified']) for p in d['places']),'of',len(d['places']),'confirmed')
