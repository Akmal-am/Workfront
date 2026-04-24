#!/usr/bin/env python3
"""
extract.py — Regenerate src/data.js from Workfront Excel files
Usage: python3 extract.py path/to/OE19.xlsx path/to/OE26.xlsx
"""
import sys, json, pandas as pd, os

def extract(path):
    xl = pd.ExcelFile(path)
    df = pd.read_excel(xl, sheet_name='Sheet1', header=0)
    for c in ['OE Date','Spool Comp Date']:
        if c in df.columns:
            df[c] = pd.to_datetime(df[c], errors='coerce').dt.strftime('%Y-%m-%d').fillna('')
    df = df.fillna('')
    
    KEY = ['ISO Number','BATCH','TR/SEI','Mat. Type','Fluid Code','Line Number',
           'Diam.','Route Type','Eng. Status','Official Edition','OE Date',
           'Spooler Name','Supervisor Name','On Hold','Mapped.OnHold','WM Status',
           'Check by Supervisor','Drawing Amended (Yes/No)','WMOE','MIR ISO',
           'Hold prefab','Material Priority','Shop/Construction Priority',
           'Supervisor comments','SUBCONTRACTOR']
    avail = [c for c in KEY if c in df.columns]
    
    recs = []
    for r in df.to_dict('records'):
        rec = {c: str(r.get(c,'')) for c in avail}
        rec = {k: '' if v in ['nan','NaT','None'] else v for k,v in rec.items()}
        recs.append(rec)
    
    s = {k:0 for k in ['total','current','prev','old','ag','ug','hold','mapped','disp','notdisp','mnh','nmnh','nmh','mh','nomap','mpct','cpct']}
    months = {}
    dm, cm, um = {}, {}, {}
    
    for r in recs:
        s['total'] += 1
        es = r.get('Eng. Status','')
        if es == 'Current': s['current'] += 1
        elif es == 'Prev':  s['prev'] += 1
        else:               s['old'] += 1
        rt = r.get('Route Type','')
        if rt=='AG': s['ag']+=1
        elif rt=='UG': s['ug']+=1
        mo = r.get('Mapped.OnHold','')
        if mo=='Mapped.NoHold': s['mnh']+=1
        elif mo=='NoMapped.NoHold': s['nmnh']+=1
        elif mo=='NoMapped.Hold': s['nmh']+=1
        elif mo=='Mapped.Hold': s['mh']+=1
        if (r.get('On Hold','') or '').strip().lower()=='yes': s['hold']+=1
        mir = r.get('MIR ISO','')
        if mir=='Dispatched': s['disp']+=1
        elif mir=='Not Dispatched': s['notdisp']+=1
        d = r.get('OE Date','')
        if len(d)>=7: months[d[:7]] = months.get(d[:7],0)+1
        sp = r.get('Spooler Name','').strip().upper()
        ch = r.get('Supervisor Name','').strip().upper()
        if sp:
            if sp not in dm: dm[sp]={'cur':0,'prv':0,'old':0,'mapped':0,'nomap':0,'hold':0}
            if es=='Current': dm[sp]['cur']+=1
            elif es=='Prev': dm[sp]['prv']+=1
            else: dm[sp]['old']+=1
            if mo.startswith('Mapped'): dm[sp]['mapped']+=1
            else: dm[sp]['nomap']+=1
            if (r.get('On Hold','') or '').strip().lower()=='yes': dm[sp]['hold']+=1
            if sp not in um: um[sp]={}
            if len(d)>=7:
                m=d[:7]
                if m not in um[sp]: um[sp][m]={'total':0,'current':0,'prev':0,'old':0}
                um[sp][m]['total']+=1
                if es=='Current': um[sp][m]['current']+=1
                elif es=='Prev': um[sp][m]['prev']+=1
                else: um[sp][m]['old']+=1
        if ch:
            if ch not in cm: cm[ch]={'cur':0,'prv':0,'old':0}
            if es=='Current': cm[ch]['cur']+=1
            elif es=='Prev': cm[ch]['prv']+=1
            else: cm[ch]['old']+=1
    
    s['mapped']=s['mnh']+s['mh']; s['nomap']=s['nmnh']+s['nmh']
    s['mpct']=round(s['mapped']/s['total']*100) if s['total'] else 0
    s['cpct']=round(s['current']/s['total']*100,1) if s['total'] else 0
    
    def cnt(col):
        d={}
        for r in recs:
            v=(r.get(col,'') or '?').strip()
            if v and v not in ['nan','']: d[v]=d.get(v,0)+1
        return dict(sorted(d.items(),key=lambda x:-x[1])[:15])
    
    fn = os.path.basename(path)
    m1 = __import__('re').search(r'OE(\d+)',fn,__import__('re').I)
    code = 'OE'+m1.group(1) if m1 else 'PRJ0'
    m2 = __import__('re').search(r'WMOE[_-]0*(\d+)',fn,__import__('re').I)
    wmoe = int(m2.group(1)) if m2 else 0
    
    def uniq(col):
        return sorted(set((r.get(col,'') or '').strip() for r in recs if (r.get(col,'') or '').strip() not in ['','nan']))
    
    return code, {
        'stats': s, 'months': dict(sorted(months.items())),
        'filters': {
            'eng':getattr(uniq,'__call__','')('Eng. Status'),
            'mat':uniq('Mat. Type'),'route':uniq('Route Type'),
            'mapped':uniq('Mapped.OnHold'),
            'spooler':sorted(set((r.get('Spooler Name','') or '').strip() for r in recs if (r.get('Spooler Name','') or '').strip())),
            'batch':uniq('BATCH'),'fluid':uniq('Fluid Code'),'mir':uniq('MIR ISO'),'wmoe':uniq('WMOE')
        },
        'users':{'detailers':dm,'checkers':cm},
        'user_monthly':um,
        'charts':{'mat':cnt('Mat. Type'),'fluid':cnt('Fluid Code'),'batch':cnt('BATCH'),
                  'wm':cnt('WM Status'),'wmoe':cnt('WMOE'),'sub':cnt('SUBCONTRACTOR')},
        'records':recs
    }

if len(sys.argv)<2:
    print("Usage: python3 extract.py path/to/file1.xlsx [path/to/file2.xlsx ...]")
    sys.exit(1)

embedded = {}
for path in sys.argv[1:]:
    print(f"Processing {path}...")
    code, data = extract(path)
    embedded[code] = {'code':code,'data':data}
    print(f"  {code}: {data['stats']['total']} records")

out = 'const EMBEDDED=\n' + json.dumps(embedded, separators=(',',':')) + ';\n'
with open('src/data.js','w') as f:
    f.write('/* AUTO-GENERATED by extract.py */\n')
    f.write(out)
print("Written to src/data.js")
print("Refresh your browser to see updated data.")
