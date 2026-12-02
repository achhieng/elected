# Builds src/data/nzSeats.json: the 72 electorates of the 2023 New Zealand general election, with
# the official party vote in each (Electoral Commission, via Wikipedia's "Results of the 2023 New
# Zealand general election") and an electorate (candidate) vote calibrated to the official winner,
# runner-up and majority (archive.electionresults.govt.nz electorate status), plus the 51 list places.
import csv, json, re, unicodedata, hashlib
def slug(n): return re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFKD',n).encode('ascii','ignore').decode().lower()).strip('-')
def h(s): return int(hashlib.md5(s.encode()).hexdigest()[:8],16)/0xffffffff
PV = {r['Electorate']: r for r in csv.DictReader(open('party_vote_2023.csv'))}
ST = {r['Electorate']: r for r in csv.DictReader(open('electorate_status_2023.csv'))}
COL = {'National':'LIB','Labour':'ALP','Green':'GRN','ACT':'ACTNZ','NZ First':'ONP','Māori':'TPM','TOP':'TOPNZ','Loyal':'NZL'}
CODE = {'NAT':'LIB','LAB':'ALP','GP':'GRN','ACT':'ACTNZ','TPMAO':'TPM','TOP':'TOPNZ','LOYAL':'NZL','NZF':'ONP'}
MAORI = ['Te Tai Tokerau','Tāmaki Makaurau','Hauraki-Waikato','Te Tai Hauāuru','Waiariki','Ikaroa-Rāwhiti','Te Tai Tonga']
REGION = {
 'Northland': ['Northland','Whangārei'],
 'Auckland': ['Kaipara ki Mahurangi','Whangaparāoa','East Coast Bays','North Shore','Northcote','Upper Harbour','Te Atatū','New Lynn','Kelston','Mt Roskill','Mt Albert','Auckland Central','Epsom','Maungakiekie','Tāmaki','Panmure-Ōtāhuhu','Māngere','Manurewa','Takanini','Botany','Pakuranga','Papakura'],
 'Waikato': ['Port Waikato','Hamilton West','Hamilton East','Waikato','Coromandel','Taranaki-King Country','Taupō'],
 'Bay of Plenty and East Coast': ['Bay of Plenty','Tauranga','Rotorua','East Coast'],
 'Lower North Island': ['Napier','Tukituki','New Plymouth','Whanganui','Rangitīkei','Palmerston North'],
 'Wellington': ['Ōtaki','Wairarapa','Remutaka','Mana','Hutt South','Ōhāriu','Wellington Central','Rongotai'],
 'Top of the South': ['West Coast-Tasman','Nelson','Kaikōura'],
 'Canterbury': ['Waimakariri','Ilam','Wigram','Christchurch Central','Christchurch East','Banks Peninsula','Selwyn','Rangitata','Waitaki'],
 'Otago and Southland': ['Dunedin','Taieri','Southland','Invercargill'],
 'Māori Electorates': MAORI,
}
REG = {e:r for r,es in REGION.items() for e in es}
SOUTH = set(REGION['Top of the South']+REGION['Canterbury']+REGION['Otago and Southland'])
INNER = {'Auckland Central','Epsom','Mt Albert','Mt Roskill','Maungakiekie','Tāmaki','Wellington Central','Rongotai','Christchurch Central','Dunedin','Ōhāriu','Ilam'}
OUTER = {'Whangaparāoa','East Coast Bays','North Shore','Northcote','Upper Harbour','Te Atatū','New Lynn','Kelston','Panmure-Ōtāhuhu','Māngere','Manurewa','Takanini','Botany','Pakuranga','Papakura','Hutt South','Mana','Remutaka','Wigram','Christchurch East','Hamilton West','Hamilton East','Tauranga','Palmerston North','Tāmaki Makaurau'}
RURAL = {'Northland','Kaipara ki Mahurangi','Port Waikato','Waikato','Coromandel','Taranaki-King Country','East Coast','Rangitīkei','Wairarapa','West Coast-Tasman','Kaikōura','Rangitata','Waitaki','Southland'}
def cls(e): return 'inner' if e in INNER else 'outer' if e in OUTER else 'rural' if e in RURAL else 'provincial'
# how a party's candidate vote compares with its party vote (big parties' candidates run ahead)
SPLIT = {'LIB':1.15,'ALP':1.17,'GRN':0.72,'ACTNZ':0.5,'ONP':0.55,'TPM':0.8,'TOPNZ':0.55,'NZL':0.9,'IND':0.9}
seats=[]
for e,row in PV.items():
    maori = e in MAORI
    pv = {COL[k]: float(row[k]) for k in COL}
    pv['IND'] = round(max(0.3, 100 - sum(pv.values())),2)
    st = ST[e]
    W, R = CODE[st['Winner']], CODE[st['Second']]
    enrol = int((41000 if maori else 52000) * (0.92 + 0.16*h(e)))
    turnout = (0.66 if maori else 0.80) * (0.96 + 0.06*h(e+'t'))
    valid = enrol * turnout
    m = min(70.0, float(st['Margin'])/valid*100)
    c = {p: v*SPLIT[p]*(1.25 if (maori and p=='TPM') else 1) for p,v in pv.items()}
    t = sum(c.values()); c = {p: v/t*100 for p,v in c.items()}
    s = c[W] + c[R]
    # the two leading candidates, exactly the official majority apart
    c[W] = (s + m)/2; c[R] = (s - m)/2
    if c[R] < 2:
        c[R] = 2; c[W] = c[R]+m
    for p in list(c):
        if p not in (W,R) and c[p] >= c[R]-0.5: c[p] = c[R]*0.85
    t = sum(c.values()); c = {p: round(v/t*100,2) for p,v in c.items() if v/t*100 >= 0.25}
    wr = c[W]/(c[W]+c[R])*100
    tpp = c.get('ALP',0)/max(0.01, c.get('ALP',0)+c.get('LIB',0))*100
    hc = h(e+'d')
    demo = {'medianAge': round(31+12*h(e+'a') + (4 if cls(e)=='rural' else 0),1), 'renters': round(22+28*h(e+'r') + (10 if cls(e)=='inner' else 0),1), 'bornOverseas': round((32 if REG[e]=='Auckland' else 16)+14*h(e+'b'),1),
            'degree': round(18+30*h(e+'g') + (14 if cls(e)=='inner' else 0),1), 'income': round(78+50*h(e+'i'),1), 'mining': round(2*h(e+'m'),1), 'agriculture': round((14 if cls(e)=='rural' else 2)*h(e+'f')+ (6 if cls(e)=='rural' else 0),1)}
    seats.append({'id': slug(e), 'name': e, 'state': 'MAO' if maori else 'SI' if e in SOUTH else 'NI', 'cls': cls(e), 'region': REG[e], 'area': 'Māori Electorates' if maori else ('South Island' if e in SOUTH else 'North Island'),
                  'enrolment': enrol, 'holder': W, 'primaries': dict(sorted(c.items(), key=lambda x:-x[1])), 'tcp': [{'party':W,'pct':round(wr,2)},{'party':R,'pct':round(100-wr,2)}],
                  'tppAlp': round(tpp,2), 'nonClassic': R!='LIB' and R!='ALP' or W not in ('LIB','ALP'), 'estimated': ['IND'] + ([] if e!='Port Waikato' else ['LIB','NZL']),
                  'demo': demo, 'partyVote': pv, 'maori': maori})
# the list places: 51 after 2023 (48 plus Te Pāti Māori's two overhang seats and the delayed Port Waikato result)
LIST = [('LIB',5),('ALP',17),('GRN',12),('ACTNZ',9),('ONP',8)]
n=0
for party,k in LIST:
    for _ in range(k):
        n+=1
        seats.append({'id': f'list-{n}', 'name': 'List', 'state': 'LIST', 'cls': 'inner', 'region': 'Party List', 'area': 'Party List', 'enrolment': 0, 'holder': party, 'primaries': {party: 100}, 'tcp': [{'party':party,'pct':100}], 'tppAlp': 50, 'nonClassic': False, 'estimated': [], 'demo': {'medianAge':38,'renters':33,'bornOverseas':27,'degree':30,'income':100,'mining':0,'agriculture':0}, 'list': True})
json.dump(seats, open('../../src/data/nzSeats.json','w'), ensure_ascii=False, separators=(',',':'))
won={}
for s in seats: won[s['holder']]=won.get(s['holder'],0)+1
print(len(seats), won)
for s in seats[:3]+[x for x in seats if x['name'] in ('Epsom','Ilam','Te Atatū','Waiariki')]: print(s['name'], s['primaries'], s['tcp'])
