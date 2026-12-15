import json, pickle, math, random
from common import *
random.seed(7)
pvi=json.load(open('pvi.json')); G=pickle.load(open('dist_geom.pkl','rb'))
C=json.load(open('congress2025.json'))['house']
fills=json.load(open('fills.json'))
REGION={'Northeast':'CT ME MA NH RI VT NJ NY PA','Midwest':'IL IN MI OH WI IA KS MN MO NE ND SD','South':'DE FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX','West':'AZ CO ID MT NV NM UT WY AK CA HI OR WA'}
AREA={s:r for r,ss in REGION.items() for s in ss.split()}
FOREIGN={'CA':27,'NY':23,'NJ':23,'FL':21,'NV':19,'HI':18,'MA':18,'TX':17,'MD':16,'IL':14,'WA':15,'CT':15,'VA':13,'RI':14,'DC':14,'GA':10,'AZ':13,'CO':10,'OR':10,'DE':10,'NM':9}
MINING={'WV':6,'WY':9,'ND':6,'AK':5,'TX':3,'OK':4,'NM':4,'LA':3,'KY':2,'PA':1,'CO':2,'UT':2,'MT':2,'NV':2}
def area_km2(g):
    c=g.centroid.y
    return g.area*111.32*111.32*math.cos(math.radians(c))
areas={k:area_km2(g) for k,g in G.items()}
srt=sorted(areas.values())
q=lambda f: srt[int(f*len(srt))]
rows=[];holders={}
for code in sorted(pvi, key=lambda c:(c.split('-')[0],int(c.split('-')[1]))):
    st,n=code.split('-'); a=areas[code]; lean=pvi[code]
    cls='inner' if a<q(0.16) else 'outer' if a<q(0.45) else 'provincial' if a<q(0.68) else 'rural'
    key=f"{st}-{0 if st in AT_LARGE else int(n)}"
    party=C.get(key,(None,))[0]
    holder={'Democrat':'ALP','Republican':'LIB','Independent':'LIB'}.get(party,'LIB' if code=='FL-1' else None)
    assert holder, code
    # 2024: the nation voted R+2.6 for the House (two-party D 48.7); incumbents ran about 2.5 points ahead
    d2=50+lean*0.97-1.3+(2.4 if holder=='ALP' else -2.4)+random.gauss(0,1.6)
    d2=max(14,min(86,d2))
    if holder=='ALP' and d2<50.6: d2=50.6+random.random()*2.5
    if holder=='LIB' and d2>49.4: d2=49.4-random.random()*2.5
    third=max(1.0,random.gauss(2.6,1.0)) if abs(d2-50)<30 else max(0.8,random.gauss(1.8,0.8))
    two=100-third
    D=round(d2*two/100,2); R=round(two-D,2)
    grn=round(third*(0.35 if lean>5 else 0.2),2); lbt=round(third*(0.4 if lean<0 else 0.3),2); oth=round(third-grn-lbt,2)
    prim={'ALP':D,'LIB':R,'GRN':grn,'LBT':lbt,'OTH':oth}
    tcp=sorted([{'party':'ALP','pct':round(d2,2)},{'party':'LIB','pct':round(100-d2,2)}],key=lambda t:-t['pct'])
    dem=lean
    demo={'medianAge':round(38.5+(3 if cls in('rural','provincial') else -1.5)+random.gauss(0,2),1),
          'renters':round(34+(14 if cls=='inner' else 3 if cls=='outer' else -6)+dem*0.15+random.gauss(0,3),1),
          'bornOverseas':round(max(2,FOREIGN.get(st,6)*(1.5 if cls=='inner' else 1.1 if cls=='outer' else 0.45)+random.gauss(0,2)),1),
          'degree':round(max(12,min(70,33+dem*0.35+(10 if cls=='inner' else 4 if cls=='outer' else -8)+random.gauss(0,4))),1),
          'income':round(max(65,min(160,100+(12 if cls=='outer' else 4 if cls=='inner' else -12)+random.gauss(0,8))),1),
          'mining':round(MINING.get(st,0.5)*(1.6 if cls=='rural' else 0.5)+abs(random.gauss(0,0.4)),1),
          'agriculture':round((7 if cls=='rural' else 2.5 if cls=='provincial' else 0.4)*(1.5 if AREA[st]=='Midwest' else 1)+abs(random.gauss(0,0.6)),1)}
    win26=fills.get(code if st not in ('AK',) else 'AK-1')
    rows.append({'id':seat_id(code),'name':seat_name(code),'code':code if st not in AT_LARGE else f'{st}-AL','state':st,'cls':cls,'region':STATES[st],'area':AREA[st],
      'enrolment':int(random.gauss(540000,40000)),'holder':holder,'primaries':prim,'tcp':tcp,'tppAlp':round(d2,2),'nonClassic':False,'estimated':['ALP','LIB','GRN','LBT','OTH'],
      'demo':demo,'pvi':lean,'win2026':'ALP' if win26 and win26.lower() in ('#92c5de','#0671b0','#0772b1') else 'LIB'})
from collections import Counter
print(len(rows), Counter(r['holder'] for r in rows), Counter(r['win2026'] for r in rows), Counter(r['cls'] for r in rows))
json.dump(rows,open('/home/claude/hung-parliament/src/data/usSeats.json','w'),separators=(',',':'))
