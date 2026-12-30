"""Writes confirmed.txt into the city files. Run it after build.py and check.py. python3 -I confirm.py"""
import json,pathlib
H=pathlib.Path(__file__).resolve().parent; D={}
for line in (H/'confirmed.txt').read_text().splitlines():
    if not line.strip() or line[0]=='#': continue
    i,day,page,hours,_=[x.strip() for x in line.split('|')]; c=i.split(':')[0]; d=D.setdefault(c,json.loads((H/'data'/f'{c}.json').read_text())); p=next((p for p in d['places'] if p['id']==i),None)
    if not p: print('not in the file:',i); continue
    p.update(verified=day,verifiedBy=page); p['website']=p['website'] or ('' if '.gov.' in page else page)
    if hours and not p['hours']: p['hours']=hours; p['hoursChecked']=day; p['sources']=[*p['sources'],page]
for c,d in D.items(): (H/'data'/f'{c}.json').write_text(json.dumps(d,ensure_ascii=False,indent=1)); print(c,'written')
