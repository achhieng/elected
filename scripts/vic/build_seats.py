import json, re
fed={d['id']:d for d in json.load(open('/home/claude/hung-parliament/src/data/seats.json'))}
MAP=dict(x.split(':') for x in '''albert-park:macnamara ashwood:chisholm bass:monash bayswater:aston bellarine:corangamite benambra:indi bendigo-east:bendigo bendigo-west:bendigo bentleigh:goldstein berwick:la-trobe box-hill:menzies brighton:goldstein broadmeadows:calwell brunswick:wills bulleen:menzies bundoora:scullin carrum:isaacs caulfield:macnamara clarinda:hotham cranbourne:holt croydon:deakin dandenong:bruce eildon:mcewen eltham:jagajaga essendon:maribyrnong eureka:ballarat euroa:nicholls evelyn:casey footscray:fraser frankston:dunkley geelong:corio gippsland-east:gippsland gippsland-south:gippsland glen-waverley:chisholm greenvale:calwell hastings:flinders hawthorn:kooyong ivanhoe:jagajaga kalkallo:mcewen kew:kooyong kororoit:gorton lara:corio laverton:lalor lowan:mallee macedon:mcewen malvern:kooyong melbourne:melbourne melton:hawke mildura:mallee mill-park:scullin monbulk:casey mordialloc:isaacs mornington:flinders morwell:monash mulgrave:hotham murray-plains:nicholls narracan:monash narre-warren-north:la-trobe narre-warren-south:holt nepean:flinders niddrie:maribyrnong northcote:cooper oakleigh:hotham ovens-valley:indi pakenham:la-trobe pascoe-vale:wills point-cook:lalor polwarth:wannon prahran:macnamara preston:cooper richmond:melbourne ringwood:deakin ripon:mallee rowville:aston sandringham:goldstein shepparton:nicholls south-barwon:corangamite south-west-coast:wannon st-albans:gorton sunbury:hawke sydenham:fraser tarneit:lalor thomastown:scullin warrandyte:menzies wendouree:ballarat werribee:lalor williamstown:gellibrand yan-yean:mcewen'''.split())
REG={
 'NMR':'Broadmeadows, Brunswick, Essendon, Greenvale, Kalkallo, Melbourne, Northcote, Pascoe Vale, Preston, Richmond, Thomastown',
 'NEMR':'Bayswater, Box Hill, Bulleen, Bundoora, Croydon, Eltham, Glen Waverley, Ivanhoe, Mill Park, Ringwood, Warrandyte',
 'SMR':'Albert Park, Ashwood, Bentleigh, Brighton, Caulfield, Hawthorn, Kew, Malvern, Oakleigh, Prahran, Sandringham',
 'SEMR':'Berwick, Carrum, Clarinda, Cranbourne, Dandenong, Frankston, Mordialloc, Mulgrave, Narre Warren North, Narre Warren South, Rowville',
 'WMR':'Footscray, Kororoit, Laverton, Niddrie, Point Cook, St Albans, Sunbury, Sydenham, Tarneit, Werribee, Williamstown',
 'EVR':'Bass, Evelyn, Gippsland East, Gippsland South, Hastings, Monbulk, Mornington, Morwell, Narracan, Nepean, Pakenham',
 'NVR':'Benambra, Bendigo East, Bendigo West, Eildon, Euroa, Macedon, Mildura, Murray Plains, Ovens Valley, Shepparton, Yan Yean',
 'WVR':'Bellarine, Eureka, Geelong, Lara, Lowan, Melton, Polwarth, Ripon, South Barwon, South-West Coast, Wendouree'}
slug=lambda n: re.sub(r'[^a-z0-9]+','-',n.lower()).strip('-')
region_of={}
for r,l in REG.items():
    for n in l.split(', '): region_of[slug(n)]=r
assert len(region_of)==88
GEELONG='geelong lara bellarine south-barwon'.split()
METRO_FRINGE='monbulk evelyn pakenham hastings mornington nepean yan-yean melton'.split()
CODE={'ALP':'ALP','LIB':'LIB','NAT':'NAT','GRN':'GRN','IND':'IND','ON':'ONP','SFF':'SFF','LDP':'LBT','AJP':'AJP','LCP':'LCA','SOC':'SOC','FFP':'FF','DLP':'DLP','FVP':'OTH','REA':'OTH'}
seats=[];tot={};totv=0
for line in open('results.txt'):
    name,fp,fin,votes=line.strip().split('|')
    sid=slug(name)
    prim={}
    for part in fp.replace('FP:','').split(';'):
        m=re.match(r'\s*(\S+)\s+([\d.]+)',part)
        code,pct=m.group(1),float(m.group(2))
        p=CODE.get(code,'OTH')
        if p in prim and p!='OTH': p='OTH'
        prim[p]=round(prim.get(p,0)+pct,2)
    tcp=[]
    for part in fin.replace('FINAL:','').split(';'):
        m=re.match(r'\s*(\S+)\s+([\d.]+)',part); tcp.append({'party':CODE.get(m.group(1),'OTH'),'pct':float(m.group(2))})
    tcp.sort(key=lambda x:-x['pct'])
    formal=int(re.search(r'formal=(\d+)',votes).group(1))
    f=fed[MAP[sid]]
    reg=region_of[sid]
    region='Geelong' if sid in GEELONG else 'Greater Melbourne' if reg in ('NMR','NEMR','SMR','SEMR','WMR') or sid in METRO_FRINGE else 'Regional Victoria'
    cls=f['cls']
    if sid in GEELONG or sid in ('wendouree','eureka','bendigo-east','bendigo-west'): cls='provincial'
    parties={t['party'] for t in tcp}
    classic=('ALP' in parties) and bool(parties & {'LIB','NAT'})
    if classic: tpp=next(t['pct'] for t in tcp if t['party']=='ALP')
    else:
        coal=prim.get('LIB',0)+prim.get('NAT',0)
        tpp=50+(prim.get('ALP',0)-coal)*0.75+prim.get('GRN',0)*0.35-(prim.get('ONP',0)+prim.get('SFF',0)+prim.get('FF',0))*0.25
        tpp=max(20,min(85,round(tpp,2)))
    seats.append({'id':sid,'name':name,'state':reg,'cls':cls,'region':region,'enrolment':round(formal/0.84),'holder':tcp[0]['party'],
      'primaries':prim,'tcp':tcp,'tppAlp':tpp,'nonClassic':not classic,'estimated':[],'demo':f['demo'],'fed':MAP[sid]})
    for p,v in prim.items(): tot[p]=tot.get(p,0)+v*formal
    totv+=formal
print({p:round(v/totv,2) for p,v in sorted(tot.items(),key=lambda x:-x[1])})
from collections import Counter; print(Counter(s['holder'] for s in seats))
tppw=sum(s['tppAlp']*s['enrolment'] for s in seats)/sum(s['enrolment'] for s in seats); print('tpp',round(tppw,2))
json.dump(seats,open('vic_seats.json','w'),separators=(',',':'))

# "Other" candidates (Freedom, Reason and the like) have no party in the game: their vote goes to
# the minor right (One Nation as the base), independents, Animal Justice and the Socialists.
METRO={'NMR','NEMR','SMR','SEMR','WMR'}
for s in seats:
    p=s['primaries']; o=p.pop('OTH',0)
    if o:
        split={'ONP':0.45,'IND':0.2,'AJP':0.15,'SOC':0.2} if s['state'] in METRO else {'ONP':0.55,'IND':0.25,'AJP':0.15,'SOC':0.05}
        for k,f in split.items(): p[k]=round(p.get(k,0)+o*f,2)
json.dump(seats,open('vic_seats.json','w'),separators=(',',':'))
